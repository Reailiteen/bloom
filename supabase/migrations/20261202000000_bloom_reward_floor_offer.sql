begin;

-- The offer is global, disabled by default, and writable only through the
-- administrator-checked RPCs below.
create table bloom_private.credit_reward_offer (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  activated_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references auth.users(id) on delete set null,
  check (not enabled or activated_at is not null)
);
revoke all on bloom_private.credit_reward_offer from public, anon, authenticated;
insert into bloom_private.credit_reward_offer(singleton, enabled) values (true, false);

alter table public.bloom_credit_ledger
  add column offer_bonus_minutes numeric(16, 4) not null default 0
    check (offer_bonus_minutes >= 0 and offer_bonus_minutes <= greatest(amount_minutes, 0));

alter table public.bloom_growth_reward_events
  add column offer_eligible boolean not null default false,
  add column offer_bonus_minutes numeric(10, 2) not null default 0
    check (offer_bonus_minutes >= 0 and offer_bonus_minutes <= awarded_minutes);

create function public.bloom_get_credit_reward_offer()
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_offer bloom_private.credit_reward_offer%rowtype;
begin
  if not bloom_private.is_competition_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into v_offer from bloom_private.credit_reward_offer where singleton;
  return jsonb_build_object('enabled', v_offer.enabled, 'activated_at', v_offer.activated_at,
    'updated_at', v_offer.updated_at);
end;
$$;

create function public.bloom_set_credit_reward_offer(p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_offer bloom_private.credit_reward_offer%rowtype;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not bloom_private.is_competition_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_enabled is null then raise exception 'Choose whether the reward offer is enabled'; end if;

  select * into v_offer from bloom_private.credit_reward_offer where singleton for update;
  update bloom_private.credit_reward_offer set
    enabled = p_enabled,
    activated_at = case when p_enabled and not v_offer.enabled then clock_timestamp()
      when p_enabled then v_offer.activated_at else v_offer.activated_at end,
    updated_at = clock_timestamp(), updated_by = v_actor
  where singleton returning * into v_offer;
  return jsonb_build_object('enabled', v_offer.enabled, 'activated_at', v_offer.activated_at,
    'updated_at', v_offer.updated_at);
end;
$$;
revoke all on function public.bloom_get_credit_reward_offer(),
  public.bloom_set_credit_reward_offer(boolean) from public, anon;
grant execute on function public.bloom_get_credit_reward_offer(),
  public.bloom_set_credit_reward_offer(boolean) to authenticated;

create or replace function bloom_private.award_workout_credit()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_settings public.bloom_settings%rowtype;
  v_offer bloom_private.credit_reward_offer%rowtype;
  v_item jsonb;
  v_exercise jsonb;
  v_total numeric := 0;
  v_offer_bonus numeric := 0;
  v_event_time timestamptz;
  v_week_start timestamptz;
  v_expiry timestamptz;
  v_plan_count numeric;
  v_result_count numeric;
  v_planned_sets numeric;
  v_completed_sets numeric;
  v_effort_score numeric := 0;
  v_session_score numeric;
  v_week_earned numeric := 0;
  v_account_week_earned numeric := 0;
  v_offer_active boolean := false;
begin
  if new.credits_enabled_at_completion is not true then return new; end if;

  -- Serialize normal caps and offer top-ups across all four pillars per profile.
  perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || new.user_id::text, 0));
  select * into v_settings from public.bloom_settings s where s.user_id = new.user_id for update;
  if not found then return new; end if;

  v_event_time := coalesce(new.completed_at, clock_timestamp());
  select * into v_offer from bloom_private.credit_reward_offer where singleton for share;
  v_offer_active := found and v_offer.enabled and v_event_time >= v_offer.activated_at;
  v_week_start := bloom_private.credit_week_start(v_event_time, v_settings.credit_timezone);
  v_expiry := bloom_private.credit_week_end(v_event_time, v_settings.credit_timezone);

  if v_settings.earning_strategy = 'goal_analytics' then
    v_plan_count := jsonb_array_length(new.plan_snapshot);
    v_result_count := jsonb_array_length(new.exercise_results);
    select coalesce(sum((item->>'sets')::numeric), 0)
      into v_planned_sets from jsonb_array_elements(new.plan_snapshot) item;
    select coalesce(sum((item->>'sets_completed')::numeric), 0)
      into v_completed_sets from jsonb_array_elements(new.exercise_results) item;

    for v_item in select value from pg_catalog.jsonb_array_elements(new.exercise_results) loop
      select value into v_exercise from pg_catalog.jsonb_array_elements(new.plan_snapshot)
        where value->>'exercise_id' = v_item->>'exercise_id' limit 1;
      if v_exercise->>'measurement_type' in ('reps_only', 'reps_weight') then
        v_effort_score := v_effort_score + least(1::numeric,
          ((v_item->>'sets_completed')::numeric * (v_item->>'reps_completed')::numeric)
          / nullif((v_exercise->>'sets')::numeric * (v_exercise->>'target_reps')::numeric, 0));
      else
        v_effort_score := v_effort_score + least(1::numeric,
          ((v_item->>'sets_completed')::numeric * (v_item->>'duration_seconds')::numeric)
          / nullif((v_exercise->>'sets')::numeric * (v_exercise->>'target_seconds')::numeric, 0));
      end if;
    end loop;

    v_session_score := (
      least(1::numeric, v_result_count / nullif(v_plan_count, 0))
      + least(1::numeric, v_completed_sets / nullif(v_planned_sets, 0))
      + least(1::numeric, v_effort_score / nullif(v_plan_count, 0))
    ) / 3;
    select coalesce(sum(greatest(0, l.amount_minutes - l.offer_bonus_minutes)), 0) into v_week_earned
      from public.bloom_credit_ledger l
      where l.user_id = new.user_id and l.entry_type = 'earned'
        and l.workout_session_id is not null
        and l.created_at >= v_week_start and l.created_at < v_expiry;
    v_total := round(greatest(0, least(
      v_settings.weekly_credit_target_minutes - v_week_earned,
      v_settings.weekly_credit_target_minutes / v_settings.weekly_workout_target * v_session_score
    )), 4);
  else
    for v_item in select value from pg_catalog.jsonb_array_elements(new.exercise_results) loop
      select value into v_exercise from pg_catalog.jsonb_array_elements(new.plan_snapshot)
        where value->>'exercise_id' = v_item->>'exercise_id' limit 1;
      if v_exercise->>'measurement_type' in ('reps_only', 'reps_weight')
         and v_settings.reps_per_award is not null then
        v_total := v_total + (v_item->>'sets_completed')::numeric * (v_item->>'reps_completed')::numeric
          * v_settings.rep_award_minutes / v_settings.reps_per_award;
      elsif v_exercise->>'measurement_type' in ('time_only', 'time_distance')
         and v_settings.exercise_minutes_per_award is not null then
        v_total := v_total + (v_item->>'sets_completed')::numeric * (v_item->>'duration_seconds')::numeric
          * v_settings.time_award_minutes / (v_settings.exercise_minutes_per_award * 60);
      end if;
    end loop;
    v_total := round(v_total, 4);
  end if;

  if v_total > 0 and v_settings.weekly_earning_cap_minutes is not null then
    select coalesce(sum(greatest(0, l.amount_minutes - l.offer_bonus_minutes)), 0) into v_account_week_earned
      from public.bloom_credit_ledger l
      where l.user_id = new.user_id and l.entry_type = 'earned'
        and l.created_at >= v_week_start and l.created_at < v_expiry;
    v_total := round(greatest(0, least(v_total,
      v_settings.weekly_earning_cap_minutes - v_account_week_earned)), 4);
  end if;

  if v_offer_active then v_offer_bonus := round(greatest(0, 90 - v_total), 4); end if;
  v_total := v_total + v_offer_bonus;
  if v_total <= 0 then return new; end if;

  insert into public.bloom_credit_ledger(user_id, workout_session_id, amount_minutes, entry_type,
    idempotency_key, expires_at, created_at, offer_bonus_minutes)
  values (new.user_id, new.id, v_total, 'earned', 'workout:' || new.id::text,
    v_expiry, v_event_time, v_offer_bonus)
  on conflict (user_id, idempotency_key) do nothing;
  update public.bloom_workout_sessions set credits_earned_minutes = v_total where id = new.id;
  return new;
end;
$$;
revoke all on function bloom_private.award_workout_credit() from public, anon, authenticated;

create or replace function bloom_private.award_growth_reward(p_event_id uuid, p_reviewer uuid default null)
returns numeric language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_event public.bloom_growth_reward_events%rowtype;
  v_rule public.bloom_growth_reward_rules%rowtype;
  v_credit public.bloom_settings%rowtype;
  v_event_time timestamptz;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_week_start timestamptz;
  v_week_end timestamptz;
  v_today_earned numeric := 0;
  v_week_earned numeric := 0;
  v_account_week_earned numeric := 0;
  v_award numeric := 0;
  v_offer_bonus numeric := 0;
  v_minimum numeric;
  v_reward numeric;
  v_daily_cap numeric;
  v_weekly_cap numeric;
  v_rule_found boolean := false;
  v_credit_found boolean := false;
  v_require_approval boolean := false;
  v_eligible boolean := false;
begin
  select * into v_event from public.bloom_growth_reward_events e where e.id = p_event_id for update;
  if not found or v_event.status <> 'pending' then return coalesce(v_event.awarded_minutes, 0); end if;

  perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || v_event.profile_id::text, 0));
  select * into v_rule from public.bloom_growth_reward_rules r
    where r.profile_id = v_event.profile_id and r.module_id = v_event.module_id for share;
  v_rule_found := found;
  select * into v_credit from public.bloom_settings s where s.user_id = v_event.profile_id for share;
  v_credit_found := found;
  v_require_approval := coalesce(v_rule.require_parent_approval,
    bloom_private.is_child_profile(v_event.profile_id));
  if not v_credit_found or not v_credit.credits_enabled or not bloom_private.has_module_access(v_event.profile_id, v_event.module_id)
    or (v_rule_found and not v_rule.enabled) or (not v_rule_found and not v_event.offer_eligible)
    or (v_require_approval and p_reviewer is null)
    or (p_reviewer is not null and not v_require_approval) then
    update public.bloom_growth_reward_events set status = 'rejected', reviewed_by = p_reviewer,
      reviewed_at = case when p_reviewer is null then null else clock_timestamp() end where id = p_event_id;
    return 0;
  end if;

  v_minimum := coalesce(v_rule.minimum_session_minutes, 5);
  v_reward := coalesce(v_rule.reward_minutes, 5);
  v_daily_cap := coalesce(v_rule.daily_cap_minutes, 30);
  v_weekly_cap := coalesce(v_rule.weekly_cap_minutes, 120);
  if v_event.source_type = 'session' then
    select s.completed_at into v_event_time from public.bloom_growth_sessions s
      where s.id = v_event.source_id and s.profile_id = v_event.profile_id
        and s.module_id = v_event.module_id and s.status = 'completed'
        and s.duration_seconds >= v_minimum * 60
        and (s.study_activity_kind is null or s.study_eligible_seconds >= v_minimum * 60);
    v_eligible := found;
  else
    select i.completed_at into v_event_time from public.bloom_growth_items i
      where i.id = v_event.source_id and i.profile_id = v_event.profile_id
        and i.module_id = 'tasks' and i.item_type = 'task' and i.state = 'completed';
    v_eligible := found;
  end if;
  if not v_eligible or v_event_time is null then
    update public.bloom_growth_reward_events set status = 'rejected', reviewed_by = p_reviewer,
      reviewed_at = case when p_reviewer is null then null else clock_timestamp() end where id = p_event_id;
    return 0;
  end if;

  -- Offline Tasks become eligible when accepted by the server, not at the
  -- client-supplied completion time. Their event timestamp is server-recorded.
  if v_event.source_type = 'task' then v_event_time := v_event.created_at;
  else v_event_time := least(v_event_time, v_event.created_at); end if;
  v_day_start := date_trunc('day', v_event_time at time zone v_credit.credit_timezone) at time zone v_credit.credit_timezone;
  v_day_end := v_day_start + interval '1 day';
  v_week_start := bloom_private.credit_week_start(v_event_time, v_credit.credit_timezone);
  v_week_end := bloom_private.credit_week_end(v_event_time, v_credit.credit_timezone);
  if v_week_end <= clock_timestamp() then
    update public.bloom_growth_reward_events set status = 'capped', reviewed_by = p_reviewer,
      reviewed_at = case when p_reviewer is null then null else clock_timestamp() end where id = p_event_id;
    return 0;
  end if;

  select coalesce(sum(greatest(0, l.amount_minutes - l.offer_bonus_minutes)), 0) into v_today_earned
    from public.bloom_credit_ledger l where l.user_id = v_event.profile_id and l.entry_type = 'earned'
      and l.growth_module_id = v_event.module_id and l.created_at >= v_day_start and l.created_at < v_day_end;
  select coalesce(sum(greatest(0, l.amount_minutes - l.offer_bonus_minutes)), 0) into v_week_earned
    from public.bloom_credit_ledger l where l.user_id = v_event.profile_id and l.entry_type = 'earned'
      and l.growth_module_id = v_event.module_id and l.created_at >= v_week_start and l.created_at < v_week_end;
  v_award := round(greatest(0, least(v_event.requested_minutes, v_reward,
    v_daily_cap - v_today_earned, v_weekly_cap - v_week_earned)), 2);

  if v_credit.weekly_earning_cap_minutes is not null and v_award > 0 then
    select coalesce(sum(greatest(0, l.amount_minutes - l.offer_bonus_minutes)), 0) into v_account_week_earned
      from public.bloom_credit_ledger l where l.user_id = v_event.profile_id and l.entry_type = 'earned'
        and l.created_at >= v_week_start and l.created_at < v_week_end;
    v_award := round(greatest(0, least(v_award,
      v_credit.weekly_earning_cap_minutes - v_account_week_earned)), 2);
  end if;

  if v_event.offer_eligible then v_offer_bonus := round(greatest(0, 90 - v_award), 2); end if;
  if v_award + v_offer_bonus <= 0 then
    update public.bloom_growth_reward_events set status = 'capped', reviewed_by = p_reviewer,
      reviewed_at = case when p_reviewer is null then null else clock_timestamp() end where id = p_event_id;
    return 0;
  end if;

  insert into public.bloom_credit_ledger(user_id, amount_minutes, entry_type, idempotency_key,
    expires_at, created_at, growth_module_id, growth_source_type, growth_source_id, offer_bonus_minutes)
  values (v_event.profile_id, v_award + v_offer_bonus, 'earned',
    'growth:' || v_event.module_id || ':' || v_event.source_type || ':' || v_event.source_id::text,
    v_week_end, v_event_time, v_event.module_id, v_event.source_type, v_event.source_id, v_offer_bonus)
  on conflict (user_id, idempotency_key) do nothing;
  if not found then
    select l.amount_minutes, l.offer_bonus_minutes into v_award, v_offer_bonus
      from public.bloom_credit_ledger l where l.user_id = v_event.profile_id and l.idempotency_key =
        'growth:' || v_event.module_id || ':' || v_event.source_type || ':' || v_event.source_id::text;
  else
    v_award := v_award + v_offer_bonus;
  end if;
  update public.bloom_growth_reward_events set status = 'awarded', awarded_minutes = v_award,
    offer_bonus_minutes = v_offer_bonus, reviewed_by = p_reviewer,
    reviewed_at = case when p_reviewer is null then null else clock_timestamp() end where id = p_event_id;
  return v_award;
end;
$$;
revoke all on function bloom_private.award_growth_reward(uuid, uuid) from public, anon, authenticated;

create or replace function bloom_private.record_growth_reward()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid;
  v_module text;
  v_source_type text;
  v_source_id uuid;
  v_rule public.bloom_growth_reward_rules%rowtype;
  v_credit public.bloom_settings%rowtype;
  v_offer bloom_private.credit_reward_offer%rowtype;
  v_event_id uuid;
  v_seconds integer;
  v_minimum numeric;
  v_requested numeric;
  v_study_activity_kind text;
  v_completion_time timestamptz;
  v_rule_found boolean := false;
  v_offer_eligible boolean := false;
  v_require_approval boolean := false;
begin
  if tg_table_name = 'bloom_growth_sessions' then
    if old.status = new.status or new.status <> 'completed' or new.offline_self_reported then return new; end if;
    v_profile := new.profile_id; v_module := new.module_id; v_source_type := 'session'; v_source_id := new.id;
    v_study_activity_kind := new.study_activity_kind;
    v_seconds := coalesce(new.study_eligible_seconds, new.duration_seconds);
    if new.study_activity_kind is not null and new.study_eligible_seconds is null then return new; end if;
    v_completion_time := coalesce(new.completed_at, clock_timestamp());
  else
    if old.state = new.state or new.state <> 'completed' or new.module_id <> 'tasks' or new.item_type <> 'task' then return new; end if;
    v_profile := new.profile_id; v_module := new.module_id; v_source_type := 'task'; v_source_id := new.id;
    v_seconds := null;
    -- Treat offline completion time as accepted at the server trigger time.
    v_completion_time := clock_timestamp();
  end if;

  if not bloom_private.has_module_access(v_profile, v_module) then return new; end if;
  select * into v_offer from bloom_private.credit_reward_offer where singleton for share;
  v_offer_eligible := found and v_offer.enabled and v_completion_time >= v_offer.activated_at;
  select * into v_rule from public.bloom_growth_reward_rules where profile_id = v_profile and module_id = v_module;
  v_rule_found := found;
  if v_rule_found and not v_rule.enabled then return new; end if;
  if not v_rule_found and not v_offer_eligible then return new; end if;

  select * into v_credit from public.bloom_settings where user_id = v_profile;
  if not found or not v_credit.credits_enabled then return new; end if;
  v_minimum := coalesce(v_rule.minimum_session_minutes, 5);
  if v_source_type = 'session' and coalesce(v_seconds, 0) < v_minimum * 60 then return new; end if;
  v_require_approval := coalesce(v_rule.require_parent_approval, bloom_private.is_child_profile(v_profile));
  if v_require_approval and not bloom_private.is_child_profile(v_profile) then return new; end if;

  v_requested := coalesce(v_rule.reward_minutes, 5);
  if v_source_type = 'session' and v_module = 'study' and v_study_activity_kind is not null then
    v_requested := least(v_requested, trunc(v_seconds / 60.0 *
      coalesce(v_credit.time_award_minutes / nullif(v_credit.exercise_minutes_per_award, 0), 1), 2));
  end if;
  if v_requested <= 0 then
    if not v_offer_eligible then return new; end if;
    -- Keep an eligible offer event even when the configured ordinary rate
    -- rounds below the ledger's two-decimal precision.
    v_requested := 0.01;
  end if;

  insert into public.bloom_growth_reward_events(profile_id, module_id, source_type, source_id,
    requested_minutes, offer_eligible)
  values (v_profile, v_module, v_source_type, v_source_id, v_requested, v_offer_eligible)
  on conflict (profile_id, module_id, source_type, source_id) do nothing returning id into v_event_id;
  if v_event_id is not null and not v_require_approval then
    perform bloom_private.award_growth_reward(v_event_id);
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.record_growth_reward() from public, anon, authenticated;

commit;
