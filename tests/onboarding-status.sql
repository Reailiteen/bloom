begin;

insert into auth.users(id) values
  ('a1000000-0000-4000-8000-000000000001'),
  ('a1000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a1000000-0000-4000-8001-000000000001"}', true);

do $$
declare
  v_profile uuid;
  v_state jsonb;
  v_completed_at timestamptz;
  v_wrong_profile_rejected boolean := false;
begin
  v_state := public.bloom_current_profile();
  v_profile := (v_state->>'profile_id')::uuid;
  if v_state->>'onboarding_completed' <> 'false' then
    raise exception 'New profile should start with onboarding incomplete';
  end if;

  begin
    perform public.bloom_complete_onboarding('a1000000-0000-4000-8000-000000000002');
  exception when others then
    v_wrong_profile_rejected := true;
  end;
  if not v_wrong_profile_rejected then
    raise exception 'Cannot complete onboarding for a different profile';
  end if;

  v_completed_at := public.bloom_complete_onboarding(v_profile);
  if v_completed_at is null or public.bloom_current_profile()->>'onboarding_completed' <> 'true' then
    raise exception 'Onboarding completion was not saved to the signed-in profile';
  end if;
  if public.bloom_complete_onboarding(v_profile) <> v_completed_at then
    raise exception 'Onboarding completion should be idempotent';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","session_id":"a1000000-0000-4000-8001-000000000002"}', true);

do $$
begin
  if public.bloom_current_profile()->>'onboarding_completed' <> 'false' then
    raise exception 'Completing one account must not complete another account';
  end if;
end;
$$;

reset role;
do $$
begin
  if not exists (
    select 1 from public.bloom_profiles
    where id = '00000000-0000-0000-0000-000000000111' and onboarding_completed_at is not null
  ) then
    raise exception 'Existing onboarded profile status was not migrated';
  end if;
  if has_table_privilege('authenticated', 'public.bloom_profiles', 'UPDATE') then
    raise exception 'Authenticated users must not write onboarding status directly';
  end if;
  if has_function_privilege('anon', 'public.bloom_complete_onboarding(uuid)', 'EXECUTE') then
    raise exception 'Anonymous users must not complete onboarding';
  end if;
end;
$$;

rollback;
