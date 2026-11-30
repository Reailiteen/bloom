begin;
insert into auth.users(id) values
  ('00000000-0000-0000-0000-000000000881'),
  ('00000000-0000-0000-0000-000000000882');

insert into public.bloom_settings(user_id,credits_enabled)
values ('00000000-0000-0000-0000-000000000881',true) on conflict (user_id) do update set credits_enabled=true;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000881', true);

do $$
declare
  v_op uuid := gen_random_uuid();
  v_dev uuid := gen_random_uuid();
  v_subject uuid;
  v_course uuid;
  v_doc uuid;
  v_exam uuid;
  v_question uuid;
  v_result jsonb;
  v_session uuid;
  v_revision bigint;
  v_batch jsonb := '[
    {"title":"Exact quiz","kind":"quiz","date_precision":"exact","date_start":"2027-01-10","reminder":true},
    {"title":"Range exam","kind":"midterm","date_precision":"approximate","date_start":"2027-01-11","date_end":"2027-01-15"},
    {"title":"Late term exam","kind":"final","date_precision":"approximate","date_label":"Late term"},
    {"title":"Unknown","kind":"assignment","date_precision":"unknown"}]';
begin
  v_subject := public.bloom_save_study_subject(null,null,'Math','',null,'{"category":"Mathematics"}',v_batch,v_op);
  if v_subject is distinct from public.bloom_save_study_subject(null,null,'Math','',null,'{"category":"Mathematics"}',v_batch,v_op)
    or (select count(*) from public.bloom_study_assessments where subject_id = v_subject) <> 4
    or (select target_minutes from public.bloom_growth_items where id = v_subject) is not null then
    raise exception 'Name-only subject or atomic assessment retry failed';
  end if;
  if v_subject = public.bloom_save_study_subject(null,null,'Math','',null,'{}','[]',gen_random_uuid()) then
    raise exception 'Repeated creation did not produce a distinct subject';
  end if;
  v_op := gen_random_uuid();
  v_result := public.bloom_add_study_assessments(v_subject,'[{"title":"Another","kind":"other","date_precision":"unknown"}]',v_op);
  if v_result is distinct from public.bloom_add_study_assessments(v_subject,'[{"title":"Another","kind":"other","date_precision":"unknown"}]',v_op) then
    raise exception 'Assessment batch retry duplicated rows';
  end if;
  begin
    perform public.bloom_add_study_assessments(v_subject,'[{"title":"Bad date","kind":"quiz","date_precision":"unknown","reminder":true}]',gen_random_uuid());
    raise exception using errcode='P0002', message='Unknown date accepted a reminder';
  exception when check_violation then null;
  end;
  v_course := public.bloom_create_growth_child(v_subject,'course','Legacy Algebra','Original notes',null,gen_random_uuid());
  perform set_config('bloom.test_course',v_course::text,true);
  perform set_config('bloom.test_subject',v_subject::text,true);
  perform public.bloom_save_study_plan_v2(public.bloom_get_study_plan_revision(), '[]');

  v_result := public.bloom_start_independent_study(null,'General topic',20,v_dev,'Fixture device',gen_random_uuid());
  v_session := (v_result->>'id')::uuid;
  if v_result->>'state' <> 'running' or v_result->>'subjectId' is not null then raise exception 'General study could not start'; end if;
  begin
    perform public.bloom_finish_growth_session(v_session);
    raise exception using errcode='P0002', message='Legacy timer completed the managed activity';
  exception when insufficient_privilege then null;
  end;
  v_revision := (v_result->>'revision')::bigint;
  v_op := gen_random_uuid();
  v_result := public.bloom_transition_independent_study(v_session,v_revision,'pause',v_op);
  if v_result->>'state' <> 'paused' or v_result is distinct from public.bloom_transition_independent_study(v_session,v_revision,'pause',v_op) then
    raise exception 'Pause or idempotent retry failed';
  end if;
  begin
    perform public.bloom_transition_independent_study(v_session,v_revision,'finish',gen_random_uuid());
    raise exception using errcode='P0002', message='Stale revision finished an activity';
  exception when serialization_failure then null;
  end;
  v_result := public.bloom_transition_independent_study(v_session,(v_result->>'revision')::bigint,'finish',gen_random_uuid());
  if v_result->>'state' <> 'completed' then raise exception 'Explicit Study finish failed'; end if;

  v_question := public.bloom_save_growth_record('study',v_subject,'practice_question','What is two plus two?',
    E'Expected answer\n4\n\nExplanation\nAdd two and two.','{"difficulty":"steady"}',null,null,gen_random_uuid());
  v_result := public.bloom_start_study_practice(v_subject,null,null,5,v_dev,'Fixture device',gen_random_uuid());
  v_session := (v_result->'activity'->>'id')::uuid;
  v_revision := (v_result->'activity'->>'revision')::bigint;
  if v_result->'questions'->0->>'id' <> v_question::text or v_result->'questions'->0 ? 'key' then
    raise exception 'Practice exposed an unanswered key';
  end if;
  begin
    perform public.bloom_finish_study_practice(v_session,v_revision);
    raise exception using errcode='P0002', message='Unanswered practice was completed';
  exception when raise_exception then null;
  end;
  v_result := public.bloom_answer_study_practice(v_session,v_revision,v_question,'4',gen_random_uuid());
  if (v_result->'responses'->v_question::text->>'correct')::boolean is distinct from true
    or v_result->'responses'->v_question::text->>'explanation' <> 'Add two and two.' then raise exception 'Practice feedback was not graded'; end if;
  v_result := public.bloom_finish_study_practice(v_session,(v_result->'activity'->>'revision')::bigint);
  if v_result->>'mastery' is not null or not exists (select 1 from public.bloom_study_practice_evidence where session_id = v_session and correct) then
    raise exception 'Practice evidence or sparse mastery result was incorrect';
  end if;

  v_exam := public.bloom_save_growth_record('study',v_subject,'exam','Exam',
    '{"version":1,"time_limit_minutes":45,"questions":[{"id":"a","type":"true_false","prompt":"Two is even","expected_answer":"true",
      "options":[],"rubric":"","explanation":"Two is divisible by two."}]}',
    '{"source_reference":"Fixture"}',null,null,gen_random_uuid());
  v_result := public.bloom_start_study_exam(v_exam,v_dev,'Fixture device',gen_random_uuid());
  v_session := (v_result->'activity'->>'id')::uuid;
  if v_result->'questions'->0 ? 'expected_answer' or v_result->>'results' is not null
    or exists (select 1 from public.bloom_growth_records where id = v_exam) then raise exception 'Active attempt exposed its key'; end if;
  v_result := public.bloom_save_study_exam(v_session,(v_result->'activity'->>'revision')::bigint,'{"a":"true"}','{"a":true}','save',gen_random_uuid());
  if public.bloom_get_study_exam()->'answers'->>'a' <> 'true' or v_result->'reviewFlags'->>'a' <> 'true' then
    raise exception 'Exam answers or review flags did not autosave';
  end if;
  v_result := public.bloom_save_study_exam(v_session,(v_result->'activity'->>'revision')::bigint,'{"a":"true"}','{"a":true}','submit',gen_random_uuid());
  if v_result->>'score' <> '100.00' or v_result->'results'->0->>'expected_answer' <> 'true'
    or v_result->'activity'->>'state' <> 'completed' then raise exception 'Exam finalization or deterministic grading failed: %',v_result; end if;
  if (public.bloom_save_study_exam(v_session,1,'{}','{}','submit',gen_random_uuid())->>'score')::numeric <> 100 then
    raise exception 'Duplicate submission changed the result';
  end if;

  v_doc := (public.bloom_create_growth_document('study',v_subject,'Slides','slides.pptx','pptx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',128,gen_random_uuid())->>'id')::uuid;
  insert into storage.objects(bucket_id,name) values ('bloom-growth-content',bloom_private.current_profile_id()::text || '/study/' || v_doc::text || '.pptx');
  perform public.bloom_confirm_growth_document(v_doc);
  if (select study_processing_status from public.bloom_growth_documents where id = v_doc) <> 'uploaded' then
    raise exception 'Ready private file did not enqueue independently';
  end if;
  perform set_config('bloom.test_doc', v_doc::text, true);
  perform set_config('bloom.test_exam_attempt', v_session::text, true);
  begin
    perform public.bloom_claim_study_material();
    raise exception using errcode='P0002', message='Authenticated owner could claim worker queue';
  exception when insufficient_privilege then null;
  end;
end $$;

do $$
declare
  v_profile uuid := bloom_private.current_profile_id();
  v_read uuid;
  v_activity uuid;
  v_offline uuid;
  v_device uuid := gen_random_uuid();
  v_offline_request uuid := gen_random_uuid();
  v_start timestamptz := clock_timestamp() - interval '10 minutes';
  v_end timestamptz := v_start + interval '3 minutes';
begin
  perform public.bloom_save_growth_reward_rules(v_profile,'study',true,6,60,60,0,false);
  v_read := public.bloom_create_growth_item('read','reading','Fixture reading','',null,null,gen_random_uuid());
  v_read := public.bloom_start_growth_session('read',v_read,v_device,'Fixture device',gen_random_uuid());
  v_activity := (public.bloom_start_independent_study(null,'Reward fixture',15,v_device,'Fixture device',gen_random_uuid())->>'id')::uuid;
  perform set_config('bloom.test_read_overlap',v_read::text,true);
  perform set_config('bloom.test_reward_activity',v_activity::text,true);
  v_offline := public.bloom_sync_independent_study_history(v_offline_request,null,v_device,'Fixture device',v_start,v_end,180);
  if v_offline is distinct from public.bloom_sync_independent_study_history(v_offline_request,null,v_device,'Fixture device',v_start,v_end,180)
    or exists (select 1 from public.bloom_growth_reward_events where source_id=v_offline) then
    raise exception 'Offline history replay earned credit or was not idempotent';
  end if;
end $$;

reset role;
do $$
declare v_now timestamptz := clock_timestamp();
begin
  update public.bloom_growth_sessions set started_at=v_now-interval '4 minutes',study_active_since=v_now-interval '4 minutes'
    where id=current_setting('bloom.test_reward_activity')::uuid;
  update public.bloom_growth_sessions set started_at=v_now-interval '3 minutes',completed_at=v_now-interval '1 minute',
    duration_seconds=120,status='completed' where id=current_setting('bloom.test_read_overlap')::uuid;
end $$;
set local role authenticated;
do $$
declare v_activity uuid := current_setting('bloom.test_reward_activity')::uuid; v_finish jsonb;
begin
  v_finish := public.bloom_transition_independent_study(v_activity,1,'finish',gen_random_uuid());
  if (v_finish->>'elapsedSeconds')::integer < 240 or (v_finish->>'eligibleSeconds')::integer not between 120 and 121
    or (v_finish->'reward'->>'minutes')::numeric <> 2 then
    raise exception 'Study reward did not exclude overlapping Reading time: %',v_finish;
  end if;
  perform public.bloom_transition_independent_study(v_activity,1,'finish',gen_random_uuid());
  if (select count(*) from public.bloom_growth_reward_events where source_id=v_activity) <> 1 then
    raise exception 'Duplicate Study finish inserted an extra reward';
  end if;
end $$;

do $$
declare
  v_conversation uuid := gen_random_uuid();
  v_question uuid := gen_random_uuid();
  v_proposal uuid := gen_random_uuid();
  v_tutoring uuid;
  v_today date := (now() at time zone coalesce((select credit_timezone from public.bloom_settings
    where user_id=bloom_private.current_profile_id()),'UTC'))::date;
  v_items jsonb;
begin
  v_items := jsonb_build_array(jsonb_build_object('date',v_today,'title','Practice before the quiz','minutes',20,
    'subject_id',current_setting('bloom.test_subject'),'reason','An upcoming quiz'));
  if public.bloom_save_study_proposal(v_proposal,0,'daily',v_items) <> 1
    or public.bloom_save_study_proposal(v_proposal,0,'daily',v_items) <> 1 then raise exception 'Proposal replay failed'; end if;
  if public.bloom_save_study_proposal(v_proposal,1,'daily',v_items) <> 2 then raise exception 'Proposal revision was not saved'; end if;
  begin
    perform public.bloom_review_study_proposal(v_proposal,1,true);
    raise exception using errcode='P0002',message='Stale proposal revision was approved';
  exception when serialization_failure then null;
  end;
  perform public.bloom_review_study_proposal(v_proposal,2,true);
  if (select status from public.bloom_study_plan_proposals where id=v_proposal) <> 'approved' then raise exception 'Reviewed plan was not approved'; end if;
  if (select count(*) from public.bloom_study_plan_revisions where proposal_id=v_proposal) <> 2 then raise exception 'Plan revision history was lost'; end if;

  perform public.bloom_set_growth_ai_preferences('study',true,true);
  perform public.bloom_save_study_conversation(v_conversation,0,'General conversation',null,'Algebra',null,null);
  v_tutoring := public.bloom_start_study_tutoring(v_conversation,gen_random_uuid(),'Fixture tutor device',gen_random_uuid());
  if public.bloom_begin_study_tutor_request(v_question,v_conversation,'Explain a linear function')->'item'->>'title' <> 'General study' then
    raise exception 'General tutor conversation still required a Study item';
  end if;
  if (public.bloom_get_study_tutoring()->>'providerWaiting')::boolean is distinct from true then
    raise exception 'Tutor timer continued during provider wait';
  end if;
  begin
    perform public.bloom_finish_study_tutoring(v_tutoring,(public.bloom_get_study_tutoring()->>'revision')::bigint);
    raise exception using errcode='P0002',message='An incomplete tutor exchange was finished';
  exception when raise_exception then null;
  end;
  perform set_config('bloom.test_tutor_conversation',v_conversation::text,true);
  perform set_config('bloom.test_tutor_request',v_question::text,true);
end $$;

reset role;
select bloom_private.backfill_study_workspace();
select bloom_private.backfill_study_workspace();
do $$
begin
  if (select count(*) from public.bloom_study_topics where legacy_item_id = current_setting('bloom.test_course')::uuid
    and subject_id = current_setting('bloom.test_subject')::uuid and description = 'Original notes') <> 1 then
    raise exception 'Rerunnable backfill did not preserve legacy lineage and content';
  end if;
end $$;

set local role service_role;
select set_config('request.jwt.claim.sub','',true);
select public.bloom_finish_study_tutor_request(current_setting('bloom.test_tutor_request')::uuid,
  'Explain a linear function','It has a constant rate of change.','General explanation');
do $$
declare v_job jsonb; v_document uuid := current_setting('bloom.test_doc')::uuid;
begin
  v_job := public.bloom_claim_study_material();
  if (v_job->>'documentId')::uuid is distinct from v_document then raise exception 'Worker could not claim fixture'; end if;
  perform public.bloom_checkpoint_study_material(v_document,(v_job->>'lease')::uuid,1,
    '[{"reference":"Slide 1","text":"Synthetic text"}]',1,true,false);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000881', true);
do $$
declare
  v_conversation uuid := current_setting('bloom.test_tutor_conversation')::uuid;
  v_tutor jsonb := public.bloom_get_study_tutoring();
begin
  if (select count(*) from public.bloom_study_tutor_messages where conversation_id=v_conversation) <> 2
    or public.bloom_load_tutor_answer(current_setting('bloom.test_tutor_request')::uuid,v_conversation)->>'answer'
      <> 'It has a constant rate of change.' then raise exception 'Tutor conversation was not saved or recovered'; end if;
  if (v_tutor->>'providerWaiting')::boolean is distinct from false or (v_tutor->>'exchanges')::integer <> 1
    or public.bloom_finish_study_tutoring((v_tutor->>'id')::uuid,(v_tutor->>'revision')::bigint)->>'state' <> 'completed' then
    raise exception 'A completed tutor exchange was not finishable';
  end if;
  perform public.bloom_save_study_conversation(v_conversation,1,'Renamed',null,'Functions',null,null);
  perform public.bloom_delete_study_conversation(v_conversation,2);
  if exists (select 1 from public.bloom_study_tutor_messages where conversation_id=v_conversation) then
    raise exception 'Deleted tutor conversation left visible messages';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000882', true);
do $$
begin
  if exists (select 1 from public.bloom_study_assessments where subject_id = current_setting('bloom.test_subject')::uuid)
    or exists (select 1 from public.bloom_study_topics where legacy_item_id = current_setting('bloom.test_course')::uuid)
    or public.bloom_get_study_exam(current_setting('bloom.test_exam_attempt')::uuid) is not null then
    raise exception 'Another profile could read private Study data';
  end if;
  begin
    perform public.bloom_add_study_assessments(current_setting('bloom.test_subject')::uuid,'[]',gen_random_uuid());
    raise exception using errcode='P0002',message='Another profile could change the subject';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
