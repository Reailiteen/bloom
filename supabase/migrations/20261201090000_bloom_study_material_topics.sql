begin;

alter table public.bloom_study_topics add column source_document_id uuid references public.bloom_growth_documents(id) on delete set null,
  add column source_reference text,
  add column structure_origin text check (structure_origin in ('document_heading','inferred_structure'));
create unique index bloom_study_topic_source_reference_idx on public.bloom_study_topics(source_document_id,source_reference)
  where source_document_id is not null and source_reference is not null;

create function bloom_private.index_study_material_topics(p_document uuid)
returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  with recursive lineage(id, parent_id, profile_id, item_type) as (
    select i.id,i.parent_id,i.profile_id,i.item_type from public.bloom_growth_documents d
      join public.bloom_growth_items i on i.id=d.item_id and i.profile_id=d.profile_id
      where d.id=p_document and d.module_id='study' and d.status='ready'
    union
    select i.id,i.parent_id,i.profile_id,i.item_type from public.bloom_growth_items i
      join lineage l on i.id=l.parent_id and i.profile_id=l.profile_id
      where i.study_deleted_at is null
  )
  insert into public.bloom_study_topics(id,profile_id,subject_id,title,description,source_document_id,source_reference,structure_origin)
  select md5(p_document::text || ':' || (e.value->>'reference'))::uuid, j.profile_id,l.id,left(trim(e.value->>'heading'),120),'',
    p_document,left(e.value->>'reference',120),
    case when e.value->>'reference' like 'Section %' then 'document_heading' else 'inferred_structure' end
  from bloom_private.study_material_jobs j join lineage l on l.profile_id=j.profile_id and l.item_type='subject'
  cross join lateral jsonb_array_elements(j.excerpts) e
  where j.document_id=p_document and nullif(trim(e.value->>'heading'),'') is not null
    and nullif(trim(e.value->>'reference'),'') is not null
  on conflict do nothing;
end;
$$;
revoke all on function bloom_private.index_study_material_topics(uuid) from public,anon,authenticated;

create function bloom_private.study_material_topics_on_ready()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.module_id='study' and new.study_processing_status in ('ready','partial')
    and old.study_processing_status is distinct from new.study_processing_status then
    perform bloom_private.index_study_material_topics(new.id);
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.study_material_topics_on_ready() from public,anon,authenticated;
create trigger study_material_topics_on_ready after update of study_processing_status on public.bloom_growth_documents
  for each row execute function bloom_private.study_material_topics_on_ready();

create function public.bloom_read_study_material(p_document uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select public.bloom_study_material_excerpts(p_document,bloom_private.study_workspace_profile());
$$;
revoke all on function public.bloom_read_study_material(uuid) from public,anon,authenticated;
grant execute on function public.bloom_read_study_material(uuid) to authenticated;

commit;
