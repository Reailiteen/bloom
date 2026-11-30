begin;

create function bloom_private.patch_growth_item(
  p_item_id uuid, p_expected_revision bigint, p_changes jsonb
) returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_item public.bloom_growth_items%rowtype;
  v_title text;
  v_notes text;
  v_due_date date;
  v_state text;
  v_progress numeric;
  v_author text;
  v_genre text;
  v_page_count integer;
  v_current_page integer;
  v_reading_status text;
  v_reading_kind text;
  v_revision bigint;
begin
  if v_profile is null then raise exception 'Sign in to update this item' using errcode = '42501'; end if;
  select * into v_item from public.bloom_growth_items i
    where i.id = p_item_id and i.profile_id = v_profile for update;
  if not found or not bloom_private.has_module_access(v_profile, v_item.module_id) then
    raise exception 'Item not found or module access is not assigned' using errcode = '42501';
  end if;
  if p_expected_revision is null or p_expected_revision <> v_item.revision then
    raise exception 'This item changed on another device. Refresh it and try again.' using errcode = '40001';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'
    or p_changes - array['title', 'notes', 'due_date', 'state', 'progress_percent',
      'author', 'genre', 'page_count', 'current_page', 'reading_status', 'reading_kind'] <> '{}'::jsonb then
    raise exception 'Choose valid item fields to update';
  end if;
  if p_changes ? 'title' and (p_changes->>'title' is null or char_length(trim(p_changes->>'title')) not between 1 and 120) then
    raise exception 'Enter a title between 1 and 120 characters';
  end if;
  if p_changes ? 'notes' and (p_changes->>'notes' is null or char_length(p_changes->>'notes') > 2000) then
    raise exception 'Check the item notes';
  end if;
  if p_changes ? 'state' and (p_changes->>'state' is null or p_changes->>'state' not in ('active', 'completed', 'archived')) then
    raise exception 'Choose a valid item state';
  end if;
  if p_changes ? 'progress_percent' and coalesce(p_changes->>'progress_percent', '') !~ '^(100(\.0+)?|[0-9]{1,2}(\.[0-9]+)?)$' then
    raise exception 'Progress must be between 0 and 100';
  end if;
  if p_changes ?| array['author', 'genre', 'page_count', 'current_page', 'reading_status', 'reading_kind']
    and (v_item.module_id <> 'read' or v_item.item_type <> 'reading') then
    raise exception 'Reading details are only available for Reading items';
  end if;
  if p_changes ? 'author' and (p_changes->>'author' is null or char_length(p_changes->>'author') > 160)
    or p_changes ? 'genre' and (p_changes->>'genre' is null or char_length(p_changes->>'genre') > 80) then
    raise exception 'Check the reading details';
  end if;
  if p_changes ? 'reading_status' and (p_changes->>'reading_status' is null
    or p_changes->>'reading_status' not in ('want_to_read', 'currently_reading', 'finished')) then
    raise exception 'Choose a valid reading status';
  end if;
  if p_changes ? 'reading_kind' and (p_changes->>'reading_kind' is null
    or p_changes->>'reading_kind' not in ('book', 'article')) then
    raise exception 'Choose Book or Article';
  end if;
  if p_changes ? 'page_count' and p_changes->>'page_count' is not null
    and p_changes->>'page_count' !~ '^[0-9]{1,6}$' then raise exception 'Choose a valid page count'; end if;
  if p_changes ? 'current_page' and p_changes->>'current_page' is not null
    and p_changes->>'current_page' !~ '^[0-9]{1,6}$' then raise exception 'Choose a valid current page'; end if;
  if p_changes ? 'progress_percent' and p_changes ?| array['page_count', 'current_page', 'reading_status'] then
    raise exception 'Update reading pages or progress in one operation';
  end if;
  if v_item.module_id = 'read' and p_changes ? 'progress_percent' then
    raise exception 'Reading progress is derived from page position';
  end if;
  if v_item.module_id = 'read' and p_changes->>'state' = 'completed' then
    raise exception 'Mark a reading item finished by changing its reading status';
  end if;
  if v_item.module_id <> 'tasks' and p_changes ? 'due_date' then
    raise exception 'Due dates are only available for Tasks';
  end if;

  v_title := case when p_changes ? 'title' then trim(p_changes->>'title') else v_item.title end;
  v_notes := case when p_changes ? 'notes' then p_changes->>'notes' else v_item.notes end;
  v_due_date := case when p_changes ? 'due_date' then (p_changes->>'due_date')::date else v_item.due_date end;
  v_state := case when p_changes ? 'state' then p_changes->>'state' else v_item.state end;
  v_progress := case when p_changes ? 'progress_percent' then (p_changes->>'progress_percent')::numeric else v_item.progress_percent end;
  v_author := case when p_changes ? 'author' then trim(p_changes->>'author') else v_item.author end;
  v_genre := case when p_changes ? 'genre' then trim(p_changes->>'genre') else v_item.genre end;
  v_page_count := case when p_changes ? 'page_count' then (p_changes->>'page_count')::integer else v_item.page_count end;
  v_current_page := case when p_changes ? 'current_page' then (p_changes->>'current_page')::integer else v_item.current_page end;
  v_reading_status := case when p_changes ? 'reading_status' then p_changes->>'reading_status' else v_item.reading_status end;
  v_reading_kind := case when v_item.module_id = 'read'
    then case when p_changes ? 'reading_kind' then p_changes->>'reading_kind' else coalesce(v_item.reading_kind, 'book') end
    else v_item.reading_kind end;
  if v_page_count is not null and v_page_count not between 1 and 100000 then raise exception 'Choose a valid page count'; end if;
  if v_current_page is not null and v_current_page not between 0 and 100000 then raise exception 'Choose a valid current page'; end if;
  if (v_page_count is null and v_current_page is not null)
    or (v_page_count is not null and (v_current_page is null or v_current_page > v_page_count)) then
    raise exception 'Current page must be within the total page count';
  end if;
  if v_item.module_id = 'read' and p_changes ?| array['author', 'genre', 'page_count', 'current_page', 'reading_status', 'reading_kind'] then
    v_progress := case when v_reading_status = 'finished' then 100
      when v_page_count is not null then round((v_current_page::numeric / v_page_count) * 100, 2)
      else v_item.progress_percent end;
    v_state := case when v_reading_status = 'finished' then 'completed' else 'active' end;
  end if;

  update public.bloom_growth_items set
    title = v_title,
    notes = v_notes,
    due_date = v_due_date,
    completed_at = case when v_state = 'completed' then coalesce(v_item.completed_at, clock_timestamp()) else null end,
    state = v_state,
    progress_percent = v_progress,
    author = v_author,
    genre = v_genre,
    page_count = v_page_count,
    current_page = v_current_page,
    reading_status = v_reading_status,
    reading_kind = v_reading_kind,
    updated_at = clock_timestamp()
  where id = p_item_id
  returning revision into v_revision;
  return v_revision;
end;
$$;
revoke all on function bloom_private.patch_growth_item(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function bloom_private.patch_growth_item(uuid, bigint, jsonb) to authenticated;

create function public.bloom_patch_growth_item(p_item_id uuid, p_expected_revision bigint, p_changes jsonb)
returns bigint language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.patch_growth_item(p_item_id, p_expected_revision, p_changes);
$$;
revoke all on function public.bloom_patch_growth_item(uuid, bigint, jsonb) from public, anon;
grant execute on function public.bloom_patch_growth_item(uuid, bigint, jsonb) to authenticated;

-- Older clients send the full stale item snapshot and cannot provide a revision.
-- Disable that unsafe write path rather than allow cross-device overwrites.
revoke all on function public.bloom_update_growth_item(uuid, text, text, date, text, numeric)
  from public, anon, authenticated;
revoke all on function public.bloom_update_reading_details_v2(uuid, text, text, integer, integer, text, text)
  from public, anon, authenticated;
revoke all on function public.bloom_update_reading_details(uuid, text, text, integer, integer, text)
  from public, anon, authenticated;

commit;
