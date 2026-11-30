begin;

alter table public.bloom_devices alter column status_checked_at drop not null;

create or replace function bloom_private.register_device(
  p_device_id uuid, p_display_name text, p_platform text, p_focus_supported boolean,
  p_permission_state text, p_blocking_state text, p_selected_target_count integer
) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_session uuid := bloom_private.current_session_id();
  v_registered boolean;
  v_status_known boolean := p_focus_supported is not null
    or p_permission_state <> 'unknown' or p_blocking_state <> 'unknown' or p_selected_target_count is not null;
begin
  if v_profile is null or p_device_id is null then raise exception 'Sign in to manage devices'; end if;
  if p_display_name is null or char_length(trim(p_display_name)) not between 1 and 80 then
    raise exception 'Enter a device name between 1 and 80 characters';
  end if;
  if p_platform not in ('ios', 'android', 'macos', 'windows', 'web') then raise exception 'Unsupported device platform'; end if;
  if p_permission_state not in ('allowed', 'needs_setup', 'unavailable', 'unknown') then raise exception 'Invalid permission state'; end if;
  if p_blocking_state not in ('on', 'off', 'needs_attention', 'unavailable', 'unknown') then raise exception 'Invalid blocking state'; end if;
  if p_selected_target_count is not null and p_selected_target_count not between 0 and 10000 then raise exception 'Invalid selected target count'; end if;

  insert into public.bloom_devices as d (
    device_id, profile_id, display_name, platform, focus_supported, permission_state,
    blocking_state, selected_target_count, status_checked_at, auth_session_id
  ) values (
    p_device_id, v_profile, trim(p_display_name), p_platform, p_focus_supported, p_permission_state,
    p_blocking_state, p_selected_target_count, case when v_status_known then clock_timestamp() else null end, v_session
  )
  on conflict (profile_id, device_id) do update set
    display_name = excluded.display_name,
    platform = excluded.platform,
    focus_supported = case when v_status_known then excluded.focus_supported else d.focus_supported end,
    permission_state = case when v_status_known then excluded.permission_state else d.permission_state end,
    blocking_state = case when v_status_known then excluded.blocking_state else d.blocking_state end,
    selected_target_count = case when v_status_known then excluded.selected_target_count else d.selected_target_count end,
    auth_session_id = coalesce(excluded.auth_session_id, d.auth_session_id),
    last_seen_at = clock_timestamp(),
    status_checked_at = case when v_status_known then clock_timestamp() else d.status_checked_at end,
    updated_at = clock_timestamp()
  where d.removed_at is null
  returning true into v_registered;
  return coalesce(v_registered, false);
end;
$$;

commit;
