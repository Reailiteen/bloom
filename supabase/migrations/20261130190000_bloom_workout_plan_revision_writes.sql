begin;

alter table public.bloom_workout_plans
  add column revision bigint not null default 1 check (revision > 0);

create function bloom_private.bump_workout_plan_revision()
returns trigger language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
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
create trigger bloom_workout_plan_revision
  before update on public.bloom_workout_plans
  for each row execute function bloom_private.bump_workout_plan_revision();

create function bloom_private.update_workout_plan_v2(
  p_user_id uuid, p_plan_id uuid, p_expected_revision bigint, p_title text,
  p_exercises jsonb, p_scheduled_days smallint[]
) returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_revision bigint;
begin
  if auth.uid() is null or p_user_id is null
    or (p_user_id <> auth.uid() and not bloom_private.is_parent_of(p_user_id)) then
    raise exception 'Family access required' using errcode = '42501';
  end if;
  select revision into v_revision from public.bloom_workout_plans p
    where p.id = p_plan_id and p.user_id = p_user_id for update;
  if not found then raise exception 'Workout plan not found'; end if;
  if p_expected_revision is null or p_expected_revision <> v_revision then
    raise exception 'Workout plan changed on another device. Refresh it and try again.' using errcode = '40001';
  end if;
  if p_scheduled_days is null then raise exception 'Choose a valid workout schedule'; end if;
  perform bloom_private.update_workout_plan(p_user_id, p_plan_id, p_title, p_exercises);
  update public.bloom_workout_plans set scheduled_days = p_scheduled_days, updated_at = clock_timestamp()
    where id = p_plan_id and user_id = p_user_id returning revision into v_revision;
  if not found then raise exception 'Workout plan not found'; end if;
  return v_revision;
end;
$$;
revoke all on function bloom_private.update_workout_plan_v2(uuid, uuid, bigint, text, jsonb, smallint[]) from public, anon, authenticated;
grant execute on function bloom_private.update_workout_plan_v2(uuid, uuid, bigint, text, jsonb, smallint[]) to authenticated;

create function public.bloom_update_workout_plan_v2(
  p_plan_id uuid, p_expected_revision bigint, p_title text, p_exercises jsonb, p_scheduled_days smallint[]
) returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.update_workout_plan_v2(auth.uid(), p_plan_id, p_expected_revision, p_title, p_exercises, p_scheduled_days);
$$;
revoke all on function public.bloom_update_workout_plan_v2(uuid, bigint, text, jsonb, smallint[]) from public, anon;
grant execute on function public.bloom_update_workout_plan_v2(uuid, bigint, text, jsonb, smallint[]) to authenticated;

create function public.bloom_update_plan_for_user_v2(
  p_user_id uuid, p_plan_id uuid, p_expected_revision bigint, p_title text,
  p_exercises jsonb, p_scheduled_days smallint[]
) returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.update_workout_plan_v2(p_user_id, p_plan_id, p_expected_revision, p_title, p_exercises, p_scheduled_days);
$$;
revoke all on function public.bloom_update_plan_for_user_v2(uuid, uuid, bigint, text, jsonb, smallint[]) from public, anon;
grant execute on function public.bloom_update_plan_for_user_v2(uuid, uuid, bigint, text, jsonb, smallint[]) to authenticated;

revoke all on function public.bloom_update_workout_plan(uuid, text, jsonb),
  public.bloom_update_workout_plan_scheduled(uuid, text, jsonb, smallint[]),
  public.bloom_update_plan_for_user(uuid, uuid, text, jsonb),
  public.bloom_update_plan_for_user_scheduled(uuid, uuid, text, jsonb, smallint[])
  from public, anon, authenticated;

commit;
