begin;

alter table public.bloom_blocking_rules
  add column device_id uuid,
  add foreign key (user_id, device_id) references public.bloom_devices(profile_id, device_id) on delete cascade;

-- Preserve legacy rules when their intended device is unambiguous.
with single_device as (
  select profile_id, platform, min(device_id::text)::uuid as device_id
  from public.bloom_devices where removed_at is null
  group by profile_id, platform having count(*) = 1
)
update public.bloom_blocking_rules r set device_id = d.device_id
from single_device d
where r.target_type = 'app' and r.platform in ('android', 'macos')
  and r.user_id = d.profile_id and r.platform = d.platform;

alter table public.bloom_blocking_rules
  drop constraint bloom_blocking_rules_user_id_platform_target_type_target_id_key;

create unique index bloom_blocking_rules_shared_target_unique
  on public.bloom_blocking_rules (user_id, platform, target_type, target_identifier) where device_id is null;
create unique index bloom_blocking_rules_device_target_unique
  on public.bloom_blocking_rules (user_id, platform, target_type, target_identifier, device_id) where device_id is not null;

create function bloom_private.validate_blocking_rule_device()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.target_type = 'website' and new.device_id is null then return new; end if;
  if new.target_type <> 'app' or new.platform not in ('android', 'macos') or not exists (
    select 1 from public.bloom_devices d where d.profile_id = new.user_id
      and d.device_id = new.device_id and d.platform = new.platform and d.removed_at is null
  ) then
    raise exception using errcode = '23514', message = 'Choose an active device for this app rule.';
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.validate_blocking_rule_device() from public, anon, authenticated;

create trigger bloom_blocking_rule_device
before insert or update of platform, target_type, device_id on public.bloom_blocking_rules
for each row execute function bloom_private.validate_blocking_rule_device();

grant update (device_id) on public.bloom_blocking_rules to authenticated;

-- Guardians need only device names, platforms and IDs to assign a rule.
create function bloom_private.blocking_rule_devices(p_child_id uuid)
returns table (device_id uuid, display_name text, platform text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select d.device_id, d.display_name, d.platform
  from public.bloom_devices d
  where d.profile_id = p_child_id and bloom_private.is_parent_of(p_child_id)
    and d.removed_at is null and d.platform in ('android', 'macos')
  order by d.display_name, d.device_id;
$$;
revoke all on function bloom_private.blocking_rule_devices(uuid) from public, anon;
grant execute on function bloom_private.blocking_rule_devices(uuid) to authenticated;

create function public.bloom_blocking_rule_devices(p_child_id uuid)
returns table (device_id uuid, display_name text, platform text)
language sql stable set search_path = pg_catalog, pg_temp as $$
  select * from bloom_private.blocking_rule_devices(p_child_id);
$$;
revoke all on function public.bloom_blocking_rule_devices(uuid) from public, anon;
grant execute on function public.bloom_blocking_rule_devices(uuid) to authenticated;

commit;
