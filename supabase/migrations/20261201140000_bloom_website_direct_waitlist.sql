alter table public.bloom_website_waitlist
  add column full_name text,
  drop constraint bloom_website_waitlist_status_check,
  add constraint bloom_website_waitlist_status_check
    check (status in ('pending_confirmation', 'confirmed', 'registered', 'unsubscribed')),
  add constraint bloom_website_waitlist_direct_name_check check (
    (full_name is null and status <> 'registered') or
    (full_name is not null and status in ('registered', 'unsubscribed')
      and char_length(full_name) between 1 and 100
      and full_name = btrim(full_name) and full_name !~ '[[:cntrl:]]')
  );

create function public.bloom_website_register_waitlist(
  p_email text, p_full_name text, p_policy_version text, p_device_codes text[],
  p_is_parent boolean, p_primary_interest text, p_beta_interest boolean, p_marketing_consent boolean
) returns void
language sql security invoker set search_path = '' as $$
  insert into public.bloom_website_waitlist (
    email_normalized, full_name, status, adult_or_guardian, consent_policy_version,
    device_codes, is_parent, primary_interest, beta_interest, beta_interest_recorded_at,
    marketing_consent, marketing_consented_at
  ) values (
    p_email, p_full_name, 'registered', true, p_policy_version,
    p_device_codes, p_is_parent, p_primary_interest, p_beta_interest,
    case when p_beta_interest then statement_timestamp() end,
    p_marketing_consent, case when p_marketing_consent then statement_timestamp() end
  )
  on conflict (email_normalized) do update set
    full_name = excluded.full_name,
    status = excluded.status,
    consent_policy_version = excluded.consent_policy_version,
    consented_at = excluded.consented_at,
    device_codes = excluded.device_codes,
    is_parent = excluded.is_parent,
    primary_interest = excluded.primary_interest,
    beta_interest = excluded.beta_interest,
    beta_interest_recorded_at = excluded.beta_interest_recorded_at,
    marketing_consent = excluded.marketing_consent,
    marketing_consented_at = excluded.marketing_consented_at,
    confirmation_generation = null,
    confirmation_expires_at = null,
    confirmation_sent_at = null,
    updated_at = statement_timestamp()
  where bloom_website_waitlist.status = 'pending_confirmation';
$$;

revoke all on function public.bloom_website_register_waitlist(text, text, text, text[], boolean, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.bloom_website_register_waitlist(text, text, text, text[], boolean, text, boolean, boolean)
  to service_role;
