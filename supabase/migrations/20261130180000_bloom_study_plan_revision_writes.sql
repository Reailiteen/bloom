begin;

create table public.bloom_study_plan_state (
  profile_id uuid primary key references public.bloom_profiles(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bloom_study_plan_state enable row level security;
revoke all on public.bloom_study_plan_state from public, anon, authenticated;

create function bloom_private.get_study_plan_revision()
returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.current_profile_id(); v_revision bigint;
begin
  if v_profile is null then raise exception 'Sign in to load the study schedule' using errcode = '42501'; end if;
  if not bloom_private.has_module_access(v_profile, 'study') then
    raise exception 'Study access is not assigned' using errcode = '42501';
  end if;
  select revision into v_revision from public.bloom_study_plan_state where profile_id = v_profile;
  return coalesce(v_revision, 1);
end;
$$;
revoke all on function bloom_private.get_study_plan_revision() from public, anon, authenticated;
grant execute on function bloom_private.get_study_plan_revision() to authenticated;

create function public.bloom_get_study_plan_revision()
returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.get_study_plan_revision();
$$;
revoke all on function public.bloom_get_study_plan_revision() from public, anon;
grant execute on function public.bloom_get_study_plan_revision() to authenticated;

create function bloom_private.save_study_plan_v2(p_expected_revision bigint, p_entries jsonb)
returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_revision bigint;
begin
  if v_profile is null then raise exception 'Sign in to save a study plan' using errcode = '42501'; end if;
  if not bloom_private.has_module_access(v_profile, 'study') then
    raise exception 'Study access is not assigned' using errcode = '42501';
  end if;
  insert into public.bloom_study_plan_state(profile_id) values (v_profile) on conflict (profile_id) do nothing;
  select revision into v_revision from public.bloom_study_plan_state where profile_id = v_profile for update;
  if p_expected_revision is null or p_expected_revision <> v_revision then
    raise exception 'Study schedule changed on another device. Refresh it and try again.' using errcode = '40001';
  end if;
  perform bloom_private.save_study_plan(p_entries);
  update public.bloom_study_plan_state set revision = v_revision + 1, updated_at = clock_timestamp()
    where profile_id = v_profile returning revision into v_revision;
  return v_revision;
end;
$$;
revoke all on function bloom_private.save_study_plan_v2(bigint, jsonb) from public, anon, authenticated;
grant execute on function bloom_private.save_study_plan_v2(bigint, jsonb) to authenticated;

create function public.bloom_save_study_plan_v2(p_expected_revision bigint, p_entries jsonb)
returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.save_study_plan_v2(p_expected_revision, p_entries);
$$;
revoke all on function public.bloom_save_study_plan_v2(bigint, jsonb) from public, anon;
grant execute on function public.bloom_save_study_plan_v2(bigint, jsonb) to authenticated;
revoke all on function public.bloom_save_study_plan(jsonb) from public, anon, authenticated;

commit;
