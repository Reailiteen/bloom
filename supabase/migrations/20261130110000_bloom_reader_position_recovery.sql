begin;

drop function if exists public.bloom_upsert_reader_position(uuid, text, text);
drop function if exists bloom_private.upsert_reader_position(uuid, text, text);

create function bloom_private.upsert_reader_position_v2(
  p_document_id uuid, p_title text, p_body text, p_position_at timestamptz
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_doc public.bloom_growth_documents%rowtype;
  v_id uuid;
begin
  if v_profile is null or not bloom_private.has_module_access(v_profile, 'read') then
    raise exception 'Read access is required' using errcode = '42501';
  end if;
  if p_document_id is null or p_title is null or char_length(trim(p_title)) not between 1 and 160
    or p_body is null or char_length(p_body) > 16000 or p_position_at is null
    or p_position_at > clock_timestamp() + interval '5 minutes' then
    raise exception 'Invalid reading position';
  end if;
  select * into v_doc from public.bloom_growth_documents d
    where d.id = p_document_id and d.profile_id = v_profile and d.module_id = 'read' and d.status = 'ready';
  if not found then raise exception 'Reading document not found' using errcode = '42501'; end if;

  insert into public.bloom_growth_records(profile_id, module_id, item_id, kind, title, body, metadata, request_id)
  values (v_profile, 'read', v_doc.item_id, 'reader_position', trim(p_title), p_body,
    jsonb_build_object('document_id', p_document_id::text, 'position_at', p_position_at), gen_random_uuid())
  on conflict (profile_id, (metadata->>'document_id'))
    where module_id = 'read' and kind = 'reader_position' and metadata ? 'document_id'
  do update set title = excluded.title, body = excluded.body, metadata = excluded.metadata,
    updated_at = clock_timestamp()
  where coalesce(
    nullif(public.bloom_growth_records.metadata->>'position_at', '')::timestamptz,
    '-infinity'::timestamptz
  ) <= p_position_at
  returning id into v_id;
  if v_id is null then
    select r.id into v_id from public.bloom_growth_records r
      where r.profile_id = v_profile and r.module_id = 'read' and r.kind = 'reader_position'
        and r.metadata->>'document_id' = p_document_id::text;
  end if;
  return v_id;
end;
$$;

create function public.bloom_upsert_reader_position_v2(
  p_document_id uuid, p_title text, p_body text, p_position_at timestamptz
) returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
  select bloom_private.upsert_reader_position_v2(p_document_id, p_title, p_body, p_position_at);
$$;

revoke all on function bloom_private.upsert_reader_position_v2(uuid, text, text, timestamptz),
  public.bloom_upsert_reader_position_v2(uuid, text, text, timestamptz) from public, anon;
grant execute on function bloom_private.upsert_reader_position_v2(uuid, text, text, timestamptz),
  public.bloom_upsert_reader_position_v2(uuid, text, text, timestamptz) to authenticated;

commit;
