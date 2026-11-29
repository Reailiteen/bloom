-- Keep existing registrations subscribed only to the iPhone updates they requested.
alter table public.bloom_website_waitlist
  add column device_codes text[] not null default array['ios']::text[],
  add column is_parent boolean,
  add column primary_interest text,
  add constraint bloom_website_waitlist_device_codes_check check (
    array_ndims(device_codes) = 1
    and cardinality(device_codes) between 1 and 4
    and array_position(device_codes, null) is null
    and device_codes <@ array['ios', 'macos', 'android', 'windows']::text[]
    and cardinality(device_codes) = (('ios' = any(device_codes))::integer
      + ('macos' = any(device_codes))::integer + ('android' = any(device_codes))::integer
      + ('windows' = any(device_codes))::integer)
  ),
  add constraint bloom_website_waitlist_interest_check check (
    primary_interest in ('focus', 'productivity', 'family', 'exploring')
  );

comment on table public.bloom_website_waitlist is 'Adult-submitted Bloom launch waitlist. Access is restricted to the server-side service role.';

create function public.bloom_website_start_waitlist_v2(
  p_email text, p_email_fingerprint text, p_generation uuid,
  p_beta_interest boolean, p_marketing_consent boolean, p_adult_or_guardian boolean,
  p_policy_version text, p_device_codes text[], p_is_parent boolean, p_primary_interest text
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_result jsonb;
begin
  if p_beta_interest and not coalesce('ios' = any(p_device_codes), false) then
    raise exception 'iPhone beta requires iPhone launch updates';
  end if;
  v_result := public.bloom_website_start_waitlist(
    p_email, p_email_fingerprint, p_generation, p_beta_interest,
    p_marketing_consent, p_adult_or_guardian, p_policy_version
  );
  if (v_result->>'should_send')::boolean then
    update public.bloom_website_waitlist
    set device_codes = p_device_codes, is_parent = p_is_parent, primary_interest = p_primary_interest
    where id = (v_result->>'id')::uuid and confirmation_generation = p_generation;
  end if;
  return v_result;
end;
$$;

create function public.bloom_website_manage_v2(
  p_id uuid, p_generation uuid, p_action text,
  p_beta_interest boolean, p_marketing_consent boolean, p_policy_version text,
  p_device_codes text[], p_is_parent boolean, p_primary_interest text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_action = 'update' and p_beta_interest and not coalesce('ios' = any(p_device_codes), false) then
    raise exception 'iPhone beta requires iPhone launch updates';
  end if;
  if not public.bloom_website_manage(
    p_id, p_generation, p_action, p_beta_interest, p_marketing_consent, p_policy_version
  ) then
    return false;
  end if;
  if p_action = 'update' then
    update public.bloom_website_waitlist
    set device_codes = p_device_codes, is_parent = p_is_parent, primary_interest = p_primary_interest
    where id = p_id;
  end if;
  return true;
end;
$$;

create function public.bloom_website_get_preferences_v2(p_id uuid, p_generation uuid)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'device_codes', device_codes, 'is_parent', is_parent, 'primary_interest', primary_interest,
    'beta_interest', beta_interest, 'marketing_consent', marketing_consent
  )
  from public.bloom_website_waitlist
  where id = p_id and status = 'confirmed' and management_generation = p_generation
    and management_expires_at > statement_timestamp()
$$;

revoke all on function public.bloom_website_start_waitlist_v2(text, text, uuid, boolean, boolean, boolean, text, text[], boolean, text) from public, anon, authenticated;
revoke all on function public.bloom_website_manage_v2(uuid, uuid, text, boolean, boolean, text, text[], boolean, text) from public, anon, authenticated;
revoke all on function public.bloom_website_get_preferences_v2(uuid, uuid) from public, anon, authenticated;
grant execute on function public.bloom_website_start_waitlist_v2(text, text, uuid, boolean, boolean, boolean, text, text[], boolean, text) to service_role;
grant execute on function public.bloom_website_manage_v2(uuid, uuid, text, boolean, boolean, text, text[], boolean, text) to service_role;
grant execute on function public.bloom_website_get_preferences_v2(uuid, uuid) to service_role;
