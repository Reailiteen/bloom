begin;

alter table bloom_private.study_exam_attempts add column recovered_answers jsonb,
  add column recovered_at timestamptz,
  add column recovered_within_window boolean;

-- Reuse the revision-aware transition and the shared credit path for automatic finalization.
alter function public.bloom_save_study_exam(uuid,bigint,jsonb,jsonb,text,uuid)
  rename to bloom_save_study_exam_internal;
revoke all on function public.bloom_save_study_exam_internal(uuid,bigint,jsonb,jsonb,text,uuid) from public,anon,authenticated;
do $$
declare v_transition text := pg_get_functiondef('public.bloom_save_study_exam_internal(uuid,bigint,jsonb,jsonb,text,uuid)'::regprocedure);
begin
  v_transition := replace(v_transition,'public.bloom_save_study_exam_internal(', 'bloom_private.save_study_exam_for_profile(p_profile uuid, ');
  execute replace(v_transition,'v_profile uuid := bloom_private.study_workspace_profile();','v_profile uuid := p_profile;');
end;
$$;
drop function public.bloom_save_study_exam_internal(uuid,bigint,jsonb,jsonb,text,uuid);
revoke all on function bloom_private.save_study_exam_for_profile(uuid,uuid,bigint,jsonb,jsonb,text,uuid) from public,anon,authenticated;

create function public.bloom_save_study_exam(p_session uuid,p_revision bigint,p_answers jsonb,p_flags jsonb,p_action text,p_operation uuid)
returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$
  select bloom_private.save_study_exam_for_profile(bloom_private.study_workspace_profile(),
    p_session,p_revision,p_answers,p_flags,p_action,p_operation);
$$;
revoke all on function public.bloom_save_study_exam(uuid,bigint,jsonb,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.bloom_save_study_exam(uuid,bigint,jsonb,jsonb,text,uuid) to authenticated;

create function public.bloom_recover_study_exam_answers(p_session uuid,p_device uuid,p_answers jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_attempt bloom_private.study_exam_attempts%rowtype;
begin
  select a.* into v_attempt from bloom_private.study_exam_attempts a join public.bloom_growth_sessions s on s.id=a.session_id
    where a.session_id=p_session and a.profile_id=v_profile and s.source_device_id=p_device and s.status <> 'cancelled'
      and a.deadline <= clock_timestamp() for update of a;
  if not found then raise exception 'Recover answers on the device that started the attempt after the deadline' using errcode='42501'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text) > 64000
    or exists (select 1 from jsonb_each(p_answers) a where jsonb_typeof(a.value) <> 'string' or length(a.value #>> '{}') > 3000
      or not exists (select 1 from jsonb_array_elements(v_attempt.questions) q where q.value->>'id'=a.key)) then
    raise exception 'Recovered answers do not match the attempt';
  end if;
  if v_attempt.recovered_answers is not null and v_attempt.recovered_answers is distinct from p_answers then
    raise exception 'A recovered copy already exists for this attempt';
  end if;
  update bloom_private.study_exam_attempts set recovered_answers=p_answers,
    recovered_at=coalesce(recovered_at,clock_timestamp()),
    recovered_within_window=coalesce(recovered_within_window,clock_timestamp() <= deadline + interval '24 hours')
    where session_id=p_session;
end;
$$;
revoke all on function public.bloom_recover_study_exam_answers(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.bloom_recover_study_exam_answers(uuid,uuid,jsonb) to authenticated;

create function public.bloom_finalize_expired_study_exams()
returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_due record; v_count integer := 0;
begin
  for v_due in select s.id,s.study_revision,s.profile_id from public.bloom_growth_sessions s
    join bloom_private.study_exam_attempts a on a.session_id=s.id
    where s.status='in_progress' and a.deadline <= clock_timestamp() - interval '24 hours'
      and not exists (select 1 from public.bloom_account_deletion_jobs d where d.profile_id=s.profile_id
        and d.status in ('queued','revoking_access','removing_files','clearing_records','deleting_auth_user'))
    order by a.deadline limit 20 for update of s skip locked
  loop
    perform bloom_private.save_study_exam_for_profile(v_due.profile_id,v_due.id,v_due.study_revision,'{}','{}','submit',gen_random_uuid());
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.bloom_finalize_expired_study_exams() from public,anon,authenticated;
grant execute on function public.bloom_finalize_expired_study_exams() to service_role;

do $$
declare
  v_view text := pg_get_functiondef('bloom_private.study_exam_view(bloom_private.study_exam_attempts,public.bloom_growth_sessions)'::regprocedure);
  v_old text := pg_get_functiondef('bloom_private.save_mock_exam_objective(uuid,jsonb,integer,uuid)'::regprocedure);
  v_export text := pg_get_functiondef('bloom_private.export_my_account_data(uuid,uuid)'::regprocedure);
begin
  execute replace(v_view,'''score'',p_attempt.score,', '''score'',p_attempt.score,
    ''recoveredAnswers'',p_attempt.recovered_answers,''recoveredAt'',p_attempt.recovered_at,');
  execute replace(v_old,'  for v_question in select value', '  if not bloom_private.study_exam_visible(p_exam_id) then
    raise exception ''Finish the active exam before reviewing its answer key'' using errcode=''42501''; end if;
  for v_question in select value');
  execute replace(v_export,'jsonb_agg(to_jsonb(gr) order by gr.created_at desc)','jsonb_agg(case
    when gr.kind=''exam'' and exists (select 1 from bloom_private.study_exam_attempts a join public.bloom_growth_sessions s on s.id=a.session_id
      where a.exam_id=gr.id and a.profile_id=p_profile_id and s.status=''in_progress'')
    then to_jsonb(gr)-''body'' else to_jsonb(gr) end order by gr.created_at desc)');
end;
$$;

commit;
