begin;

do $$
begin
  if has_function_privilege('anon', 'public.bloom_website_start_waitlist_v2(text,text,uuid,boolean,boolean,boolean,text,text[],boolean,text)', 'execute')
    or has_function_privilege('authenticated', 'public.bloom_website_get_preferences_v2(uuid,uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.bloom_website_manage_v2(uuid,uuid,text,boolean,boolean,text,text[],boolean,text)', 'execute') then
    raise exception 'Client roles must not execute waitlist RPCs';
  end if;
end;
$$;

set local role service_role;

do $$
declare
  v_email text := 'bloom-platform-test@example.invalid';
  v_legacy_email text := 'bloom-legacy-test@example.invalid';
  v_generation uuid := gen_random_uuid();
  v_key uuid := gen_random_uuid();
  v_id uuid;
  v_result jsonb;
  v_prefs jsonb;
begin
  perform public.bloom_website_start_waitlist(
    v_legacy_email, repeat('a', 64), gen_random_uuid(), false, false, true, 'legacy'
  );
  if (select device_codes from public.bloom_website_waitlist where email_normalized = v_legacy_email)
    is distinct from array['ios'] then
    raise exception 'Legacy iPhone signup must default to iOS only';
  end if;
  v_result := public.bloom_website_start_waitlist_v2(
    v_email, repeat('b', 64), v_generation, true, false, true, 'test-v2',
    array['ios', 'windows'], true, 'family'
  );
  v_id := (v_result->>'id')::uuid;
  if (v_result->>'should_send')::boolean is not true
    or not public.bloom_website_confirm_waitlist(v_id, v_generation) then
    raise exception 'New waitlist registration must be confirmable';
  end if;
  perform public.bloom_website_start_management(v_email, v_key);
  v_prefs := public.bloom_website_get_preferences_v2(v_id, v_key);
  if v_prefs is distinct from '{"device_codes":["ios","windows"],"is_parent":true,"primary_interest":"family","beta_interest":true,"marketing_consent":false}'::jsonb then
    raise exception 'Saved signup preferences do not match expected values';
  end if;

  v_result := public.bloom_website_start_waitlist_v2(
    v_email, repeat('b', 64), gen_random_uuid(), false, true, true, 'test-v2',
    array['macos'], false, null
  );
  if (v_result->>'should_send')::boolean is not false
    or public.bloom_website_get_preferences_v2(v_id, v_key) is distinct from v_prefs then
    raise exception 'A repeated public signup must not change a confirmed profile';
  end if;

  begin
    perform public.bloom_website_manage_v2(v_id, v_key, 'update', false, true, 'test-v2',
      array['android', 'android'], false, 'focus');
    raise exception 'Duplicate device codes should fail';
  exception when check_violation then
    null;
  end;
  if public.bloom_website_get_preferences_v2(v_id, v_key) is distinct from v_prefs then
    raise exception 'A rejected update must leave the token and preferences intact';
  end if;
  if not public.bloom_website_manage_v2(v_id, v_key, 'update', false, true, 'test-v2',
    array['android', 'macos'], false, 'focus') then
    raise exception 'Management update failed';
  end if;
  if public.bloom_website_get_preferences_v2(v_id, v_key) is not null then
    raise exception 'Successful update must consume its management token';
  end if;

  perform public.bloom_website_start_management(v_email, v_key);
  v_prefs := public.bloom_website_get_preferences_v2(v_id, v_key);
  if v_prefs is distinct from '{"device_codes":["android","macos"],"is_parent":false,"primary_interest":"focus","beta_interest":false,"marketing_consent":true}'::jsonb then
    raise exception 'Updated preferences do not match expected values';
  end if;
  if not public.bloom_website_manage_v2(v_id, v_key, 'unsubscribe', false, false, 'test-v2',
    null, null, null) then
    raise exception 'Waitlist unsubscribe should still work';
  end if;
  if not exists (select 1 from public.bloom_website_waitlist where id = v_id and status = 'unsubscribed' and not marketing_consent) then
    raise exception 'Unsubscribing must clear newsletter consent';
  end if;
end;
$$;

reset role;

do $$
begin
  if has_function_privilege('anon', 'public.bloom_website_register_waitlist(text,text,text,text[],boolean,text,boolean,boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.bloom_website_register_waitlist(text,text,text,text[],boolean,text,boolean,boolean)', 'execute') then
    raise exception 'Client roles must not register directly';
  end if;
end;
$$;

set local role service_role;

do $$
declare
  v_email text := 'bloom-direct-test@example.invalid';
  v_legacy_email text := 'bloom-legacy-test@example.invalid';
begin
  perform public.bloom_website_register_waitlist(v_email, 'Example Person', 'test-v3', array['ios', 'windows'], true, 'family', true, false);
  perform public.bloom_website_register_waitlist(v_email, 'Duplicate Name', 'test-v3', array['android'], false, 'focus', false, true);
  perform public.bloom_website_register_waitlist(v_legacy_email, 'Example Legacy', 'test-v3', array['macos'], null, null, false, false);
  perform public.bloom_website_register_waitlist('bloom-platform-test@example.invalid', 'Example Unsubscribed', 'test-v3', array['macos'], null, null, false, false);

  if not exists (select 1 from public.bloom_website_waitlist where email_normalized = v_email
    and full_name = 'Example Person' and status = 'registered' and confirmed_at is null
    and confirmation_generation is null and device_codes = array['ios', 'windows']
    and is_parent and primary_interest = 'family' and beta_interest and not marketing_consent) then
    raise exception 'Direct signup must save name and preferences once, without verification';
  end if;
  if not exists (select 1 from public.bloom_website_waitlist where email_normalized = v_legacy_email
    and status = 'registered' and full_name = 'Example Legacy' and confirmation_generation is null) then
    raise exception 'An old pending signup must switch to direct registration';
  end if;
  if not exists (select 1 from public.bloom_website_waitlist where email_normalized = 'bloom-platform-test@example.invalid'
    and status = 'unsubscribed' and full_name is null) then
    raise exception 'An unverified signup must not overwrite an unsubscribe';
  end if;
end;
$$;

rollback;
