begin;

alter table public.bloom_profiles
  add column onboarding_completed_at timestamptz;

-- Preserve completion recorded by the original profile lifecycle field.
update public.bloom_profiles bp
set onboarding_completed_at = coalesce(
  nullif(to_jsonb(p)->>'updated_at', '')::timestamptz,
  nullif(to_jsonb(p)->>'created_at', '')::timestamptz,
  clock_timestamp()
)
from public.profiles p
where p.id = bp.id
  and to_jsonb(p)->>'status' = 'onboarded'
  and bp.onboarding_completed_at is null;

create or replace function public.bloom_current_profile()
returns jsonb language plpgsql stable security invoker set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_onboarding_completed_at timestamptz;
begin
  if auth.uid() is null or v_profile is null then raise exception 'Profile unavailable'; end if;
  select p.onboarding_completed_at into v_onboarding_completed_at
    from public.bloom_profiles p where p.id = v_profile;
  return jsonb_build_object(
    'profile_id', v_profile,
    'managed_child', bloom_private.is_managed_child(),
    'child_profile', bloom_private.current_is_child(),
    'onboarding_completed', v_onboarding_completed_at is not null
  );
end;
$$;
revoke all on function public.bloom_current_profile() from public, anon;
grant execute on function public.bloom_current_profile() to authenticated;

create function bloom_private.complete_onboarding(p_expected_profile_id uuid)
returns timestamptz language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_completed_at timestamptz;
begin
  if auth.uid() is null or v_profile is null then raise exception 'Sign in to complete onboarding'; end if;
  if p_expected_profile_id is distinct from v_profile then raise exception 'Active profile changed'; end if;
  if bloom_private.is_child_profile(v_profile) then raise exception 'Parent-managed profiles cannot complete onboarding'; end if;

  update public.bloom_profiles
    set onboarding_completed_at = coalesce(onboarding_completed_at, clock_timestamp())
    where id = v_profile
    returning onboarding_completed_at into v_completed_at;
  if v_completed_at is null then raise exception 'Profile unavailable'; end if;
  return v_completed_at;
end;
$$;
revoke all on function bloom_private.complete_onboarding(uuid) from public, anon, authenticated;

create function public.bloom_complete_onboarding(p_expected_profile_id uuid)
returns timestamptz language sql security definer set search_path = pg_catalog, pg_temp as $$
  select bloom_private.complete_onboarding(p_expected_profile_id);
$$;
revoke all on function public.bloom_complete_onboarding(uuid) from public, anon;
grant execute on function public.bloom_complete_onboarding(uuid) to authenticated;

commit;
