begin;

create table bloom_private.workout_plan_create_operations (
  actor_profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  request_id uuid not null,
  target_profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  operation_payload jsonb not null,
  plan_id uuid references public.bloom_workout_plans(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (actor_profile_id, request_id)
);
revoke all on bloom_private.workout_plan_create_operations from public, anon, authenticated;

create function bloom_private.create_workout_plan_v2(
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
  if p_request_id is null or p_title is null or char_length(trim(p_title)) not between 1 and 100
    or p_scheduled_days is null then raise exception 'Check the workout plan details'; end if;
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

create function public.bloom_create_workout_plan_v2(
  p_request_id uuid, p_title text, p_exercises jsonb, p_scheduled_days smallint[]
) returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.create_workout_plan_v2(auth.uid(), p_request_id, p_title, p_exercises, p_scheduled_days);
$$;
revoke all on function public.bloom_create_workout_plan_v2(uuid, text, jsonb, smallint[]) from public, anon;
grant execute on function public.bloom_create_workout_plan_v2(uuid, text, jsonb, smallint[]) to authenticated;

create function public.bloom_create_plan_for_user_v2(
  p_user_id uuid, p_request_id uuid, p_title text, p_exercises jsonb, p_scheduled_days smallint[]
) returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.create_workout_plan_v2(p_user_id, p_request_id, p_title, p_exercises, p_scheduled_days);
$$;
revoke all on function public.bloom_create_plan_for_user_v2(uuid, uuid, text, jsonb, smallint[]) from public, anon;
grant execute on function public.bloom_create_plan_for_user_v2(uuid, uuid, text, jsonb, smallint[]) to authenticated;

commit;
