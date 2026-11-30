begin;

create table bloom_private.study_exam_attempts (
  session_id uuid primary key references public.bloom_growth_sessions(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  exam_id uuid not null,
  title text not null,
  questions jsonb not null,
  deadline timestamptz not null,
  answers jsonb not null default '{}',
  review_flags jsonb not null default '{}',
  last_saved_at timestamptz not null,
  results jsonb,
  score numeric,
  pending_review boolean not null default false,
  operation_id uuid
);
create index study_exam_attempts_owner_idx on bloom_private.study_exam_attempts(profile_id, exam_id);
revoke all on bloom_private.study_exam_attempts from public, anon, authenticated;

create function bloom_private.study_exam_visible(p_exam uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select not exists (select 1 from bloom_private.study_exam_attempts a
    join public.bloom_growth_sessions s on s.id = a.session_id and s.status = 'in_progress'
    where a.exam_id = p_exam and a.profile_id = bloom_private.current_profile_id());
$$;
revoke all on function bloom_private.study_exam_visible(uuid) from public, anon, authenticated;
grant execute on function bloom_private.study_exam_visible(uuid) to authenticated;

alter policy bloom_growth_records_read on public.bloom_growth_records
using (profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, module_id)
  and (kind <> 'exam' or bloom_private.study_exam_visible(id)));

create function bloom_private.study_exam_view(p_attempt bloom_private.study_exam_attempts, p_session public.bloom_growth_sessions)
returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('activity',bloom_private.study_activity_state(p_session),'examId',p_attempt.exam_id,
    'title',p_attempt.title,'deadline',p_attempt.deadline, 'answers',p_attempt.answers,'reviewFlags',p_attempt.review_flags,
    'questions', (select jsonb_agg(jsonb_build_object('id',q.value->>'id','type',q.value->>'type','prompt',q.value->>'prompt',
      'marks', coalesce((q.value->>'marks')::integer,1),'topic',q.value->>'topic',
      'options',case when q.value->>'type' in ('multiple_choice','multiple_selection') then q.value->'options' else '[]'::jsonb end) order by q.ordinality)
      from jsonb_array_elements(p_attempt.questions) with ordinality q(value, ordinality)),
    'results',p_attempt.results, 'score',p_attempt.score, 'pendingReview',p_attempt.pending_review);
$$;
revoke all on function bloom_private.study_exam_view(bloom_private.study_exam_attempts, public.bloom_growth_sessions)
  from public, anon, authenticated;

create function public.bloom_get_study_exam(p_session uuid default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select bloom_private.study_exam_view(a,s) from public.bloom_growth_sessions s
    join bloom_private.study_exam_attempts a on a.session_id = s.id and a.profile_id = s.profile_id
    where s.profile_id = bloom_private.study_workspace_profile()
      and ((p_session is null and s.status = 'in_progress') or s.id = p_session);
$$;

create function public.bloom_start_study_exam(p_exam uuid,p_device uuid,p_device_name text,p_operation uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_now timestamptz := clock_timestamp();
  v_exam public.bloom_growth_records%rowtype;
  v_session public.bloom_growth_sessions%rowtype;
  v_attempt bloom_private.study_exam_attempts%rowtype;
  v_definition jsonb; v_questions jsonb; v_limit integer;
begin
  if p_exam is null or p_operation is null or p_device is null or length(trim(coalesce(p_device_name,''))) not between 1 and 80 then
    raise exception 'Check the exam details';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-session:' || v_profile || ':' || p_operation, 0));
  select * into v_session from public.bloom_growth_sessions where profile_id = v_profile and request_id = p_operation;
  if found then
    select * into v_attempt from bloom_private.study_exam_attempts where session_id = v_session.id and exam_id = p_exam;
    if not found or v_session.source_device_id <> p_device then raise exception 'Request was already used for another activity'; end if;
    return bloom_private.study_exam_view(v_attempt,v_session);
  end if;
  select r.* into v_exam from public.bloom_growth_records r
    join public.bloom_growth_items i on i.id = r.item_id and i.profile_id = r.profile_id and i.state = 'active'
    where r.id = p_exam and r.profile_id = v_profile and r.module_id = 'study' and r.kind = 'exam' for share of r,i;
  if not found then raise exception 'Mock exam not found' using errcode = '42501'; end if;
  v_definition := v_exam.body::jsonb;
  v_questions := v_definition->'questions';
  v_limit := (v_definition->>'time_limit_minutes')::integer;
  if v_limit is null or v_limit not between 1 and 240 or jsonb_typeof(v_questions) is distinct from 'array'
    or jsonb_array_length(v_questions) not between 1 and 50
    or (select count(distinct q.value->>'id') from jsonb_array_elements(v_questions) q) <> jsonb_array_length(v_questions)
    or exists (select 1 from jsonb_array_elements(v_questions) q where nullif(q.value->>'id','') is null
      or nullif(trim(q.value->>'prompt'),'') is null or coalesce(q.value->>'type','') not in ('multiple_choice','multiple_selection','true_false','short_answer','long_answer','numeric','matching','multi_part','written_code')
      or coalesce(q.value->>'marks','1') !~ '^(100|[1-9][0-9]?)$'
      or length(coalesce(q.value->>'topic','')) > 120
      or (q.value->>'type' in ('multiple_choice','multiple_selection','true_false','numeric','matching') and nullif(trim(q.value->>'expected_answer'),'') is null)) then
    raise exception 'Review the authored questions before starting';
  end if;
  insert into public.bloom_growth_sessions(profile_id,module_id,item_id,source_device_id,source_device_name,request_id,
    started_at,study_activity_kind,study_limit_minutes,study_active_since)
  values (v_profile,'study',v_exam.item_id,p_device,trim(p_device_name),p_operation,v_now,'exam',v_limit,v_now)
    returning * into v_session;
  insert into bloom_private.study_exam_attempts(session_id,profile_id,exam_id,title,questions,deadline,last_saved_at)
  values (v_session.id,v_profile,p_exam,v_exam.title,v_questions,v_now + make_interval(mins => v_limit),v_now) returning * into v_attempt;
  return bloom_private.study_exam_view(v_attempt,v_session);
exception when unique_violation then
  raise exception 'Resume or finish the active Study activity first' using errcode = '23505';
end;
$$;

create function bloom_private.study_exam_grade(p_type text,p_answer text,p_key text)
returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case p_type
    when 'true_false' then lower(trim(p_answer)) = lower(trim(p_key))
    when 'multiple_choice' then trim(p_answer) = trim(p_key)
    when 'numeric' then case when length(p_answer) <= 100 and length(p_key) <= 100
      and p_answer ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]{1,3})?$'
      and p_key ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]{1,3})?$'
      then p_answer::numeric = p_key::numeric else false end
    when 'multiple_selection' then
      array(select trim(x) from regexp_split_to_table(p_answer,E'\n') x order by trim(x)) =
      array(select trim(x) from regexp_split_to_table(p_key,E'\n') x order by trim(x))
    when 'matching' then
      array(select lower(trim(x)) from regexp_split_to_table(p_answer,E'\n') x order by lower(trim(x))) =
      array(select lower(trim(x)) from regexp_split_to_table(p_key,E'\n') x order by lower(trim(x)))
    else null end;
$$;
revoke all on function bloom_private.study_exam_grade(text,text,text) from public, anon, authenticated;

create function public.bloom_save_study_exam(
  p_session uuid,p_revision bigint,p_answers jsonb,p_flags jsonb,p_action text,p_operation uuid
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype;
  v_attempt bloom_private.study_exam_attempts%rowtype;
  v_now timestamptz; v_until timestamptz; v_eligible integer; v_duration integer;
  v_result jsonb; v_earned integer; v_possible integer; v_pending boolean; v_score numeric; v_valid boolean;
begin
  if p_action is null or p_action not in ('save','submit','cancel') or p_operation is null
    or jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text) > 64000
    or jsonb_typeof(p_flags) is distinct from 'object' or octet_length(p_flags::text) > 8000 then
    raise exception 'Check the attempt and answers';
  end if;
  select * into v_session from public.bloom_growth_sessions s where s.id = p_session and s.profile_id = v_profile
    and s.study_activity_kind = 'exam' for update;
  if not found then raise exception 'Exam attempt unavailable' using errcode = '42501'; end if;
  select * into strict v_attempt from bloom_private.study_exam_attempts where session_id = p_session;
  if v_attempt.operation_id = p_operation or (v_session.status = 'completed' and p_action = 'submit')
    or (v_session.status = 'cancelled' and p_action = 'cancel') then return bloom_private.study_exam_view(v_attempt,v_session); end if;
  if v_session.status <> 'in_progress' or v_session.study_revision is distinct from p_revision then
    raise exception 'This attempt changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  if exists (select 1 from jsonb_each(p_answers) a where jsonb_typeof(a.value) <> 'string' or length(a.value #>> '{}') > 3000
      or not exists (select 1 from jsonb_array_elements(v_attempt.questions) q where q.value->>'id' = a.key))
    or exists (select 1 from jsonb_each(p_flags) a where jsonb_typeof(a.value) <> 'boolean'
      or not exists (select 1 from jsonb_array_elements(v_attempt.questions) q where q.value->>'id' = a.key)) then
    raise exception 'One or more answers or review flags are invalid';
  end if;

  v_now := clock_timestamp();
  if v_now >= v_attempt.deadline and p_action = 'save' then
    raise exception 'The exam deadline passed. Submit the answers saved before it.';
  end if;
  if v_now < v_attempt.deadline and p_action <> 'cancel' then
    v_attempt.answers := p_answers; v_attempt.review_flags := p_flags;
  end if;
  if p_action <> 'cancel' and v_session.study_active_since is not null then
    v_until := least(v_now,v_attempt.deadline,v_session.study_active_since + interval '5 minutes');
    if v_until > v_session.study_active_since then
      v_session.study_active_intervals := v_session.study_active_intervals + tstzmultirange(tstzrange(v_session.study_active_since,v_until,'[)'));
    end if;
  end if;

  if p_action = 'submit' then
    select jsonb_agg(jsonb_build_object('question_id',x.id,'answer',x.answer,'correct',x.correct,
      'expected_answer',x.key,'explanation',x.explanation,'pending',x.correct is null,
      'marks',x.marks,'awarded_marks',case when x.correct then x.marks when not x.correct then 0 end,
      'topic',x.topic) order by x.position),
      coalesce(sum(x.marks) filter (where x.correct),0),sum(x.marks),bool_or(x.correct is null),bool_or(x.valid)
    into v_result,v_earned,v_possible,v_pending,v_valid
    from (
      select q.value->>'id' as id, q.ordinality as position, a.answer,
        q.value->>'expected_answer' as key, q.value->>'explanation' as explanation,
        coalesce((q.value->>'marks')::integer,1) as marks, q.value->>'topic' as topic,
        bloom_private.study_exam_grade(q.value->>'type',a.answer,q.value->>'expected_answer') as correct,
        case q.value->>'type' when 'true_false' then lower(a.answer) in ('true','false')
          when 'multiple_choice' then (q.value->'options') ? a.answer
          when 'multiple_selection' then a.answer <> '' and not exists (
            select 1 from regexp_split_to_table(a.answer,E'\n') c where not ((q.value->'options') ? trim(c)))
          when 'numeric' then length(a.answer) <= 100 and a.answer ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]{1,3})?$'
          else a.answer <> '' end as valid
      from jsonb_array_elements(v_attempt.questions) with ordinality q(value, ordinality)
      cross join lateral (select trim(coalesce(v_attempt.answers->>(q.value->>'id'),'')) as answer) a
    ) x;
    v_duration := floor(bloom_private.study_interval_seconds(v_session.study_active_intervals))::integer;
    v_score := case when not v_pending then round(v_earned * 100.0 / v_possible,2) end;
    perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || v_profile,0));
    v_eligible := case when v_valid and v_duration >= 60
      then bloom_private.study_nonoverlapping_seconds(v_profile,v_session.study_active_intervals,v_now) else 0 end;
  end if;
  update bloom_private.study_exam_attempts set answers = v_attempt.answers, review_flags = v_attempt.review_flags,
    last_saved_at = v_now, results = v_result, score = v_score, pending_review = coalesce(v_pending,false), operation_id = p_operation
    where session_id = p_session returning * into v_attempt;
  update public.bloom_growth_sessions set study_revision = study_revision + 1,
    status = case p_action when 'submit' then 'completed' when 'cancel' then 'cancelled' else 'in_progress' end,
    study_active_since = case when p_action = 'save' then v_now end,
    study_active_intervals = v_session.study_active_intervals, study_eligible_seconds = v_eligible,
    completed_at = case when p_action = 'submit' then v_now end, duration_seconds = v_duration
    where id = p_session returning * into v_session;
  return bloom_private.study_exam_view(v_attempt,v_session);
end;
$$;

create function public.bloom_mark_study_exam(p_session uuid,p_revision bigint,p_question text,p_marks integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype; v_attempt bloom_private.study_exam_attempts%rowtype;
  v_index integer; v_row jsonb; v_earned integer; v_possible integer;
begin
  select * into v_session from public.bloom_growth_sessions where id = p_session and profile_id = v_profile
    and study_activity_kind = 'exam' and status = 'completed' for update;
  if not found then raise exception 'Completed exam unavailable' using errcode = '42501'; end if;
  select * into strict v_attempt from bloom_private.study_exam_attempts where session_id = p_session;
  select ordinality - 1,value into v_index,v_row from jsonb_array_elements(v_attempt.results) with ordinality r(value,ordinality)
    where value->>'question_id' = p_question;
  if not found or v_row->>'correct' is not null or p_marks is null or p_marks not between 0 and (v_row->>'marks')::integer then
    raise exception 'Choose a written answer and marks within its maximum';
  end if;
  if v_session.study_revision is distinct from p_revision then
    if (v_row->>'awarded_marks')::integer = p_marks then return bloom_private.study_exam_view(v_attempt,v_session); end if;
    raise exception 'This attempt changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  v_attempt.results := jsonb_set(v_attempt.results,array[v_index::text],
    v_row || jsonb_build_object('pending',false,'awarded_marks',p_marks));
  select coalesce(sum((r.value->>'awarded_marks')::integer),0),sum((r.value->>'marks')::integer),
    bool_or((r.value->>'pending')::boolean)
    into v_earned,v_possible,v_attempt.pending_review from jsonb_array_elements(v_attempt.results) r;
  update bloom_private.study_exam_attempts set results = v_attempt.results,pending_review = v_attempt.pending_review,
    score = case when not v_attempt.pending_review then round(v_earned * 100.0 / v_possible,2) end
    where session_id = p_session returning * into v_attempt;
  update public.bloom_growth_sessions set study_revision = study_revision + 1 where id = p_session returning * into v_session;
  return bloom_private.study_exam_view(v_attempt,v_session);
end;
$$;
revoke all on function public.bloom_mark_study_exam(uuid,bigint,text,integer) from public, anon, authenticated;
grant execute on function public.bloom_mark_study_exam(uuid,bigint,text,integer) to authenticated;

create function public.bloom_list_study_exam_results()
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(attempt) order by attempt."completedAt" desc), '[]'::jsonb)
  from (select s.id, a.title, a.score, a.pending_review as "pendingReview", s.completed_at as "completedAt"
    from bloom_private.study_exam_attempts a join public.bloom_growth_sessions s on s.id = a.session_id
    where a.profile_id = bloom_private.study_workspace_profile() and s.status = 'completed'
    order by s.completed_at desc limit 30) attempt;
$$;
revoke all on function public.bloom_list_study_exam_results() from public, anon, authenticated;
grant execute on function public.bloom_list_study_exam_results() to authenticated;

revoke all on function public.bloom_get_study_exam(uuid),public.bloom_start_study_exam(uuid,uuid,text,uuid),
  public.bloom_save_study_exam(uuid,bigint,jsonb,jsonb,text,uuid) from public, anon, authenticated;
grant execute on function public.bloom_get_study_exam(uuid),public.bloom_start_study_exam(uuid,uuid,text,uuid),
  public.bloom_save_study_exam(uuid,bigint,jsonb,jsonb,text,uuid) to authenticated;

commit;
