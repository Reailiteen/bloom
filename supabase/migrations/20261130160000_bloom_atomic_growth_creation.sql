begin;

create table if not exists bloom_private.growth_create_operations (
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  request_id uuid not null,
  operation_kind text not null check (operation_kind in ('task', 'reading')),
  operation_payload jsonb not null,
  item_id uuid not null references public.bloom_growth_items(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (profile_id, request_id)
);
revoke all on bloom_private.growth_create_operations from public, anon, authenticated;

create function bloom_private.create_growth_task_v2(
  p_title text, p_notes text, p_due_date date, p_priority text, p_request_id uuid
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_payload jsonb;
  v_operation bloom_private.growth_create_operations%rowtype;
  v_item_id uuid;
begin
  if v_profile is null then raise exception 'Sign in to add this task' using errcode = '42501'; end if;
  if p_request_id is null or p_priority not in ('low', 'medium', 'high', 'urgent') then raise exception 'Check the task details'; end if;
  v_payload := jsonb_build_object('title', trim(p_title), 'notes', p_notes, 'due_date', p_due_date, 'priority', p_priority);
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-create:' || v_profile::text || ':' || p_request_id::text, 0));
  select * into v_operation from bloom_private.growth_create_operations o
    where o.profile_id = v_profile and o.request_id = p_request_id for update;
  if found then
    if (v_operation.operation_kind, v_operation.operation_payload) is distinct from ('task', v_payload) then
      raise exception 'Request was already used for a different item';
    end if;
    return v_operation.item_id;
  end if;
  v_item_id := bloom_private.create_growth_item('tasks', 'task', p_title, p_notes, p_due_date, null, p_request_id);
  perform bloom_private.update_task_metadata(v_item_id, p_priority, null);
  insert into bloom_private.growth_create_operations(profile_id, request_id, operation_kind, operation_payload, item_id)
    values (v_profile, p_request_id, 'task', v_payload, v_item_id);
  return v_item_id;
end;
$$;
revoke all on function bloom_private.create_growth_task_v2(text, text, date, text, uuid) from public, anon, authenticated;
grant execute on function bloom_private.create_growth_task_v2(text, text, date, text, uuid) to authenticated;

create function public.bloom_create_growth_task_v2(
  p_title text, p_notes text, p_due_date date, p_priority text, p_request_id uuid
) returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.create_growth_task_v2(p_title, p_notes, p_due_date, p_priority, p_request_id);
$$;
revoke all on function public.bloom_create_growth_task_v2(text, text, date, text, uuid) from public, anon;
grant execute on function public.bloom_create_growth_task_v2(text, text, date, text, uuid) to authenticated;

create function bloom_private.create_reading_item_v2(
  p_title text, p_notes text, p_author text, p_genre text,
  p_page_count integer, p_current_page integer, p_reading_status text, p_reading_kind text, p_request_id uuid
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_payload jsonb;
  v_operation bloom_private.growth_create_operations%rowtype;
  v_item_id uuid;
  v_revision bigint;
begin
  if v_profile is null then raise exception 'Sign in to add this reading item' using errcode = '42501'; end if;
  if p_request_id is null or p_reading_kind not in ('book', 'article') then raise exception 'Check the reading details'; end if;
  v_payload := jsonb_build_object('title', trim(p_title), 'notes', p_notes, 'author', trim(p_author), 'genre', trim(p_genre),
    'page_count', p_page_count, 'current_page', p_current_page, 'reading_status', p_reading_status, 'reading_kind', p_reading_kind);
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-create:' || v_profile::text || ':' || p_request_id::text, 0));
  select * into v_operation from bloom_private.growth_create_operations o
    where o.profile_id = v_profile and o.request_id = p_request_id for update;
  if found then
    if (v_operation.operation_kind, v_operation.operation_payload) is distinct from ('reading', v_payload) then
      raise exception 'Request was already used for a different item';
    end if;
    return v_operation.item_id;
  end if;
  v_item_id := bloom_private.create_growth_item('read', 'reading', p_title, p_notes, null, null, p_request_id);
  select revision into v_revision from public.bloom_growth_items where id = v_item_id and profile_id = v_profile;
  perform bloom_private.patch_growth_item(v_item_id, v_revision, jsonb_build_object(
    'author', p_author, 'genre', p_genre, 'page_count', p_page_count, 'current_page', p_current_page,
    'reading_status', p_reading_status, 'reading_kind', p_reading_kind
  ));
  insert into bloom_private.growth_create_operations(profile_id, request_id, operation_kind, operation_payload, item_id)
    values (v_profile, p_request_id, 'reading', v_payload, v_item_id);
  return v_item_id;
end;
$$;
revoke all on function bloom_private.create_reading_item_v2(text, text, text, text, integer, integer, text, text, uuid) from public, anon, authenticated;
grant execute on function bloom_private.create_reading_item_v2(text, text, text, text, integer, integer, text, text, uuid) to authenticated;

create function public.bloom_create_reading_item_v2(
  p_title text, p_notes text, p_author text, p_genre text,
  p_page_count integer, p_current_page integer, p_reading_status text, p_reading_kind text, p_request_id uuid
) returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.create_reading_item_v2(p_title, p_notes, p_author, p_genre,
    p_page_count, p_current_page, p_reading_status, p_reading_kind, p_request_id);
$$;
revoke all on function public.bloom_create_reading_item_v2(text, text, text, text, integer, integer, text, text, uuid) from public, anon;
grant execute on function public.bloom_create_reading_item_v2(text, text, text, text, integer, integer, text, text, uuid) to authenticated;

commit;
