begin;

alter table bloom_private.billing_config
  add column if not exists active_web_provider text not null default 'dodo'
    check (active_web_provider in ('dodo', 'tap')),
  add column if not exists active_mobile_provider text not null default 'revenuecat'
    check (active_mobile_provider in ('revenuecat'));

create table if not exists bloom_private.billing_web_customers (
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  provider text not null,
  provider_customer_id text not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (profile_id, provider)
);

drop policy if exists bloom_subscriptions_read on public.bloom_subscriptions;
create policy bloom_subscriptions_read on public.bloom_subscriptions for select to authenticated
  using (payer_user_id = (select bloom_private.current_profile_id())
    or (bloom_private.is_household_member(household_id) and exists (
      select 1 from public.bloom_subscription_products p where p.id = product_id
        and p.provider not in ('app_store', 'play_store', 'tap', 'dodo')
    )));

create or replace function bloom_private.billing_account(p_action text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_product public.bloom_subscription_products;
  v_subscription public.bloom_subscriptions;
  v_coverage record;
  v_household uuid;
  v_seat uuid;
  v_limit integer;
begin
  if v_profile is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_action = 'catalog' then
    return jsonb_build_object(
      'enabled', (select c.checkout_enabled from bloom_private.billing_config c) and not bloom_private.is_child_profile(v_profile),
      'active_web_provider', (select c.active_web_provider from bloom_private.billing_config c),
      'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'tier', p.plan_id, 'scope', p.scope, 'period', p.billing_period, 'provider', p.provider,
        'store_product', p.provider_product_id, 'weekly_credits', p.weekly_credits, 'seat_limit', p.seat_limit,
        'currency', p.currency, 'price_minor', p.price_minor
      ) order by p.plan_id, p.scope, case p.billing_period when 'week' then 1 when 'month' then 2 else 3 end)
      from public.bloom_subscription_products p
      where p.active and p.weekly_credits is not null and p.provider in ('app_store', 'play_store', 'dodo', 'tap')), '[]'::jsonb),
      'households', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name,
        'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'role', m.role) order by m.joined_at, m.user_id)
          from public.bloom_household_members m where m.household_id = h.id)))
        from public.bloom_households h where h.owner_user_id = v_profile), '[]'::jsonb)
    );
  end if;
  if bloom_private.is_child_profile(v_profile) then
    raise exception 'Billing is managed by the payer' using errcode = '42501';
  end if;
  if p_action = 'prepare_mobile' then
    if not (select c.checkout_enabled from bloom_private.billing_config c) then raise exception 'Checkout is unavailable'; end if;
    perform pg_advisory_xact_lock(hashtextextended('bloom-billing:' || v_profile::text, 0));
    select * into v_product from public.bloom_subscription_products p where p.id = (p_input->>'product_id')::uuid
      and p.active and p.weekly_credits is not null and p.provider in ('app_store', 'play_store');
    if not found then raise exception 'Plan is unavailable'; end if;
    select * into v_coverage from bloom_private.billing_coverage(v_profile, clock_timestamp());
    if v_coverage.subscription_id is not null and (
      v_coverage.payer <> v_profile or v_coverage.provider <> v_product.provider
    ) then raise exception 'Manage your existing subscription first'; end if;
    if v_product.scope = 'household' then
      v_household := bloom_private.billing_select_household(v_profile, (p_input->>'household_id')::uuid);
      if v_coverage.scope = 'household' and exists (
        select 1 from public.bloom_subscriptions s where s.id = v_coverage.subscription_id and s.household_id <> v_household
      ) then raise exception 'Manage your current household before changing its plan'; end if;
      insert into bloom_private.billing_household_choices values (v_profile, v_household)
      on conflict (payer_profile_id) do update set household_id = excluded.household_id;
    end if;
    if exists (select 1 from bloom_private.tap_attempts a where a.payer = v_profile and a.state in ('ready','pending','review')) then
      raise exception 'An existing checkout must finish first';
    end if;
    insert into bloom_private.billing_checkout_holds values (v_profile,v_product.provider,clock_timestamp()+interval '30 minutes')
    on conflict (profile_id) do update set provider=excluded.provider,expires_at=excluded.expires_at
      where bloom_private.billing_checkout_holds.expires_at<=clock_timestamp()
        or bloom_private.billing_checkout_holds.provider=excluded.provider;
    if not found then raise exception 'An existing checkout must finish first'; end if;
    if nullif(trim(p_input->>'offer_code'),'') is not null then
      if v_product.provider <> 'play_store' or v_coverage.subscription_id is not null then
        raise exception 'Offer is unavailable';
      end if;
      perform bloom_private.reserve_play_offer(v_profile,v_product.id,p_input->>'offer_code',p_input->>'offer_option_id');
    elsif v_product.provider = 'play_store' and exists (
      select 1 from bloom_private.billing_offer_uses u where u.profile_id=v_profile and u.play_hold_until>clock_timestamp()
    ) then
      raise exception 'An existing Play offer checkout must finish first';
    end if;
    return jsonb_build_object('allowed', true);
  elsif p_action = 'link_household' then
    v_household := bloom_private.billing_select_household(v_profile,(p_input->>'household_id')::uuid);
    update public.bloom_subscriptions s set household_id=v_household where s.id=(p_input->>'subscription_id')::uuid
      and s.payer_user_id=v_profile and s.household_id is null and s.billing_provider in ('app_store','play_store','dodo')
      and s.status in ('active','grace_period')
      and exists(select 1 from public.bloom_subscription_products p where p.id=s.product_id and p.scope='household');
    if not found then raise exception 'Household subscription unavailable' using errcode='42501'; end if;
    insert into bloom_private.billing_household_choices values(v_profile,v_household)
      on conflict (payer_profile_id) do update set household_id=excluded.household_id;
    delete from bloom_private.billing_alerts where profile_id=v_profile and kind='household_selection_required';
    return jsonb_build_object('ok',true);
  elsif p_action in ('seats', 'update_seat') then
    select * into v_subscription from public.bloom_subscriptions s where s.id = (p_input->>'subscription_id')::uuid
      and s.payer_user_id = v_profile and s.household_id is not null and s.billing_provider is not null for update;
    if not found then raise exception 'Household subscription unavailable' using errcode = '42501'; end if;
    v_household := bloom_private.billing_select_household(v_profile, v_subscription.household_id);
    select p.seat_limit into v_limit from public.bloom_subscription_products p where p.id = v_subscription.product_id;
    if p_action = 'update_seat' then
      if v_subscription.status not in ('active', 'grace_period')
        or greatest(v_subscription.current_period_end, v_subscription.grace_until) <= clock_timestamp() then
        raise exception 'Household subscription has expired';
      end if;
      v_seat := (p_input->>'profile_id')::uuid;
      if v_seat is null or v_seat = v_profile or not exists (
        select 1 from public.bloom_household_members m where m.household_id = v_household and m.user_id = v_seat
      ) then raise exception 'Choose a current household member'; end if;
      if (p_input->>'enabled')::boolean then
        if not exists (select 1 from bloom_private.billing_seats b where b.subscription_id = v_subscription.id and b.profile_id = v_seat)
          and v_limit <= 1 + (select count(*) from bloom_private.billing_seats b join public.bloom_household_members m
            on m.user_id = b.profile_id and m.household_id = v_household where b.subscription_id = v_subscription.id)
        then raise exception 'All seats are assigned'; end if;
        insert into bloom_private.billing_seats (subscription_id, profile_id) values (v_subscription.id, v_seat)
          on conflict do nothing;
      else
        delete from bloom_private.billing_seats where subscription_id = v_subscription.id and profile_id = v_seat;
      end if;
    end if;
    return jsonb_build_object('seat_limit', v_limit, 'household_id', v_household, 'members',
      coalesce((select jsonb_agg(jsonb_build_object('profile_id', m.user_id, 'role', m.role,
        'name', child.display_name, 'enabled', m.user_id = v_profile or b.profile_id is not null) order by m.joined_at, m.user_id)
      from public.bloom_household_members m left join bloom_private.billing_seats b
        on b.subscription_id = v_subscription.id and b.profile_id = m.user_id
      left join public.bloom_child_profiles child on child.profile_id=m.user_id and child.household_id=v_household
      where m.household_id = v_household), '[]'::jsonb));
  end if;
  raise exception 'Unknown billing action';
end
$$;

create or replace function public.bloom_prepare_web_checkout(
  p_profile uuid,
  p_provider text,
  p_product_id uuid,
  p_household_id uuid default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_now timestamptz := clock_timestamp();
  v_product public.bloom_subscription_products;
  v_coverage record;
  v_household uuid;
  v_customer_ref text;
begin
  if p_profile is null or p_provider is null or p_provider not in ('dodo', 'tap') then
    raise exception 'Billing provider is unavailable';
  end if;
  if bloom_private.is_child_profile(p_profile) then
    raise exception 'Billing is managed by the payer' using errcode = '42501';
  end if;
  if not (select c.checkout_enabled from bloom_private.billing_config c) then
    raise exception 'Checkout is unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-billing:' || p_profile::text, 0));

  select * into v_product from public.bloom_subscription_products p
  where p.id = p_product_id and p.active and p.weekly_credits is not null and p.provider = p_provider;
  if not found then
    raise exception 'Plan is unavailable';
  end if;

  select * into v_coverage from bloom_private.billing_coverage(p_profile, v_now);
  if v_coverage.subscription_id is not null then
    raise exception 'Manage your existing subscription first';
  end if;

  if v_product.scope = 'household' then
    v_household := bloom_private.billing_select_household(p_profile, p_household_id);
    insert into bloom_private.billing_household_choices values (p_profile, v_household)
    on conflict (payer_profile_id) do update set household_id = excluded.household_id;
  end if;

  insert into bloom_private.billing_checkout_holds values (p_profile, p_provider, v_now + interval '30 minutes')
  on conflict (profile_id) do update set provider = excluded.provider, expires_at = excluded.expires_at
    where bloom_private.billing_checkout_holds.expires_at <= v_now
      or bloom_private.billing_checkout_holds.provider = excluded.provider;
  if not found then
    raise exception 'An existing checkout must finish first';
  end if;

  select c.provider_customer_id into v_customer_ref
  from bloom_private.billing_web_customers c
  where c.profile_id = p_profile and c.provider = p_provider;

  return jsonb_build_object(
    'product_id', v_product.id,
    'provider', v_product.provider,
    'provider_product_id', v_product.provider_product_id,
    'tier', v_product.plan_id,
    'scope', v_product.scope,
    'period', v_product.billing_period,
    'currency', v_product.currency,
    'price_minor', v_product.price_minor,
    'household_id', v_household,
    'customer_ref', v_customer_ref
  );
end
$$;

create or replace function public.bloom_apply_web_subscription(
  p_profile uuid,
  p_provider text,
  p_subscription_ref text,
  p_customer_ref text,
  p_provider_product_id text,
  p_status text,
  p_start_at timestamptz,
  p_period_start timestamptz,
  p_end_at timestamptz,
  p_grace_until timestamptz default null,
  p_cancel_at_end boolean default false,
  p_household_id uuid default null,
  p_event_id text default null,
  p_event_type text default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_now timestamptz := clock_timestamp();
  v_product public.bloom_subscription_products;
  v_household uuid;
  v_subscription uuid;
begin
  if p_profile is null or p_provider is null or p_provider not in ('dodo', 'tap') then
    raise exception 'Invalid subscription provider';
  end if;
  if not exists (select 1 from public.bloom_profiles p where p.id = p_profile) then
    return jsonb_build_object('ignored', true);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-billing:' || p_profile::text, 0));

  if p_event_id is not null then
    insert into public.bloom_billing_events(provider, provider_event_id, event_type)
    values (p_provider, p_event_id, coalesce(p_event_type, 'subscription_sync'))
    on conflict do nothing;
    if not found and exists (
      select 1 from public.bloom_billing_events e
      where e.provider = p_provider and e.provider_event_id = p_event_id and e.processed_at is not null
    ) then
      return jsonb_build_object('duplicate', true);
    end if;
  end if;

  if nullif(trim(coalesce(p_customer_ref, '')), '') is not null then
    insert into bloom_private.billing_web_customers(profile_id, provider, provider_customer_id, updated_at)
    values (p_profile, p_provider, trim(p_customer_ref), v_now)
    on conflict (profile_id, provider) do update
      set provider_customer_id = excluded.provider_customer_id, updated_at = v_now;
  end if;

  select * into v_product from public.bloom_subscription_products p
  where p.provider = p_provider and p.provider_product_id = p_provider_product_id and p.weekly_credits is not null;
  if not found then
    insert into bloom_private.billing_alerts(profile_id, kind) values (p_profile, 'unmapped_web_product') on conflict do nothing;
    raise exception 'Mapped subscription product not found';
  end if;

  if v_product.scope = 'household' then
    if p_household_id is not null then
      select h.id into v_household from public.bloom_households h
      where h.id = p_household_id and h.owner_user_id = p_profile;
    end if;
    if v_household is null then
      select h.id into v_household from bloom_private.billing_household_choices c
      join public.bloom_households h on h.id = c.household_id and h.owner_user_id = p_profile
      where c.payer_profile_id = p_profile;
    end if;
    if v_household is null then
      insert into bloom_private.billing_alerts(profile_id, kind) values (p_profile, 'household_selection_required') on conflict do nothing;
    end if;
  end if;

  insert into public.bloom_subscriptions(
    payer_user_id, household_id, product_id, provider_subscription_id,
    billing_provider, status, activated_at, current_period_start, current_period_end,
    grace_until, cancel_at_period_end
  )
  values (
    p_profile, v_household, v_product.id, p_subscription_ref,
    p_provider, p_status, coalesce(p_start_at, v_now), coalesce(p_period_start, p_start_at, v_now),
    coalesce(p_end_at, v_now), p_grace_until, coalesce(p_cancel_at_end, false)
  )
  on conflict (billing_provider, provider_subscription_id) do update
    set household_id = coalesce(public.bloom_subscriptions.household_id, excluded.household_id),
      product_id = excluded.product_id,
      status = excluded.status,
      current_period_start = excluded.current_period_start,
      current_period_end = excluded.current_period_end,
      grace_until = excluded.grace_until,
      cancel_at_period_end = excluded.cancel_at_period_end
    where public.bloom_subscriptions.payer_user_id = p_profile
  returning id into v_subscription;

  if v_subscription is null then
    raise exception 'Conflicting web subscription ownership';
  end if;

  if p_status in ('active', 'grace_period') then
    delete from bloom_private.billing_checkout_holds h
    where h.profile_id = p_profile and h.provider = p_provider;
  end if;

  if exists (select 1 from bloom_private.billing_coverage(p_profile, v_now) c where c.overlapping) then
    insert into bloom_private.billing_alerts(profile_id, kind) values (p_profile, 'overlapping_subscriptions') on conflict do nothing;
  end if;

  if p_event_id is not null then
    update public.bloom_billing_events
    set processed_at = v_now, subscription_id = v_subscription
    where provider = p_provider and provider_event_id = p_event_id;
  end if;

  return jsonb_build_object('subscription_id', v_subscription, 'status', p_status);
end
$$;

create or replace function public.bloom_web_customer_context(p_profile uuid, p_provider text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_customer_ref text;
  v_sub public.bloom_subscriptions;
begin
  if p_profile is null or p_provider is null or p_provider not in ('dodo', 'tap') then
    raise exception 'Billing provider is unavailable';
  end if;
  select c.provider_customer_id into v_customer_ref
  from bloom_private.billing_web_customers c
  where c.profile_id = p_profile and c.provider = p_provider;

  select * into v_sub
  from public.bloom_subscriptions s
  where s.payer_user_id = p_profile and s.billing_provider = p_provider
    and s.status in ('active', 'grace_period')
  order by s.current_period_end desc nulls last, s.activated_at desc nulls last
  limit 1;

  return jsonb_build_object(
    'customer_ref', v_customer_ref,
    'subscription_id', v_sub.id,
    'provider_subscription_id', v_sub.provider_subscription_id,
    'status', v_sub.status,
    'cancel_at_period_end', v_sub.cancel_at_period_end,
    'current_period_end', v_sub.current_period_end
  );
end
$$;

create or replace function public.bloom_queue_billing_webhook(
  p_provider text, p_event_id text, p_event_type text, p_reference text)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_provider is null or p_provider not in ('revenuecat', 'dodo', 'tap')
    or p_event_id is null or length(p_event_id) not between 1 and 220
    or p_event_type is null or p_event_type !~ '^[A-Za-z0-9_.-]{1,64}$'
    or p_reference is null then
    raise exception 'Invalid provider callback';
  end if;
  if p_provider = 'revenuecat' then
    if p_reference !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid customer reference';
    end if;
    if not exists (select 1 from public.bloom_profiles p where p.id = p_reference::uuid) then return; end if;
  elsif p_provider = 'dodo' then
    if p_reference !~* '^(sub|pay|cks)_[a-z0-9_-]{1,120}$' then
      raise exception 'Invalid payment reference';
    end if;
  elsif p_reference !~* '^(chg|re|auth)_[a-z0-9]{1,120}$' then
    raise exception 'Invalid payment reference';
  end if;
  insert into public.bloom_billing_events(provider,provider_event_id,event_type,webhook_reference,webhook_retry_at)
  values(p_provider,p_event_id,p_event_type,p_reference,clock_timestamp())
  on conflict (provider,provider_event_id) do nothing;
end
$$;

revoke all on bloom_private.billing_web_customers from public, anon, authenticated;
revoke all on function
  public.bloom_prepare_web_checkout(uuid, text, uuid, uuid),
  public.bloom_apply_web_subscription(uuid, text, text, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, uuid, text, text),
  public.bloom_web_customer_context(uuid, text),
  public.bloom_queue_billing_webhook(text, text, text, text)
from public, anon, authenticated;
grant execute on function
  public.bloom_prepare_web_checkout(uuid, text, uuid, uuid),
  public.bloom_apply_web_subscription(uuid, text, text, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, uuid, text, text),
  public.bloom_web_customer_context(uuid, text),
  public.bloom_queue_billing_webhook(text, text, text, text)
to service_role;

commit;
