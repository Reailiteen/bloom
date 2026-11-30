begin;

alter table public.bloom_growth_sessions
  alter column item_id drop not null,
  add column study_activity_kind text check (study_activity_kind in ('independent', 'practice', 'exam', 'tutor')),
  add column study_topic text check (length(study_topic) <= 120),
  add column study_limit_minutes integer check (study_limit_minutes between 1 and 720),
  add column study_revision bigint not null default 1,
  add column study_active_since timestamptz,
  add column study_active_intervals tstzmultirange not null default '{}'::tstzmultirange,
  add column study_eligible_seconds integer check (study_eligible_seconds between 0 and 43200),
  add constraint bloom_growth_session_study_scope check (
    (module_id = 'study' or study_activity_kind is null) and
    (item_id is not null or (module_id = 'study' and study_activity_kind is not null))
  );

create table bloom_private.study_activity_operations (
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  operation_id uuid not null,
  session_id uuid not null references public.bloom_growth_sessions(id) on delete cascade,
  revision bigint not null,
  action text not null,
  primary key (profile_id, operation_id)
);
revoke all on bloom_private.study_activity_operations from public, anon, authenticated;

create function bloom_private.study_interval_seconds(p_intervals tstzmultirange)
returns numeric language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(sum(extract(epoch from upper(i.span) - lower(i.span))), 0)
  from unnest(p_intervals) as i(span);
$$;
revoke all on function bloom_private.study_interval_seconds(tstzmultirange) from public, anon, authenticated;

create function bloom_private.study_activity_state(p_session public.bloom_growth_sessions)
returns jsonb language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare
  v_now timestamptz := statement_timestamp();
  v_elapsed numeric := bloom_private.study_interval_seconds(p_session.study_active_intervals);
  v_budget numeric := coalesce(p_session.study_limit_minutes, 720) * 60;
  v_until timestamptz;
begin
  if p_session.study_active_since is not null then
    v_until := p_session.study_active_since + make_interval(secs => least(3600, greatest(0, v_budget - v_elapsed))::double precision);
    v_elapsed := v_elapsed + greatest(0, extract(epoch from least(v_now, v_until) - p_session.study_active_since));
  end if;
  return jsonb_build_object(
    'id', p_session.id, 'subjectId', p_session.item_id, 'topic', p_session.study_topic, 'state',
      case when p_session.status <> 'in_progress' then p_session.status
        when v_elapsed >= v_budget then 'time_limit'
        when p_session.study_active_since is null then 'paused'
        when v_now >= v_until then 'check_in' else 'running' end,
    'revision', p_session.study_revision, 'sourceDeviceId', p_session.source_device_id,
    'sourceDeviceName', p_session.source_device_name,
    'elapsedSeconds', floor(v_elapsed), 'eligibleSeconds', p_session.study_eligible_seconds,
    'limitMinutes', p_session.study_limit_minutes, 'serverTime', v_now, 'activeUntil', v_until,
    'reward', (select jsonb_build_object('status', e.status, 'minutes', e.awarded_minutes)
      from public.bloom_growth_reward_events e where e.profile_id = p_session.profile_id
      and e.module_id = 'study' and e.source_type = 'session' and e.source_id = p_session.id)
  );
end;
$$;
revoke all on function bloom_private.study_activity_state(public.bloom_growth_sessions) from public, anon, authenticated;

create function public.bloom_get_independent_study(p_session uuid default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_session public.bloom_growth_sessions%rowtype;
begin
  select * into v_session from public.bloom_growth_sessions s where s.profile_id = v_profile
    and s.study_activity_kind = 'independent'
    and ((p_session is null and s.status = 'in_progress') or s.id = p_session);
  if not found then return null; end if;
  return bloom_private.study_activity_state(v_session);
end;
$$;

create function public.bloom_start_independent_study(
  p_subject uuid, p_topic text, p_limit integer, p_device uuid, p_device_name text, p_operation uuid
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype;
  v_now timestamptz := clock_timestamp();
  v_topic text := nullif(trim(p_topic), '');
begin
  if p_operation is null or p_device is null or length(trim(coalesce(p_device_name, ''))) not between 1 and 80
    or length(v_topic) > 120 or p_limit not between 1 and 720 then raise exception 'Check the study session details'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-session:' || v_profile || ':' || p_operation, 0));
  select * into v_session from public.bloom_growth_sessions where profile_id = v_profile and request_id = p_operation;
  if found then
    if (v_session.study_activity_kind, v_session.item_id, v_session.study_topic, v_session.study_limit_minutes, v_session.source_device_id)
      is distinct from ('independent', p_subject, v_topic, p_limit, p_device) then
      raise exception 'Request was already used for another session';
    end if;
    return bloom_private.study_activity_state(v_session);
  end if;
  if p_subject is not null then
    perform 1 from public.bloom_growth_items where id = p_subject and profile_id = v_profile and module_id = 'study'
      and item_type = 'subject' and state = 'active' for share;
    if not found then raise exception 'Choose an active subject' using errcode = '42501'; end if;
  end if;
  insert into public.bloom_growth_sessions(profile_id, module_id, item_id, source_device_id, source_device_name,
    request_id, started_at, study_activity_kind, study_topic, study_limit_minutes, study_active_since)
  values (v_profile, 'study', p_subject, p_device, trim(p_device_name), p_operation, v_now,
    'independent', v_topic, p_limit, v_now)
  returning * into v_session;
  return bloom_private.study_activity_state(v_session);
exception when unique_violation then
  raise exception 'Resume or finish the active Study activity first' using errcode = '23505';
end;
$$;

create function bloom_private.study_nonoverlapping_seconds(p_profile uuid, p_active tstzmultirange, p_now timestamptz)
returns integer language sql stable set search_path = pg_catalog, pg_temp as $$
  with other_activity as (
    select tstzrange(w.started_at, coalesce(w.completed_at, p_now), '[)') as span
    from public.bloom_workout_sessions w where w.user_id = p_profile
      and w.status in ('in_progress', 'completed') and not w.offline_self_reported
      and w.started_at < coalesce(w.completed_at, p_now)
      and tstzrange(w.started_at, coalesce(w.completed_at, p_now), '[)') && p_active
    union all
    select tstzrange(r.started_at, coalesce(r.completed_at, p_now), '[)')
    from public.bloom_growth_sessions r where r.profile_id = p_profile and r.module_id = 'read'
      and r.status in ('in_progress', 'completed') and not r.offline_self_reported
      and r.started_at < coalesce(r.completed_at, p_now)
      and tstzrange(r.started_at, coalesce(r.completed_at, p_now), '[)') && p_active
  )
  select floor(bloom_private.study_interval_seconds(
    p_active - coalesce((select range_agg(span) from other_activity), '{}'::tstzmultirange)
  ))::integer;
$$;
revoke all on function bloom_private.study_nonoverlapping_seconds(uuid,tstzmultirange,timestamptz) from public, anon, authenticated;

create function public.bloom_transition_independent_study(p_session uuid, p_revision bigint, p_action text, p_operation uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype;
  v_operation bloom_private.study_activity_operations%rowtype;
  v_now timestamptz;
  v_until timestamptz;
  v_remaining numeric;
  v_eligible integer;
begin
  if p_session is null or p_revision is null or p_operation is null or p_action is null
    or p_action not in ('pause', 'resume', 'finish', 'cancel') then raise exception 'Choose a valid Study action'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-study-activity:' || v_profile || ':' || p_operation, 0));
  select * into v_session from public.bloom_growth_sessions where id = p_session and profile_id = v_profile
    and study_activity_kind = 'independent' for update;
  if not found then raise exception 'Study activity is unavailable' using errcode = '42501'; end if;

  select * into v_operation from bloom_private.study_activity_operations where profile_id = v_profile and operation_id = p_operation;
  if found then
    if (v_operation.session_id, v_operation.revision, v_operation.action) is distinct from (p_session, p_revision, p_action) then
      raise exception 'Operation was already used';
    end if;
    return bloom_private.study_activity_state(v_session);
  end if;
  if (v_session.status = 'completed' and p_action = 'finish') or (v_session.status = 'cancelled' and p_action = 'cancel') then
    return bloom_private.study_activity_state(v_session);
  end if;
  if v_session.status <> 'in_progress' or v_session.study_revision <> p_revision then
    raise exception 'This activity changed on another device. Refresh and try again.' using errcode = '40001';
  end if;

  v_now := clock_timestamp();
  v_remaining := coalesce(v_session.study_limit_minutes, 720) * 60
    - bloom_private.study_interval_seconds(v_session.study_active_intervals);
  if v_session.study_active_since is not null then
    v_until := least(v_now, v_session.study_active_since + make_interval(secs => least(3600, greatest(0, v_remaining))::double precision));
    if p_action = 'resume' and v_now < v_session.study_active_since + interval '1 hour' then
      raise exception 'Study is already running';
    end if;
    if v_until > v_session.study_active_since then
      v_session.study_active_intervals := v_session.study_active_intervals +
        tstzmultirange(tstzrange(v_session.study_active_since, v_until, '[)'));
    end if;
    v_remaining := coalesce(v_session.study_limit_minutes, 720) * 60
      - bloom_private.study_interval_seconds(v_session.study_active_intervals);
  end if;
  if p_action = 'resume' and v_remaining <= 0 then raise exception 'The time limit was reached. Finish to save the activity.'; end if;
  if p_action = 'finish' then
    perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || v_profile, 0));
    v_eligible := bloom_private.study_nonoverlapping_seconds(v_profile, v_session.study_active_intervals, v_now);
  end if;

  update public.bloom_growth_sessions set
    study_active_since = case when p_action = 'resume' then v_now else null end,
    study_active_intervals = v_session.study_active_intervals,
    study_eligible_seconds = v_eligible,
    study_revision = study_revision + 1,
    status = case p_action when 'finish' then 'completed' when 'cancel' then 'cancelled' else 'in_progress' end,
    completed_at = case when p_action = 'finish' then v_now end,
    duration_seconds = case when p_action = 'finish' then floor(bloom_private.study_interval_seconds(v_session.study_active_intervals))::integer end
  where id = p_session returning * into v_session;
  insert into bloom_private.study_activity_operations values (v_profile, p_operation, p_session, p_revision, p_action);
  return bloom_private.study_activity_state(v_session);
end;
$$;

revoke all on function public.bloom_get_independent_study(uuid), public.bloom_start_independent_study(uuid,text,integer,uuid,text,uuid),
  public.bloom_transition_independent_study(uuid,bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.bloom_get_independent_study(uuid), public.bloom_start_independent_study(uuid,text,integer,uuid,text,uuid),
  public.bloom_transition_independent_study(uuid,bigint,text,uuid) to authenticated;

-- Legacy endpoints can still finish their own sessions. Revision-aware activities must use their transition RPC.
do $$
declare
  v_finish text := pg_get_functiondef('bloom_private.finish_growth_session(uuid)'::regprocedure);
  v_cancel text := pg_get_functiondef('bloom_private.cancel_growth_session(uuid)'::regprocedure);
  v_offline text := pg_get_functiondef('bloom_private.sync_offline_growth_session(uuid,text,uuid,uuid,text,timestamptz,timestamptz,integer)'::regprocedure);
begin
  execute replace(v_finish, 'if v_session.status = ''completed''', 'if v_session.study_activity_kind is not null then
    raise exception ''Use the Study activity controls'' using errcode = ''42501''; end if;
  if v_session.status = ''completed''');
  execute replace(v_cancel, 'where id = p_session_id and status', 'where id = p_session_id and study_activity_kind is null and status');
  execute replace(v_offline, 'if (v_existing.module_id,', 'if v_existing.study_activity_kind is not null then
      raise exception ''Use the Study activity controls'' using errcode = ''42501''; end if;
    if (v_existing.module_id,');
end;
$$;

create or replace function bloom_private.record_growth_reward()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid;
  v_module text;
  v_source_type text;
  v_source_id uuid;
  v_rule public.bloom_growth_reward_rules%rowtype;
  v_credit public.bloom_settings%rowtype;
  v_event_id uuid;
  v_seconds integer;
  v_requested numeric;
begin
  if tg_table_name = 'bloom_growth_sessions' then
    if old.status = new.status or new.status <> 'completed' or new.offline_self_reported then return new; end if;
    v_profile := new.profile_id; v_module := new.module_id; v_source_type := 'session'; v_source_id := new.id;
    v_seconds := coalesce(new.study_eligible_seconds, new.duration_seconds);
    if new.study_activity_kind is not null and new.study_eligible_seconds is null then return new; end if;
  else
    if old.state = new.state or new.state <> 'completed' or new.module_id <> 'tasks' or new.item_type <> 'task' then return new; end if;
    v_profile := new.profile_id; v_module := new.module_id; v_source_type := 'task'; v_source_id := new.id;
  end if;
  select * into v_rule from public.bloom_growth_reward_rules where profile_id = v_profile and module_id = v_module;
  if not found or not v_rule.enabled then return new; end if;
  select * into v_credit from public.bloom_settings where user_id = v_profile;
  if not found or not v_credit.credits_enabled then return new; end if;
  if v_seconds < v_rule.minimum_session_minutes * 60 then return new; end if;
  if v_rule.require_parent_approval and not bloom_private.is_child_profile(v_profile) then return new; end if;
  v_requested := v_rule.reward_minutes;
  if v_source_type = 'session' then
    if v_module = 'study' and new.study_activity_kind is not null then
      v_requested := least(v_requested, trunc(v_seconds / 60.0 *
        coalesce(v_credit.time_award_minutes / nullif(v_credit.exercise_minutes_per_award, 0), 1), 2));
    end if;
  end if;
  if v_requested <= 0 then return new; end if;

  insert into public.bloom_growth_reward_events(profile_id, module_id, source_type, source_id, requested_minutes)
    values (v_profile, v_module, v_source_type, v_source_id, v_requested)
    on conflict (profile_id, module_id, source_type, source_id) do nothing returning id into v_event_id;
  if v_event_id is not null and not v_rule.require_parent_approval then perform bloom_private.award_growth_reward(v_event_id); end if;
  return new;
end;
$$;

commit;
