begin;

alter table public.bloom_growth_items add column study_deleted_at timestamptz,
  add constraint bloom_study_deleted_item_state check (study_deleted_at is null or (module_id = 'study' and state = 'archived'));
alter table public.bloom_growth_sessions add column study_reflection text check (length(study_reflection) <= 3000);

create function public.bloom_save_study_reflection(p_session uuid, p_revision bigint, p_reflection text)
returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_revision bigint;
begin
  if p_reflection is null or length(trim(p_reflection)) not between 1 and 3000 then raise exception 'Enter a short reflection'; end if;
  update public.bloom_growth_sessions set study_reflection = trim(p_reflection), study_revision = study_revision + 1
    where id = p_session and profile_id = v_profile and study_activity_kind = 'independent'
      and status = 'completed' and study_revision = p_revision returning study_revision into v_revision;
  if v_revision is null then
    select study_revision into v_revision from public.bloom_growth_sessions where id = p_session and profile_id = v_profile
      and study_activity_kind = 'independent' and status = 'completed' and study_reflection = trim(p_reflection);
  end if;
  if v_revision is null then raise exception 'This session changed on another device. Refresh and try again.' using errcode = '40001'; end if;
  return v_revision;
end;
$$;

create function public.bloom_delete_study_subject(p_subject uuid,p_revision bigint)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_root public.bloom_growth_items%rowtype;
  v_scope uuid[];
begin
  insert into public.bloom_study_plan_state(profile_id) values(v_profile) on conflict do nothing;
  perform 1 from public.bloom_study_plan_state where profile_id = v_profile for update;
  select * into v_root from public.bloom_growth_items where id = p_subject and profile_id = v_profile
    and module_id = 'study' and item_type = 'subject' for update;
  if not found then raise exception 'Subject unavailable' using errcode = '42501'; end if;
  if v_root.study_deleted_at is not null then return; end if;
  if p_revision is distinct from v_root.revision then
    raise exception 'This subject changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  with recursive scope(id) as (
    values (p_subject) union select i.id from public.bloom_growth_items i join scope on scope.id = i.parent_id
    where i.profile_id = v_profile and i.module_id = 'study'
  ) select array_agg(id) into v_scope from scope;
  perform id from public.bloom_growth_items where id = any(v_scope) order by id for update;
  if exists (select 1 from public.bloom_growth_sessions where profile_id = v_profile and item_id = any(v_scope) and status = 'in_progress') then
    raise exception 'Finish the active activity before deleting this subject';
  end if;
  if exists (select 1 from public.bloom_growth_documents where profile_id = v_profile and item_id = any(v_scope)) then
    raise exception 'Remove remaining private files before deleting this subject';
  end if;
  update public.bloom_study_plan_state set revision = revision + 1, updated_at = clock_timestamp() where profile_id = v_profile;
  delete from public.bloom_study_plan_changes where profile_id = v_profile and item_id = any(v_scope);
  delete from public.bloom_study_plan_slots where profile_id = v_profile and item_id = any(v_scope);
  delete from public.bloom_study_assessments where profile_id = v_profile and subject_id = p_subject;
  delete from public.bloom_study_topics where profile_id = v_profile and subject_id = p_subject;
  delete from public.bloom_study_subject_details where profile_id = v_profile and subject_id = p_subject;
  delete from bloom_private.study_workspace_operations where profile_id = v_profile and
    (payload->>0 = p_subject::text or result = to_jsonb(p_subject));
  update public.bloom_growth_items set state = 'archived', study_deleted_at = clock_timestamp(), notes = '',
    target_minutes = null, updated_at = clock_timestamp() where id = any(v_scope) and profile_id = v_profile;
end;
$$;
revoke all on function public.bloom_save_study_reflection(uuid,bigint,text), public.bloom_delete_study_subject(uuid,bigint) from public, anon, authenticated;
grant execute on function public.bloom_save_study_reflection(uuid,bigint,text), public.bloom_delete_study_subject(uuid,bigint) to authenticated;

-- The profile deletion worker already cascades new rows and deletes private objects before clearing records.
do $$
declare v_export text := pg_get_functiondef('bloom_private.export_my_account_data(uuid,uuid)'::regprocedure);
begin
  execute replace(v_export, '''study_tutor_messages'',', '
    ''study_subject_details'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_subject_details t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_topics'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_topics t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_assessments'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_assessments t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_conversations'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_conversations t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_practice_evidence'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_practice_evidence t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_practice_sets'', coalesce((select jsonb_agg(to_jsonb(t) - ''questions'') from bloom_private.study_practice_sets t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_exam_attempts'', coalesce((select jsonb_agg(to_jsonb(t) - array[''questions'',''operation_id'']) from bloom_private.study_exam_attempts t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_material_excerpts'', coalesce((select jsonb_agg(jsonb_build_object(''document_id'',t.document_id,''excerpts'',t.excerpts))
      from bloom_private.study_material_jobs t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_tutor_messages'',');
end;
$$;

-- Rerunning the legacy backfill must not restore removed workspace content.
do $$
declare v_backfill text := pg_get_functiondef('bloom_private.backfill_study_workspace()'::regprocedure);
begin
  execute replace(v_backfill, 'where i.module_id = ''study'' and i.item_type = ''subject''',
    'where i.module_id = ''study'' and i.item_type = ''subject'' and i.study_deleted_at is null');
end;
$$;

commit;
