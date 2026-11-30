begin;

create function bloom_private.patch_task_metadata(
  p_item_id uuid, p_expected_revision bigint, p_priority text, p_postponed_until date
) returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_item public.bloom_growth_items%rowtype;
  v_revision bigint;
begin
  if v_profile is null then raise exception 'Sign in to update this task' using errcode = '42501'; end if;
  select * into v_item from public.bloom_growth_items i
    where i.id = p_item_id and i.profile_id = v_profile for update;
  if not found or v_item.module_id <> 'tasks' or v_item.item_type not in ('task', 'checklist')
    or not bloom_private.has_module_access(v_profile, 'tasks') then
    raise exception 'Task not found or module access is not assigned' using errcode = '42501';
  end if;
  if p_expected_revision is null or p_expected_revision <> v_item.revision then
    raise exception 'This task changed on another device. Refresh it and try again.' using errcode = '40001';
  end if;
  if p_priority not in ('low', 'medium', 'high', 'urgent') then raise exception 'Choose a valid priority'; end if;
  if v_item.state <> 'active' and p_postponed_until is not null then raise exception 'Only an open task can be postponed'; end if;
  if p_postponed_until is not null and p_postponed_until <= current_date then raise exception 'Choose a future date to postpone this task'; end if;
  update public.bloom_growth_items set priority = p_priority, postponed_until = p_postponed_until,
    updated_at = clock_timestamp()
  where id = p_item_id returning revision into v_revision;
  return v_revision;
end;
$$;
revoke all on function bloom_private.patch_task_metadata(uuid, bigint, text, date) from public, anon, authenticated;
grant execute on function bloom_private.patch_task_metadata(uuid, bigint, text, date) to authenticated;

create function public.bloom_patch_task_metadata(
  p_item_id uuid, p_expected_revision bigint, p_priority text, p_postponed_until date
) returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.patch_task_metadata(p_item_id, p_expected_revision, p_priority, p_postponed_until);
$$;
revoke all on function public.bloom_patch_task_metadata(uuid, bigint, text, date) from public, anon;
grant execute on function public.bloom_patch_task_metadata(uuid, bigint, text, date) to authenticated;

-- Retire the stale-snapshot writer. New clients must include the item revision.
revoke all on function public.bloom_update_task_metadata(uuid, text, date) from public, anon, authenticated;

commit;
