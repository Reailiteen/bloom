begin;

alter table public.bloom_growth_items
  drop constraint bloom_growth_items_target_only_subjects,
  add constraint bloom_growth_items_target_only_subjects check (item_type = 'subject' or target_minutes is null);

do $$
declare
  v_create text := pg_get_functiondef('bloom_private.create_growth_item(text,text,text,text,date,integer,uuid)'::regprocedure);
  v_plan text := pg_get_functiondef('bloom_private.save_study_plan(jsonb)'::regprocedure);
begin
  execute replace(v_create, 'p_target_minutes is null or p_target_minutes not between', 'p_target_minutes not between');
  execute replace(v_plan, 'i.item_type = ''subject'' and i.state = ''active''',
    'i.item_type = ''subject'' and i.state = ''active'' and i.target_minutes is not null');
end;
$$;

create table public.bloom_study_subject_details (
  subject_id uuid primary key references public.bloom_growth_items(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  category text not null default '' check (length(category) <= 120),
  academic_level text not null default '' check (length(academic_level) <= 120),
  course_info text not null default '' check (length(course_info) <= 1000),
  semester_start date,
  semester_end date,
  textbook_title text not null default '' check (length(textbook_title) <= 240),
  textbook_author text not null default '' check (length(textbook_author) <= 160),
  textbook_edition text not null default '' check (length(textbook_edition) <= 80),
  textbook_isbn text not null default '' check (length(textbook_isbn) <= 32),
  check (semester_end >= semester_start)
);

create table public.bloom_study_topics (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  subject_id uuid not null references public.bloom_growth_items(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  legacy_item_id uuid unique,
  legacy_parent_id uuid,
  revision bigint not null default 1
);

create table public.bloom_study_assessments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  subject_id uuid not null references public.bloom_growth_items(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  kind text not null check (kind in ('assignment', 'quiz', 'midterm', 'final', 'other')),
  date_precision text not null check (date_precision in ('exact', 'approximate', 'unknown')),
  date_start date,
  date_end date,
  date_label text check (length(trim(date_label)) between 1 and 120),
  weight numeric check (weight > 0 and weight <= 100),
  reminder boolean not null default false,
  legacy_item_id uuid unique,
  created_at timestamptz not null default clock_timestamp(),
  check (
    (date_precision = 'unknown' and date_start is null and date_end is null and date_label is null)
    or (date_precision = 'exact' and date_start is not null and date_end is null and date_label is null)
    or (date_precision = 'approximate' and (
      (date_start is null and date_end is null and date_label is not null)
      or (date_start is not null and date_end is not null and date_start < date_end)
    ))
  ),
  check (not reminder or date_start is not null)
);

create table bloom_private.study_workspace_operations (
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  operation_id uuid not null,
  payload jsonb not null,
  result jsonb not null,
  primary key (profile_id, operation_id)
);

create index bloom_study_topics_subject_idx on public.bloom_study_topics(profile_id, subject_id);
create index bloom_study_assessments_subject_idx on public.bloom_study_assessments(profile_id, subject_id, date_start);

alter table public.bloom_study_subject_details enable row level security;
alter table public.bloom_study_topics enable row level security;
alter table public.bloom_study_assessments enable row level security;

revoke all on bloom_private.study_workspace_operations, public.bloom_study_subject_details,
  public.bloom_study_topics, public.bloom_study_assessments from public, anon, authenticated;
grant select on public.bloom_study_subject_details, public.bloom_study_topics, public.bloom_study_assessments to authenticated;

create policy study_subject_details_owner on public.bloom_study_subject_details for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, 'study'));
create policy study_topics_owner on public.bloom_study_topics for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, 'study'));
create policy study_assessments_owner on public.bloom_study_assessments for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, 'study'));

create function bloom_private.backfill_study_workspace()
returns void language sql set search_path = pg_catalog, pg_temp as $$
  with recursive lineage(id, profile_id, subject_id, parent_id, kind, title, notes) as (
    select i.id, i.profile_id, i.id, i.parent_id, i.item_type, i.title, i.notes
    from public.bloom_growth_items i where i.module_id = 'study' and i.item_type = 'subject'
    union all
    select i.id, i.profile_id, l.subject_id, i.parent_id, i.item_type, i.title, i.notes
    from public.bloom_growth_items i join lineage l on i.parent_id = l.id and i.profile_id = l.profile_id
    where i.module_id = 'study'
  ), topics as (
    insert into public.bloom_study_topics(id, profile_id, subject_id, title, description, legacy_item_id, legacy_parent_id)
    select id, profile_id, subject_id, title, notes, id, parent_id from lineage where kind in ('course', 'lesson')
    on conflict (legacy_item_id) do nothing
  )
  insert into public.bloom_study_assessments(id, profile_id, subject_id, title, kind, date_precision, legacy_item_id)
  select id, profile_id, subject_id, title, 'assignment', 'unknown', id from lineage where kind = 'assignment'
  on conflict (legacy_item_id) do nothing;
$$;
revoke all on function bloom_private.backfill_study_workspace() from public, anon, authenticated;
select bloom_private.backfill_study_workspace();

create function bloom_private.study_workspace_profile()
returns uuid language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.current_profile_id();
begin
  if v_profile is null or not bloom_private.has_module_access(v_profile, 'study') then
    raise exception 'Study access is not assigned' using errcode = '42501';
  end if;
  return v_profile;
end;
$$;
revoke all on function bloom_private.study_workspace_profile() from public, anon, authenticated;

create function bloom_private.insert_study_assessments(p_profile uuid, p_subject uuid, p_entries jsonb)
returns jsonb language plpgsql set search_path = pg_catalog, pg_temp as $$
declare v_result jsonb;
begin
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) > 50 then
    raise exception 'Add up to 50 assessments at a time';
  end if;
  with created as (
    insert into public.bloom_study_assessments(profile_id, subject_id, title, kind, date_precision,
      date_start, date_end, date_label, weight, reminder)
    select p_profile, p_subject, trim(entry.title), entry.kind, entry.date_precision,
      entry.date_start, entry.date_end, nullif(trim(entry.date_label), ''), entry.weight, coalesce(entry.reminder, false)
    from jsonb_to_recordset(p_entries) as entry(title text, kind text, date_precision text,
      date_start date, date_end date, date_label text, weight numeric, reminder boolean)
    returning id
  )
  select coalesce(jsonb_agg(id), '[]'::jsonb) into v_result from created;
  return v_result;
end;
$$;
revoke all on function bloom_private.insert_study_assessments(uuid, uuid, jsonb) from public, anon, authenticated;

create function public.bloom_save_study_subject(
  p_subject uuid, p_revision bigint, p_title text, p_description text, p_target integer,
  p_details jsonb, p_assessments jsonb, p_operation uuid
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_subject uuid := p_subject;
  v_payload jsonb := jsonb_build_array(p_subject, p_revision, trim(p_title), p_description, p_target, p_details, p_assessments);
  v_existing bloom_private.study_workspace_operations%rowtype;
begin
  if p_operation is null or jsonb_typeof(p_details) is distinct from 'object' or
    p_details - array['category', 'academic_level', 'course_info', 'semester_start', 'semester_end',
      'textbook_title', 'textbook_author', 'textbook_edition', 'textbook_isbn'] <> '{}'::jsonb or
    octet_length(p_details::text) > 8000 or octet_length(p_assessments::text) > 64000 then
    raise exception 'Check the subject details';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-study-workspace:' || v_profile || ':' || p_operation, 0));
  select * into v_existing from bloom_private.study_workspace_operations
    where profile_id = v_profile and operation_id = p_operation;
  if found then
    if v_existing.payload is distinct from v_payload then raise exception 'Operation was already used'; end if;
    return (v_existing.result #>> '{}')::uuid;
  end if;

  if v_subject is null then
    v_subject := bloom_private.create_growth_item('study', 'subject', p_title, p_description, null, p_target, p_operation);
  else
    if not exists (select 1 from public.bloom_growth_items where id = v_subject and profile_id = v_profile
      and module_id = 'study' and item_type = 'subject' and state = 'active') then
      raise exception 'Choose an active subject' using errcode = '42501';
    end if;
    perform bloom_private.patch_growth_item(v_subject, p_revision, jsonb_build_object('title', p_title, 'notes', p_description));
    update public.bloom_growth_items set target_minutes = p_target where id = v_subject and target_minutes is distinct from p_target;
  end if;

  insert into public.bloom_study_subject_details(subject_id, profile_id, category, academic_level, course_info,
    semester_start, semester_end, textbook_title, textbook_author, textbook_edition, textbook_isbn)
  values (v_subject, v_profile, coalesce(trim(p_details->>'category'), ''), coalesce(trim(p_details->>'academic_level'), ''),
    coalesce(trim(p_details->>'course_info'), ''), nullif(p_details->>'semester_start', '')::date,
    nullif(p_details->>'semester_end', '')::date, coalesce(trim(p_details->>'textbook_title'), ''),
    coalesce(trim(p_details->>'textbook_author'), ''), coalesce(trim(p_details->>'textbook_edition'), ''),
    coalesce(trim(p_details->>'textbook_isbn'), ''))
  on conflict (subject_id) do update set category = excluded.category, academic_level = excluded.academic_level,
    course_info = excluded.course_info, semester_start = excluded.semester_start, semester_end = excluded.semester_end,
    textbook_title = excluded.textbook_title, textbook_author = excluded.textbook_author,
    textbook_edition = excluded.textbook_edition, textbook_isbn = excluded.textbook_isbn;

  perform bloom_private.insert_study_assessments(v_profile, v_subject, p_assessments);
  insert into bloom_private.study_workspace_operations values (v_profile, p_operation, v_payload, to_jsonb(v_subject));
  return v_subject;
end;
$$;

create function public.bloom_add_study_assessments(p_subject uuid, p_entries jsonb, p_operation uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_payload jsonb := jsonb_build_array(p_subject, p_entries);
  v_existing bloom_private.study_workspace_operations%rowtype;
  v_result jsonb;
begin
  if p_operation is null or octet_length(p_entries::text) > 64000 then raise exception 'Check the assessment batch'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-study-workspace:' || v_profile || ':' || p_operation, 0));
  select * into v_existing from bloom_private.study_workspace_operations where profile_id = v_profile and operation_id = p_operation;
  if found then
    if v_existing.payload is distinct from v_payload then raise exception 'Operation was already used'; end if;
    return v_existing.result;
  end if;
  perform 1 from public.bloom_growth_items where id = p_subject and profile_id = v_profile and module_id = 'study'
    and item_type = 'subject' and state = 'active' for share;
  if not found then raise exception 'Choose an active subject' using errcode = '42501'; end if;
  v_result := bloom_private.insert_study_assessments(v_profile, p_subject, p_entries);
  insert into bloom_private.study_workspace_operations values (v_profile, p_operation, v_payload, v_result);
  return v_result;
end;
$$;

create function public.bloom_save_study_topic(
  p_subject uuid, p_id uuid, p_revision bigint, p_title text, p_description text
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_id uuid;
begin
  perform 1 from public.bloom_growth_items where id = p_subject and profile_id = v_profile and module_id = 'study'
    and item_type = 'subject' and state = 'active' for share;
  if not found then raise exception 'Choose an active subject' using errcode = '42501'; end if;
  if p_id is null or p_revision is null then raise exception 'Check the topic'; end if;
  if p_revision = 0 then
    insert into public.bloom_study_topics(id, profile_id, subject_id, title, description)
      values (p_id, v_profile, p_subject, trim(p_title), p_description)
      on conflict (id) do nothing returning id into v_id;
    if v_id is null then
      select id into v_id from public.bloom_study_topics where id = p_id and profile_id = v_profile
        and subject_id = p_subject and title = trim(p_title) and description = p_description;
    end if;
  else
    update public.bloom_study_topics set title = trim(p_title), description = p_description, revision = revision + 1
      where id = p_id and profile_id = v_profile and subject_id = p_subject and revision = p_revision
      returning id into v_id;
  end if;
  if v_id is null then raise exception 'This topic changed on another device. Refresh and try again.' using errcode = '40001'; end if;
  return v_id;
end;
$$;

revoke all on function public.bloom_save_study_subject(uuid,bigint,text,text,integer,jsonb,jsonb,uuid),
  public.bloom_add_study_assessments(uuid,jsonb,uuid), public.bloom_save_study_topic(uuid,uuid,bigint,text,text)
  from public, anon, authenticated;
grant execute on function public.bloom_save_study_subject(uuid,bigint,text,text,integer,jsonb,jsonb,uuid),
  public.bloom_add_study_assessments(uuid,jsonb,uuid), public.bloom_save_study_topic(uuid,uuid,bigint,text,text)
  to authenticated;

commit;
