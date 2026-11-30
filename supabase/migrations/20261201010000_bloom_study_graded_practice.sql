begin;

create table bloom_private.study_practice_sets (
  session_id uuid primary key references public.bloom_growth_sessions(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 5),
  responses jsonb not null default '{}' check (jsonb_typeof(responses) = 'object'),
  start_options jsonb not null
);
revoke all on bloom_private.study_practice_sets from public, anon, authenticated;

create table public.bloom_study_practice_evidence (
  session_id uuid not null references public.bloom_growth_sessions(id) on delete cascade,
  question_id uuid not null,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  subject_id uuid references public.bloom_growth_items(id) on delete set null,
  correct boolean not null,
  graded_at timestamptz not null,
  next_review_at timestamptz not null,
  primary key (session_id, question_id)
);
create index bloom_study_practice_evidence_idx on public.bloom_study_practice_evidence(profile_id,question_id,graded_at desc);
alter table public.bloom_study_practice_evidence enable row level security;
revoke all on public.bloom_study_practice_evidence from public, anon, authenticated;
grant select on public.bloom_study_practice_evidence to authenticated;
create policy study_practice_evidence_owner on public.bloom_study_practice_evidence for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, 'study'));

create function bloom_private.practice_view(p_set bloom_private.study_practice_sets, p_session public.bloom_growth_sessions)
returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('activity', bloom_private.study_activity_state(p_session),
    'questions', (select jsonb_agg(jsonb_build_object('id',q.value->>'id','prompt',q.value->>'prompt') order by q.ordinality)
      from jsonb_array_elements(p_set.questions) with ordinality q(value, ordinality)),
    'responses', p_set.responses,
    'mastery', (select case when count(*) >= 3 then round(avg(e.correct::int)*100) end
      from (
        select distinct on (question_id) question_id, correct from public.bloom_study_practice_evidence
        where profile_id = p_set.profile_id and subject_id = p_session.item_id
        order by question_id, graded_at desc
      ) e)
  );
$$;
revoke all on function bloom_private.practice_view(bloom_private.study_practice_sets, public.bloom_growth_sessions)
  from public, anon, authenticated;

create function public.bloom_get_study_practice(p_session uuid default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select bloom_private.practice_view(p, s) from public.bloom_growth_sessions s
    join bloom_private.study_practice_sets p on p.session_id = s.id and p.profile_id = s.profile_id
    where s.profile_id = bloom_private.study_workspace_profile()
      and ((p_session is null and s.status = 'in_progress') or s.id = p_session);
$$;

create function public.bloom_start_study_practice(
  p_subject uuid, p_topic text, p_difficulty text, p_minutes integer, p_device uuid, p_device_name text, p_operation uuid
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_now timestamptz := clock_timestamp();
  v_session public.bloom_growth_sessions%rowtype;
  v_set bloom_private.study_practice_sets%rowtype;
  v_questions jsonb;
  v_topic text := nullif(trim(p_topic), '');
  v_options jsonb := jsonb_build_array(p_subject, v_topic, p_difficulty, p_minutes, p_device);
begin
  if p_operation is null or p_device is null or length(trim(coalesce(p_device_name, ''))) not between 1 and 80
    or length(v_topic) > 120 or p_minutes is null or p_minutes not between 1 and 30
    or p_difficulty not in ('gentle','steady','challenge') then raise exception 'Check the practice settings'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-session:' || v_profile || ':' || p_operation, 0));
  select * into v_session from public.bloom_growth_sessions where profile_id = v_profile and request_id = p_operation;
  if found then
    select * into v_set from bloom_private.study_practice_sets where session_id = v_session.id;
    if not found or v_set.start_options is distinct from v_options then raise exception 'Request was already used for another activity'; end if;
    return bloom_private.practice_view(v_set, v_session);
  end if;

  if p_subject is not null then
    perform 1 from public.bloom_growth_items where id = p_subject and profile_id = v_profile
      and module_id = 'study' and item_type = 'subject' and state = 'active' for share;
    if not found then raise exception 'Choose an active subject' using errcode = '42501'; end if;
  end if;
  with recursive scope(id) as (
    select id from public.bloom_growth_items where profile_id = v_profile and module_id = 'study'
      and item_type = 'subject' and state = 'active' and (p_subject is null or id = p_subject)
    union
    select i.id from public.bloom_growth_items i join scope on scope.id = i.parent_id
      where i.profile_id = v_profile and i.module_id = 'study' and i.state = 'active'
  ), candidates as (
    select r.id, r.title, trim(split_part(split_part(r.body, E'\n\nExplanation\n', 1), E'Expected answer\n', 2)) as answer_key,
      trim(split_part(r.body, E'\n\nExplanation\n', 2)) as explanation,
      case when e.next_review_at <= v_now then 0 when not e.correct then 1 when e.correct is null then 2 else 3 end as priority,
      r.updated_at
    from public.bloom_growth_records r
    left join lateral (select correct, next_review_at from public.bloom_study_practice_evidence e
      where e.profile_id = v_profile and e.question_id = r.id order by e.graded_at desc limit 1) e on true
    where r.profile_id = v_profile and r.module_id = 'study' and r.kind = 'practice_question'
      and r.item_id in (select id from scope)
      and (v_topic is null or strpos(lower(r.title || ' ' || r.body), lower(v_topic)) > 0)
      and (p_difficulty is null or r.metadata->>'difficulty' = p_difficulty)
  )
  select jsonb_agg(jsonb_build_object('id', q.id, 'prompt', q.title, 'key', q.answer_key, 'explanation', q.explanation)
    order by q.priority, q.updated_at desc, q.id) into v_questions
  from (select * from candidates where length(answer_key) > 0 order by priority, updated_at desc, id limit 5) q;
  if v_questions is null then return null; end if;
  insert into public.bloom_growth_sessions(profile_id,module_id,item_id,source_device_id,source_device_name,request_id,
    started_at,study_activity_kind,study_topic,study_limit_minutes,study_active_since)
  values (v_profile,'study',p_subject,p_device,trim(p_device_name),p_operation,v_now,'practice',v_topic,p_minutes,v_now)
  returning * into v_session;
  insert into bloom_private.study_practice_sets(session_id,profile_id,questions,start_options)
  values (v_session.id,v_profile,v_questions,v_options) returning * into v_set;
  return bloom_private.practice_view(v_set, v_session);
exception when unique_violation then
  raise exception 'Resume or finish the active Study activity first' using errcode = '23505';
end;
$$;

create function public.bloom_answer_study_practice(
  p_session uuid, p_revision bigint, p_question uuid, p_answer text, p_operation uuid
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype; v_set bloom_private.study_practice_sets%rowtype;
  v_question jsonb; v_response jsonb; v_correct boolean; v_now timestamptz; v_until timestamptz; v_left numeric;
  v_answer text := trim(p_answer);
begin
  if p_operation is null or p_question is null or v_answer is null or length(v_answer) not between 1 and 3000 then
    raise exception 'Enter a practice answer';
  end if;
  select * into v_session from public.bloom_growth_sessions where id = p_session and profile_id = v_profile
    and study_activity_kind = 'practice' for update;
  if not found then raise exception 'Practice activity is unavailable' using errcode = '42501'; end if;
  select * into strict v_set from bloom_private.study_practice_sets where session_id = p_session;
  v_response := v_set.responses->p_question::text;
  if v_response is not null and v_response->>'operation' = p_operation::text and v_response->>'answer' = v_answer then
    return bloom_private.practice_view(v_set, v_session);
  end if;
  if v_session.status <> 'in_progress' or v_session.study_revision is distinct from p_revision or v_response is not null then
    raise exception 'This activity changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  select q.value into v_question from jsonb_array_elements(v_set.questions) q
    where q.value->>'id' = p_question::text;
  if not found then raise exception 'Question does not belong to this set' using errcode = '42501'; end if;
  v_correct := regexp_replace(lower(v_answer), '\s+', ' ', 'g')
    = regexp_replace(lower(trim(v_question->>'key')), '\s+', ' ', 'g');
  v_now := clock_timestamp();
  v_left := v_session.study_limit_minutes * 60 - bloom_private.study_interval_seconds(v_session.study_active_intervals);
  v_until := least(v_now, v_session.study_active_since + make_interval(secs => least(120, greatest(0, v_left))::double precision));
  if v_until > v_session.study_active_since then
    v_session.study_active_intervals := v_session.study_active_intervals + tstzmultirange(tstzrange(v_session.study_active_since,v_until,'[)'));
  end if;
  update bloom_private.study_practice_sets set responses = responses || jsonb_build_object(p_question::text,
    jsonb_build_object('answer',v_answer,'operation',p_operation,'correct',v_correct,'expected',v_question->>'key',
      'explanation',v_question->>'explanation')) where session_id = p_session returning * into v_set;
  update public.bloom_growth_sessions set study_active_intervals = v_session.study_active_intervals,
    study_revision = study_revision + 1,
    study_active_since = case when (select count(*) from jsonb_object_keys(v_set.responses)) < jsonb_array_length(v_set.questions)
      then v_now end
    where id = p_session returning * into v_session;
  return bloom_private.practice_view(v_set, v_session);
end;
$$;

create function public.bloom_finish_study_practice(p_session uuid, p_revision bigint, p_cancel boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype; v_set bloom_private.study_practice_sets%rowtype;
  v_now timestamptz; v_eligible integer;
begin
  select * into v_session from public.bloom_growth_sessions where id = p_session and profile_id = v_profile
    and study_activity_kind = 'practice' for update;
  if not found then raise exception 'Practice activity is unavailable' using errcode = '42501'; end if;
  select * into strict v_set from bloom_private.study_practice_sets where session_id = p_session;
  if (v_session.status = 'cancelled' and p_cancel) or (v_session.status = 'completed' and not p_cancel) then
    return bloom_private.practice_view(v_set, v_session);
  end if;
  if p_cancel is null or v_session.status <> 'in_progress' or v_session.study_revision is distinct from p_revision then
    raise exception 'This activity changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  if not p_cancel then
    if (select count(*) from jsonb_object_keys(v_set.responses)) <> jsonb_array_length(v_set.questions) then
      raise exception 'Answer all questions before finishing';
    end if;
    v_now := clock_timestamp();
    perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || v_profile, 0));
    v_eligible := bloom_private.study_nonoverlapping_seconds(v_profile,v_session.study_active_intervals,v_now);
    insert into public.bloom_study_practice_evidence(session_id,question_id,profile_id,subject_id,correct,graded_at,next_review_at)
    select p_session, r.key::uuid, v_profile, v_session.item_id, (r.value->>'correct')::boolean, v_now,
      v_now + case when (r.value->>'correct')::boolean then interval '3 days' else interval '1 day' end
    from jsonb_each(v_set.responses) r on conflict do nothing;
  end if;
  update public.bloom_growth_sessions set status = case when p_cancel then 'cancelled' else 'completed' end,
    study_revision = study_revision + 1, study_active_since = null, completed_at = v_now, study_eligible_seconds = v_eligible,
    duration_seconds = case when not p_cancel then floor(bloom_private.study_interval_seconds(v_session.study_active_intervals))::integer end
    where id = p_session returning * into v_session;
  return bloom_private.practice_view(v_set, v_session);
end;
$$;

revoke all on function public.bloom_get_study_practice(uuid), public.bloom_start_study_practice(uuid,text,text,integer,uuid,text,uuid),
  public.bloom_answer_study_practice(uuid,bigint,uuid,text,uuid),public.bloom_finish_study_practice(uuid,bigint,boolean)
  from public, anon, authenticated;
grant execute on function public.bloom_get_study_practice(uuid), public.bloom_start_study_practice(uuid,text,text,integer,uuid,text,uuid),
  public.bloom_answer_study_practice(uuid,bigint,uuid,text,uuid),public.bloom_finish_study_practice(uuid,bigint,boolean)
  to authenticated;

commit;
