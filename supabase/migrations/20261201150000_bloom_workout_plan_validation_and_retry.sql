begin;

create function bloom_private.assert_workout_plan_days(p_days smallint[])
returns void language plpgsql immutable security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if p_days is null or cardinality(p_days) not between 1 and 7
    or exists (select 1 from unnest(p_days) as day(value) where value not between 1 and 7)
    or (select count(distinct value) from unnest(p_days) as day(value)) <> cardinality(p_days) then
    raise exception 'Choose at least one and no more than seven unique workout days';
  end if;
end;
$$;
revoke all on function bloom_private.assert_workout_plan_days(smallint[]) from public, anon;
grant execute on function bloom_private.assert_workout_plan_days(smallint[]) to authenticated;

create or replace function bloom_private.bump_workout_plan_revision()
returns trigger language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if new.revision is distinct from old.revision then
    return new;
  end if;
  if new.title is distinct from old.title or new.scheduled_days is distinct from old.scheduled_days
    or new.updated_at is distinct from old.updated_at then
    new.revision := old.revision + 1;
  else
    new.revision := old.revision;
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.bump_workout_plan_revision() from public, anon, authenticated;

create or replace function public.bloom_create_workout_plan_scheduled(
  p_title text, p_exercises jsonb, p_scheduled_days smallint[]
)
returns uuid language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare v_plan_id uuid;
begin
  perform bloom_private.assert_workout_plan_days(p_scheduled_days);
  v_plan_id := public.bloom_create_workout_plan(p_title, p_exercises);
  update public.bloom_workout_plans set scheduled_days = p_scheduled_days
    where id = v_plan_id and user_id = bloom_private.current_profile_id();
  if not found then raise exception 'Workout plan not found'; end if;
  return v_plan_id;
end;
$$;

create or replace function public.bloom_create_plan_for_user_scheduled(
  p_user_id uuid, p_title text, p_exercises jsonb, p_scheduled_days smallint[]
)
returns uuid language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare v_plan_id uuid;
begin
  perform bloom_private.assert_workout_plan_days(p_scheduled_days);
  v_plan_id := public.bloom_create_plan_for_user(p_user_id, p_title, p_exercises);
  update public.bloom_workout_plans set scheduled_days = p_scheduled_days
    where id = v_plan_id and user_id = p_user_id;
  if not found then raise exception 'Workout plan not found'; end if;
  return v_plan_id;
end;
$$;

create or replace function bloom_private.create_workout_plan_v2(
  p_target_profile_id uuid, p_request_id uuid, p_title text, p_exercises jsonb, p_scheduled_days smallint[]
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_actor uuid := bloom_private.current_profile_id();
  v_payload jsonb;
  v_existing bloom_private.workout_plan_create_operations%rowtype;
  v_plan_id uuid;
begin
  if v_actor is null then raise exception 'Sign in to save a workout plan' using errcode = '42501'; end if;
  if p_target_profile_id is null or (p_target_profile_id <> v_actor and not bloom_private.is_parent_of(p_target_profile_id)) then
    raise exception 'Family access required' using errcode = '42501';
  end if;
  if p_request_id is null or p_title is null or char_length(trim(p_title)) not between 1 and 100 then
    raise exception 'Check the workout plan details';
  end if;
  perform bloom_private.assert_workout_plan_days(p_scheduled_days);
  v_payload := jsonb_build_object('target_profile_id', p_target_profile_id, 'title', trim(p_title),
    'exercises', p_exercises, 'scheduled_days', to_jsonb(p_scheduled_days));
  perform pg_advisory_xact_lock(hashtextextended('bloom-workout-create:' || v_actor::text || ':' || p_request_id::text, 0));
  select * into v_existing from bloom_private.workout_plan_create_operations o
    where o.actor_profile_id = v_actor and o.request_id = p_request_id for update;
  if found then
    if v_existing.operation_payload is distinct from v_payload then
      raise exception 'Request was already used for a different workout plan';
    end if;
    if v_existing.plan_id is null then raise exception 'This workout plan was deleted after it was saved'; end if;
    return v_existing.plan_id;
  end if;

  if p_target_profile_id = v_actor then
    v_plan_id := public.bloom_create_workout_plan_scheduled(p_title, p_exercises, p_scheduled_days);
  else
    v_plan_id := public.bloom_create_plan_for_user_scheduled(p_target_profile_id, p_title, p_exercises, p_scheduled_days);
  end if;
  insert into bloom_private.workout_plan_create_operations(
    actor_profile_id, request_id, target_profile_id, operation_payload, plan_id
  ) values (v_actor, p_request_id, p_target_profile_id, v_payload, v_plan_id);
  return v_plan_id;
end;
$$;
revoke all on function bloom_private.create_workout_plan_v2(uuid, uuid, text, jsonb, smallint[]) from public, anon, authenticated;
grant execute on function bloom_private.create_workout_plan_v2(uuid, uuid, text, jsonb, smallint[]) to authenticated;

create or replace function bloom_private.update_workout_plan_v2(
  p_user_id uuid, p_plan_id uuid, p_expected_revision bigint, p_title text,
  p_exercises jsonb, p_scheduled_days smallint[]
) returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_revision bigint;
  v_title text;
  v_days smallint[];
  v_current_exercises jsonb;
begin
  if auth.uid() is null or p_user_id is null
    or (p_user_id <> auth.uid() and not bloom_private.is_parent_of(p_user_id)) then
    raise exception 'Family access required' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 100 then
    raise exception 'Plan name must be between 1 and 100 characters';
  end if;
  if jsonb_typeof(p_exercises) is distinct from 'array' or jsonb_array_length(p_exercises) not between 1 and 50 then
    raise exception 'Choose between 1 and 50 exercises';
  end if;
  perform bloom_private.assert_workout_plan_days(p_scheduled_days);

  select p.revision, p.title, p.scheduled_days into v_revision, v_title, v_days
    from public.bloom_workout_plans p where p.id = p_plan_id and p.user_id = p_user_id for update;
  if not found then raise exception 'Workout plan not found'; end if;

  if p_expected_revision is null then
    raise exception 'Could not confirm the current workout plan revision';
  end if;
  if p_expected_revision <> v_revision then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'exercise_id', e.exercise_id, 'sets', e.sets,
      'target', coalesce(e.target_reps, e.target_seconds),
      'weight_kg', e.target_weight_kg, 'distance_km', e.target_distance_km
    )) order by e.position), '[]'::jsonb)
      into v_current_exercises from public.bloom_plan_exercises e where e.plan_id = p_plan_id;
    if p_expected_revision < v_revision and v_title = trim(p_title)
      and v_days = p_scheduled_days and v_current_exercises = p_exercises then
      return v_revision;
    end if;
    raise exception 'Workout plan changed on another device. Refresh it and try again.' using errcode = '40001';
  end if;

  perform bloom_private.update_workout_plan(p_user_id, p_plan_id, p_title, p_exercises);
  update public.bloom_workout_plans set scheduled_days = p_scheduled_days, updated_at = clock_timestamp()
    where id = p_plan_id and user_id = p_user_id;
  if not found then raise exception 'Workout plan not found'; end if;
  update public.bloom_workout_plans set revision = p_expected_revision + 1, updated_at = clock_timestamp()
    where id = p_plan_id and user_id = p_user_id returning revision into v_revision;
  if not found then raise exception 'Workout plan not found'; end if;
  return v_revision;
end;
$$;
revoke all on function bloom_private.update_workout_plan_v2(uuid, uuid, bigint, text, jsonb, smallint[]) from public, anon, authenticated;
grant execute on function bloom_private.update_workout_plan_v2(uuid, uuid, bigint, text, jsonb, smallint[]) to authenticated;

commit;
