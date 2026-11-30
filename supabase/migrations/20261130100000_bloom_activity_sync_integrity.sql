begin;

-- Growth-item revisions let offline task operations reject stale snapshots.
alter table public.bloom_growth_items
  add column if not exists revision bigint not null default 1;

create or replace function bloom_private.bump_growth_item_revision()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if row(new.title, new.notes, new.state, new.completed_at, new.due_date,
      new.target_minutes, new.progress_percent, new.priority, new.postponed_until,
      new.reading_status, new.reading_kind, new.author, new.genre, new.page_count,
      new.current_page, new.artwork_id)
    is distinct from row(old.title, old.notes, old.state, old.completed_at, old.due_date,
      old.target_minutes, old.progress_percent, old.priority, old.postponed_until,
      old.reading_status, old.reading_kind, old.author, old.genre, old.page_count,
      old.current_page, old.artwork_id) then
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  else
    new.revision := old.revision;
  end if;
  return new;
end;
$$;

drop trigger if exists bloom_growth_item_revision on public.bloom_growth_items;
create trigger bloom_growth_item_revision before update on public.bloom_growth_items
  for each row execute function bloom_private.bump_growth_item_revision();

create table if not exists bloom_private.offline_task_completion_operations (
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  activity_id uuid not null,
  item_id uuid not null references public.bloom_growth_items(id) on delete cascade,
  expected_revision bigint not null,
  completed_at timestamptz not null,
  outcome text not null check (outcome in ('accepted', 'archived', 'conflict')),
  created_at timestamptz not null default clock_timestamp(),
  primary key (profile_id, activity_id)
);
revoke all on bloom_private.offline_task_completion_operations from public, anon, authenticated;

-- Sanitize client results against the plan snapshot that belongs to the session.
create or replace function bloom_private.sanitize_offline_workout_results(p_results jsonb, p_snapshot jsonb)
returns jsonb language plpgsql immutable security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_item jsonb;
  v_plan jsonb;
  v_output jsonb := '[]'::jsonb;
  v_id uuid;
  v_seen uuid[] := '{}';
  v_sets integer;
  v_reps integer;
  v_duration integer;
  v_weight numeric;
  v_distance numeric;
  v_type text;
begin
  if p_results is null or jsonb_typeof(p_results) <> 'array'
    or pg_column_size(p_results) > 32768
    or jsonb_array_length(p_results) not between 1 and 100
    or jsonb_typeof(p_snapshot) <> 'array' then
    raise exception 'Invalid offline workout activity';
  end if;
  for v_item in select value from jsonb_array_elements(p_results) loop
    if jsonb_typeof(v_item) <> 'object' then raise exception 'Invalid offline workout activity'; end if;
    begin
      v_id := nullif(v_item->>'exercise_id', '')::uuid;
      v_sets := nullif(v_item->>'sets_completed', '')::integer;
      v_reps := nullif(v_item->>'reps_completed', '')::integer;
      v_duration := nullif(v_item->>'duration_seconds', '')::integer;
      v_weight := nullif(v_item->>'weight_kg', '')::numeric;
      v_distance := nullif(v_item->>'distance_km', '')::numeric;
    exception when others then
      raise exception 'Invalid offline workout activity';
    end;
    if v_id is null or v_id = any(v_seen) or v_sets is null or v_sets not between 1 and 20 then
      raise exception 'Invalid offline workout activity';
    end if;
    select value into v_plan from jsonb_array_elements(p_snapshot)
      where value->>'exercise_id' = v_id::text limit 1;
    if jsonb_array_length(p_snapshot) > 0 and v_plan is null then
      raise exception 'Completed exercise is not in the original workout plan';
    end if;
    v_type := v_plan->>'measurement_type';
    if v_type in ('reps_only', 'reps_weight') or v_plan is null then
      if v_reps is null or v_reps not between 1 and 1000 or v_duration is not null
        or (v_weight is not null and (v_weight < 0 or v_weight > 1000 or v_type = 'reps_only'))
        or v_distance is not null then raise exception 'Invalid offline workout activity'; end if;
      v_output := v_output || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'exercise_id', v_id, 'sets_completed', v_sets, 'reps_completed', v_reps, 'weight_kg', v_weight
      )));
    elsif v_type in ('time_only', 'time_distance') then
      if v_duration is null or v_duration not between 1 and 86400 or v_reps is not null
        or (v_distance is not null and (v_distance <= 0 or v_distance > 1000 or v_type <> 'time_distance'))
        or v_weight is not null then raise exception 'Invalid offline workout activity'; end if;
      v_output := v_output || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'exercise_id', v_id, 'sets_completed', v_sets, 'duration_seconds', v_duration, 'distance_km', v_distance
      )));
    else
      raise exception 'Invalid offline workout activity';
    end if;
    v_seen := array_append(v_seen, v_id);
  end loop;
  return v_output;
end;
$$;

create or replace function bloom_private.sync_offline_workout(
  p_activity_id uuid, p_plan_id uuid, p_started_at timestamptz, p_completed_at timestamptz,
  p_duration_seconds integer, p_results jsonb
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_existing public.bloom_workout_sessions%rowtype;
  v_plan public.bloom_workout_plans%rowtype;
  v_snapshot jsonb;
  v_results jsonb;
  v_session_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  if v_profile is null or not bloom_private.has_module_access(v_profile, 'exercise') then
    raise exception 'Exercise access is required' using errcode = '42501';
  end if;
  if p_activity_id is null or p_started_at is null or p_completed_at is null
    or p_completed_at < p_started_at or p_completed_at > v_now + interval '5 minutes'
    or p_duration_seconds is null or p_duration_seconds not between 1 and 43200 then
    raise exception 'Invalid offline workout activity';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-offline-workout:' || v_profile::text || ':' || p_activity_id::text, 0));

  -- The queue uses the original server session ID when a finish request fails.
  -- Reconcile that row in place so its plan, ledger links, and history identity survive.
  select * into v_existing from public.bloom_workout_sessions s
    where s.id = p_activity_id and s.user_id = v_profile for update;
  if found then
    if v_existing.started_at is distinct from p_started_at then
      raise exception 'Offline workout does not match its original session';
    end if;
    if v_existing.status = 'completed' then
      return jsonb_build_object('session_id', v_existing.id, 'status', 'accepted', 'duplicate', true,
        'credits_earned_minutes', v_existing.credits_earned_minutes,
        'duration_seconds', v_existing.active_duration_seconds);
    end if;
    if v_existing.status = 'cancelled' then
      return jsonb_build_object('session_id', v_existing.id, 'status', 'cancelled', 'duplicate', false,
        'reason', 'This workout was cancelled on another device.');
    end if;
    v_results := bloom_private.sanitize_offline_workout_results(p_results, v_existing.plan_snapshot);
    update public.bloom_workout_sessions s set
      status = 'completed', completed_at = p_completed_at,
      active_duration_seconds = p_duration_seconds,
      credits_enabled_at_completion = false, credits_earned_minutes = 0,
      exercise_results = v_results, offline_self_reported = true
      where s.id = v_existing.id returning * into v_existing;
    return jsonb_build_object('session_id', v_existing.id, 'status', 'accepted', 'duplicate', false,
      'credits_earned_minutes', 0, 'duration_seconds', v_existing.active_duration_seconds);
  end if;

  select * into v_existing from public.bloom_workout_sessions s
    where s.user_id = v_profile and s.client_activity_id = p_activity_id for update;
  if found then
    return jsonb_build_object('session_id', v_existing.id, 'status', 'accepted', 'duplicate', true,
      'credits_earned_minutes', v_existing.credits_earned_minutes,
      'duration_seconds', v_existing.active_duration_seconds);
  end if;

  select * into v_plan from public.bloom_workout_plans p where p.id = p_plan_id and p.user_id = v_profile;
  if found then
    select coalesce(jsonb_agg(jsonb_build_object(
      'exercise_id', pe.exercise_id, 'name', e.name, 'measurement_type', e.measurement_type,
      'sets', pe.sets, 'target_reps', pe.target_reps, 'target_seconds', pe.target_seconds,
      'target_weight_kg', pe.target_weight_kg, 'target_distance_km', pe.target_distance_km
    ) order by pe.position), '[]'::jsonb) into v_snapshot
    from public.bloom_plan_exercises pe join public.exercises e on e.id = pe.exercise_id
    where pe.plan_id = v_plan.id;
  else
    v_snapshot := '[]'::jsonb;
  end if;
  v_results := bloom_private.sanitize_offline_workout_results(p_results, v_snapshot);
  insert into public.bloom_workout_sessions(
    user_id, plan_id, plan_snapshot, status, started_at, completed_at, active_duration_seconds,
    credits_enabled_at_completion, credits_earned_minutes, exercise_results, offline_self_reported, client_activity_id
  ) values (
    v_profile, case when v_plan.id is not null then v_plan.id else null end, v_snapshot,
    'completed', p_started_at, p_completed_at, p_duration_seconds, false, 0, v_results, true, p_activity_id
  ) returning id into v_session_id;
  return jsonb_build_object('session_id', v_session_id, 'status', 'accepted', 'duplicate', false,
    'credits_earned_minutes', 0, 'duration_seconds', p_duration_seconds);
end;
$$;

create or replace function bloom_private.sync_offline_growth_session(
  p_activity_id uuid, p_module_id text, p_item_id uuid, p_source_device_id uuid,
  p_source_device_name text, p_started_at timestamptz, p_completed_at timestamptz, p_duration_seconds integer
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_existing public.bloom_growth_sessions%rowtype;
  v_session_id uuid;
  v_result_duration integer;
  v_now timestamptz := clock_timestamp();
begin
  if v_profile is null or p_module_id not in ('study', 'read')
    or not bloom_private.has_module_access(v_profile, p_module_id) then
    raise exception 'Module access is required' using errcode = '42501';
  end if;
  if p_activity_id is null or p_item_id is null or p_source_device_id is null
    or p_source_device_name is null or char_length(trim(p_source_device_name)) not between 1 and 80
    or p_started_at is null or p_completed_at is null or p_completed_at < p_started_at
    or p_completed_at > v_now + interval '5 minutes'
    or p_duration_seconds is null or p_duration_seconds not between 1 and 43200 then
    raise exception 'Invalid offline session activity';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-session:' || v_profile::text || ':' || p_activity_id::text, 0));

  select * into v_existing from public.bloom_growth_sessions s
    where s.id = p_activity_id and s.profile_id = v_profile for update;
  if found then
    if (v_existing.module_id, v_existing.item_id, v_existing.source_device_id, v_existing.started_at)
      is distinct from (p_module_id, p_item_id, p_source_device_id, p_started_at) then
      raise exception 'Offline session does not match its original session';
    end if;
    if v_existing.status = 'completed' then
      return jsonb_build_object('session_id', v_existing.id, 'status', 'accepted', 'duplicate', true,
        'credits_earned_minutes', 0, 'duration_seconds', v_existing.duration_seconds);
    end if;
    if v_existing.status = 'cancelled' then
      return jsonb_build_object('session_id', v_existing.id, 'status', 'cancelled', 'duplicate', false,
        'reason', 'This session was cancelled on another device.');
    end if;
    update public.bloom_growth_sessions s set status = 'completed', completed_at = p_completed_at,
      duration_seconds = p_duration_seconds, offline_self_reported = true
      where s.id = v_existing.id returning s.id, s.duration_seconds into v_session_id, v_result_duration;
    return jsonb_build_object('session_id', v_session_id, 'status', 'accepted', 'duplicate', false,
      'credits_earned_minutes', 0, 'duration_seconds', v_result_duration);
  end if;

  select * into v_existing from public.bloom_growth_sessions s
    where s.profile_id = v_profile and s.request_id = p_activity_id for update;
  if found then
    return jsonb_build_object('session_id', v_existing.id, 'status', 'accepted', 'duplicate', true,
      'credits_earned_minutes', 0, 'duration_seconds', v_existing.duration_seconds);
  end if;
  if not exists (select 1 from public.bloom_growth_items i
    where i.id = p_item_id and i.profile_id = v_profile and i.module_id = p_module_id) then
    raise exception 'Item not found' using errcode = '42501';
  end if;
  insert into public.bloom_growth_sessions(
    profile_id, module_id, item_id, source_device_id, source_device_name,
    request_id, status, started_at, completed_at, duration_seconds, offline_self_reported
  ) values (
    v_profile, p_module_id, p_item_id, p_source_device_id, trim(p_source_device_name),
    p_activity_id, 'completed', p_started_at, p_completed_at, p_duration_seconds, true
  ) returning id into v_session_id;
  return jsonb_build_object('session_id', v_session_id, 'status', 'accepted', 'duplicate', false,
    'credits_earned_minutes', 0, 'duration_seconds', p_duration_seconds);
end;
$$;

create or replace function bloom_private.sync_offline_task_completion_v2(
  p_activity_id uuid, p_item_id uuid, p_expected_revision bigint, p_completed_at timestamptz
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_item public.bloom_growth_items%rowtype;
  v_operation bloom_private.offline_task_completion_operations%rowtype;
  v_outcome text;
  v_now timestamptz := clock_timestamp();
begin
  if v_profile is null or not bloom_private.has_module_access(v_profile, 'tasks') then
    raise exception 'Tasks access is required' using errcode = '42501';
  end if;
  if p_activity_id is null or p_item_id is null or p_expected_revision is null or p_expected_revision < 0
    or p_completed_at is null or p_completed_at > v_now + interval '5 minutes' then
    raise exception 'Invalid offline task completion';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-offline-task:' || v_profile::text || ':' || p_activity_id::text, 0));
  select * into v_operation from bloom_private.offline_task_completion_operations o
    where o.profile_id = v_profile and o.activity_id = p_activity_id;
  if found then
    if (v_operation.item_id, v_operation.expected_revision, v_operation.completed_at)
      is distinct from (p_item_id, p_expected_revision, p_completed_at) then
      raise exception 'Task completion key was already used for a different operation';
    end if;
    return jsonb_build_object('item_id', v_operation.item_id, 'status', v_operation.outcome, 'duplicate', true);
  end if;
  select * into v_item from public.bloom_growth_items i where i.id = p_item_id
    and i.profile_id = v_profile and i.module_id = 'tasks' and i.item_type = 'task' for update;
  if not found then raise exception 'Task not found' using errcode = '42501'; end if;
  if v_item.state = 'archived' then
    v_outcome := 'archived';
  elsif p_expected_revision = 0 or v_item.revision <> p_expected_revision or v_item.updated_at > p_completed_at then
    v_outcome := 'conflict';
  elsif v_item.state = 'completed' then
    v_outcome := 'accepted';
  else
    update public.bloom_growth_items set state = 'completed', completed_at = p_completed_at,
      progress_percent = 100 where id = v_item.id;
    v_outcome := 'accepted';
  end if;
  insert into bloom_private.offline_task_completion_operations(
    profile_id, activity_id, item_id, expected_revision, completed_at, outcome
  ) values (v_profile, p_activity_id, p_item_id, p_expected_revision, p_completed_at, v_outcome);
  return jsonb_build_object('item_id', p_item_id, 'status', v_outcome, 'duplicate', false);
end;
$$;

-- Old clients cannot send the task revision and event time. Remove that unsafe
-- endpoint so an old queued completion cannot overwrite a later reopen.
drop function if exists public.bloom_sync_offline_task_completion(uuid, uuid);
drop function if exists bloom_private.sync_offline_task_completion(uuid, uuid);

create or replace function public.bloom_sync_offline_task_completion_v2(
  p_activity_id uuid, p_item_id uuid, p_expected_revision bigint, p_completed_at timestamptz
) returns jsonb language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.sync_offline_task_completion_v2(p_activity_id, p_item_id, p_expected_revision, p_completed_at);
$$;

revoke all on function bloom_private.bump_growth_item_revision(),
  bloom_private.sanitize_offline_workout_results(jsonb, jsonb),
  bloom_private.sync_offline_task_completion_v2(uuid, uuid, bigint, timestamptz),
  public.bloom_sync_offline_task_completion_v2(uuid, uuid, bigint, timestamptz)
  from public, anon, authenticated;
grant execute on function bloom_private.sync_offline_task_completion_v2(uuid, uuid, bigint, timestamptz),
  public.bloom_sync_offline_task_completion_v2(uuid, uuid, bigint, timestamptz) to authenticated;

commit;
