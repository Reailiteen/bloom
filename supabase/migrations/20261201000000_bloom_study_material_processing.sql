begin;

alter table public.bloom_growth_documents
  drop constraint bloom_growth_documents_format_check,
  drop constraint bloom_growth_documents_check,
  add constraint bloom_growth_documents_format_check check (format in ('pdf', 'docx', 'pptx', 'epub')),
  add constraint bloom_growth_documents_check check (
    (module_id = 'study' and format in ('pdf', 'docx', 'pptx') and byte_size <= 10485760)
    or (module_id = 'read' and format in ('pdf', 'epub'))
  ),
  add column study_processing_status text check (study_processing_status in ('uploaded','processing','ready','partial','failed')),
  add column study_processing_issue text check (study_processing_issue in ('no_text','some_pages','unreadable'));

update storage.buckets set allowed_mime_types = array_append(allowed_mime_types,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation')
where id = 'bloom-growth-content';

do $$
declare v_definition text := pg_get_functiondef('bloom_private.create_growth_document(text,uuid,text,text,text,text,integer,uuid)'::regprocedure);
begin
  execute replace(replace(replace(v_definition, '(''pdf'', ''docx'')', '(''pdf'', ''docx'', ''pptx'')'),
    'wordprocessingml.document'')))', 'wordprocessingml.document'')
      or (p_format = ''pptx'' and p_mime_type <> ''application/vnd.openxmlformats-officedocument.presentationml.presentation'')))'),
    'when ''docx'' then ''docx''', 'when ''docx'' then ''docx'' when ''pptx'' then ''pptx''');
end;
$$;

create function bloom_private.study_worker_profile_allowed(p_profile uuid)
returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select bloom_private.module_is_available('study')
    and exists (select 1 from public.bloom_profiles where id=p_profile)
    and (not bloom_private.is_child_profile(p_profile) or exists (
      select 1 from public.bloom_child_module_assignments where profile_id=p_profile and module_id='study' and assigned
    ))
    and not exists (select 1 from public.bloom_account_deletion_jobs
      where profile_id=p_profile and status in ('queued','revoking_access','removing_files','clearing_records','deleting_auth_user'))
    and exists (select 1 from bloom_private.billing_usage_balance(p_profile,statement_timestamp()) where can_access);
$$;
revoke all on function bloom_private.study_worker_profile_allowed(uuid) from public,anon,authenticated;

create table bloom_private.study_material_jobs (
  document_id uuid primary key references public.bloom_growth_documents(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  parser_version integer not null default 1,
  content_hash text check (content_hash ~ '^[0-9a-f]{64}$'),
  cursor integer not null default 0 check (cursor between 0 and 400),
  excerpts jsonb not null default '[]' check (jsonb_typeof(excerpts) = 'array' and octet_length(excerpts::text) <= 340000),
  gaps integer not null default 0 check (gaps between 0 and 400),
  failures integer not null default 0 check (failures between 0 and 3),
  state text not null default 'queued' check (state in ('queued', 'leased', 'done', 'failed')),
  available_at timestamptz not null default clock_timestamp(),
  lease uuid,
  lease_until timestamptz
);
create index study_material_jobs_queue_idx on bloom_private.study_material_jobs(available_at) where state in ('queued', 'leased');
create index study_material_jobs_cache_idx on bloom_private.study_material_jobs(profile_id, content_hash, parser_version) where state = 'done';
revoke all on bloom_private.study_material_jobs from public, anon, authenticated;

create function bloom_private.queue_study_material()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.module_id = 'study' and new.status = 'ready' then
    insert into bloom_private.study_material_jobs(document_id, profile_id) values (new.id, new.profile_id)
      on conflict (document_id) do nothing;
    if found then
      update public.bloom_growth_documents set study_processing_status = 'uploaded' where id = new.id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.queue_study_material() from public, anon, authenticated;

-- Confirmation makes the file available first. The worker owns its separate extraction state.
create trigger queue_study_material after insert or update of status on public.bloom_growth_documents
for each row execute function bloom_private.queue_study_material();

insert into bloom_private.study_material_jobs(document_id, profile_id)
select id, profile_id from public.bloom_growth_documents where module_id = 'study' and status = 'ready'
on conflict (document_id) do nothing;
update public.bloom_growth_documents set study_processing_status = 'uploaded'
where module_id = 'study' and status = 'ready' and study_processing_status is null;

create function public.bloom_claim_study_material()
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job bloom_private.study_material_jobs%rowtype; v_file public.bloom_growth_documents%rowtype;
begin
  select j.* into v_job from bloom_private.study_material_jobs j
    join public.bloom_growth_documents d on d.id = j.document_id and d.profile_id = j.profile_id
    where d.status = 'ready' and d.module_id = 'study' and j.available_at <= clock_timestamp()
      and (j.state = 'queued' or (j.state = 'leased' and j.lease_until <= clock_timestamp()))
      and bloom_private.study_worker_profile_allowed(j.profile_id)
    order by j.available_at, j.document_id limit 1 for update of j skip locked;
  if not found then return null; end if;
  select * into v_file from public.bloom_growth_documents where id = v_job.document_id;
  update bloom_private.study_material_jobs set state = 'leased', lease = gen_random_uuid(), lease_until = clock_timestamp() + interval '90 seconds'
    where document_id = v_job.document_id returning * into v_job;
  update public.bloom_growth_documents set study_processing_status = 'processing' where id = v_job.document_id and status = 'ready';
  return jsonb_build_object('documentId', v_job.document_id, 'lease', v_job.lease, 'path', v_file.storage_path,
    'format', v_file.format, 'cursor', v_job.cursor);
end;
$$;

create function public.bloom_study_material_cache(p_document uuid, p_lease uuid, p_hash text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_job bloom_private.study_material_jobs%rowtype; v_cached bloom_private.study_material_jobs%rowtype;
begin
  select * into v_job from bloom_private.study_material_jobs where document_id = p_document and lease = p_lease and state = 'leased'
    and lease_until > clock_timestamp() for update;
  if not found or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  if not bloom_private.study_worker_profile_allowed(v_job.profile_id) then return false; end if;
  if v_job.content_hash is not null and v_job.content_hash <> p_hash then raise exception 'Document content changed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-study-material:' || v_job.profile_id || ':' || p_hash, 0));
  select j.* into v_cached from bloom_private.study_material_jobs j
    join public.bloom_growth_documents d on d.id = j.document_id and d.status = 'ready'
    where j.profile_id = v_job.profile_id and j.parser_version = v_job.parser_version and j.content_hash = p_hash
      and j.state = 'done' and jsonb_array_length(j.excerpts) > 0 limit 1;
  if found then
    update bloom_private.study_material_jobs set state = 'done', content_hash = p_hash,
      cursor = v_cached.cursor, excerpts = v_cached.excerpts, gaps = v_cached.gaps, lease = null, lease_until = null
      where document_id = p_document;
    update public.bloom_growth_documents set study_processing_status = case when v_cached.gaps > 0 then 'partial' else 'ready' end,
      study_processing_issue = case when v_cached.gaps > 0 then 'some_pages' end where id = p_document and status = 'ready';
    return true;
  end if;
  update bloom_private.study_material_jobs set content_hash = p_hash where document_id = p_document;
  return false;
end;
$$;

create function public.bloom_checkpoint_study_material(
  p_document uuid, p_lease uuid, p_cursor integer, p_excerpts jsonb, p_gaps integer, p_done boolean, p_failed boolean
) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_job bloom_private.study_material_jobs%rowtype;
  v_status text;
  v_issue text;
  v_total integer;
begin
  select * into v_job from bloom_private.study_material_jobs where document_id = p_document and lease = p_lease
    and state = 'leased' and lease_until > clock_timestamp() for update;
  if not found then return; end if;
  if not exists (select 1 from public.bloom_growth_documents where id = p_document and status = 'ready') then return; end if;
  if not bloom_private.study_worker_profile_allowed(v_job.profile_id) then return; end if;
  if p_failed then
    v_job.failures := v_job.failures + 1;
    if v_job.failures >= 3 then
      v_status := case when jsonb_array_length(v_job.excerpts) > 0 then 'partial' else 'failed' end;
      v_issue := 'unreadable';
    end if;
  else
    if p_cursor is null or p_cursor <= v_job.cursor or p_cursor > 400 or p_gaps is null or p_gaps not between 0 and 400
      or jsonb_typeof(p_excerpts) is distinct from 'array' or octet_length(p_excerpts::text) > 340000 then
      raise exception 'Invalid extraction checkpoint';
    end if;
    v_job.cursor := p_cursor;
    v_job.gaps := least(400, v_job.gaps + p_gaps);
    v_total := octet_length((v_job.excerpts || p_excerpts)::text);
    if v_total <= 340000 then v_job.excerpts := v_job.excerpts || p_excerpts; end if;
    if v_total > 340000 then
      v_status := 'partial'; v_issue := 'some_pages'; v_job.gaps := least(400, v_job.gaps + 1);
    elsif p_done then
      v_status := case when jsonb_array_length(v_job.excerpts) = 0 then 'failed'
        when v_job.gaps > 0 then 'partial' else 'ready' end;
      v_issue := case v_status when 'failed' then 'no_text' when 'partial' then 'some_pages' end;
    end if;
  end if;
  update bloom_private.study_material_jobs set cursor = v_job.cursor, excerpts = v_job.excerpts, gaps = v_job.gaps,
    failures = v_job.failures, state = case v_status when 'failed' then 'failed' when 'partial' then 'done'
      when 'ready' then 'done' else 'queued' end, lease = null, lease_until = null,
    available_at = clock_timestamp() + case when p_failed then make_interval(secs => 30 * v_job.failures) else interval '0 seconds' end
    where document_id = p_document;
  update public.bloom_growth_documents set study_processing_status = coalesce(v_status, 'processing'),
    study_processing_issue = v_issue where id = p_document and status = 'ready';
end;
$$;

create function public.bloom_retry_study_material(p_document uuid)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile();
begin
  update bloom_private.study_material_jobs set state = 'queued', failures = 0, available_at = clock_timestamp(),
    cursor = 0, excerpts = '[]', gaps = 0, lease = null, lease_until = null where document_id = p_document and profile_id = v_profile and state = 'failed';
  if not found then return; end if;
  update public.bloom_growth_documents set study_processing_status = 'uploaded', study_processing_issue = null
    where id = p_document and profile_id = v_profile and status = 'ready';
end;
$$;

create function public.bloom_study_material_excerpts(p_document uuid, p_profile uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select j.excerpts from bloom_private.study_material_jobs j join public.bloom_growth_documents d on d.id = j.document_id
  where d.id = p_document and d.profile_id = p_profile and j.profile_id = p_profile
    and d.status = 'ready' and d.study_processing_status in ('ready', 'partial')
    and d.module_id = 'study' and bloom_private.study_worker_profile_allowed(p_profile);
$$;

revoke all on function public.bloom_claim_study_material(), public.bloom_study_material_cache(uuid,uuid,text),
  public.bloom_checkpoint_study_material(uuid,uuid,integer,jsonb,integer,boolean,boolean), public.bloom_study_material_excerpts(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.bloom_claim_study_material(), public.bloom_study_material_cache(uuid,uuid,text),
  public.bloom_checkpoint_study_material(uuid,uuid,integer,jsonb,integer,boolean,boolean), public.bloom_study_material_excerpts(uuid,uuid)
  to service_role;
revoke all on function public.bloom_retry_study_material(uuid) from public, anon;
grant execute on function public.bloom_retry_study_material(uuid) to authenticated;

commit;
