begin;

create table public.bloom_study_exam_specs (
  conversation_id uuid primary key references public.bloom_study_conversations(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  revision bigint not null check (revision > 0),
  specification jsonb not null check (jsonb_typeof(specification) = 'object' and octet_length(specification::text) <= 2200),
  request_id uuid,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bloom_study_exam_specs enable row level security;
revoke all on public.bloom_study_exam_specs from public, anon, authenticated;
grant select on public.bloom_study_exam_specs to authenticated;
create policy study_exam_specs_owner on public.bloom_study_exam_specs for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id,'study'));

create function public.bloom_save_study_exam_spec(p_conversation uuid,p_revision bigint,p_specification jsonb)
returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_spec public.bloom_study_exam_specs%rowtype;
begin
  if p_revision is null or p_revision < 0 or jsonb_typeof(p_specification) is distinct from 'object'
    or octet_length(p_specification::text) > 2200 or length(coalesce(p_specification->>'title','')) not between 1 and 120
    or length(coalesce(p_specification->>'scope','')) not between 1 and 600
    or length(coalesce(p_specification->>'level','')) not between 1 and 120
    or coalesce(p_specification->>'difficulty','') not in ('gentle','steady','challenge')
    or coalesce(p_specification->>'minutes','') !~ '^(3[0-9]|[4-9][0-9]|1[0-9]{2}|2[0-3][0-9]|240)$'
    or coalesce(p_specification->>'count','') !~ '^([1-9]|1[0-2])$'
    or coalesce(p_specification->>'marks','') !~ '^[1-9][0-9]{0,2}$'
    or (p_specification->>'marks')::integer not between (p_specification->>'count')::integer
      and (p_specification->>'count')::integer * 100 then raise exception 'Check the exam scope, duration, questions, and marks'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-ai:' || v_profile, 0));
  if not exists (select 1 from public.bloom_study_conversations where id=p_conversation and profile_id=v_profile) then
    raise exception 'Exam planning conversation unavailable' using errcode = '42501';
  end if;
  select * into v_spec from public.bloom_study_exam_specs where conversation_id=p_conversation and profile_id=v_profile for update;
  if found then
    if v_spec.revision = p_revision + 1 and v_spec.specification = p_specification then return v_spec.revision; end if;
    if v_spec.revision <> p_revision then raise exception 'This exam specification changed on another device.' using errcode = '40001'; end if;
    update public.bloom_study_exam_specs set revision=revision+1,specification=p_specification,request_id=null,updated_at=clock_timestamp()
      where conversation_id=p_conversation returning revision into v_spec.revision;
  elsif p_revision = 0 then
    insert into public.bloom_study_exam_specs(conversation_id,profile_id,revision,specification)
      values(p_conversation,v_profile,1,p_specification) returning revision into v_spec.revision;
  else raise exception 'Exam specification unavailable' using errcode = '42501'; end if;
  return v_spec.revision;
end;
$$;

create function public.bloom_confirm_study_exam_spec(p_conversation uuid,p_revision bigint)
returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_spec public.bloom_study_exam_specs%rowtype;
begin
  select * into v_spec from public.bloom_study_exam_specs where conversation_id=p_conversation and profile_id=v_profile
    and revision=p_revision for update;
  if not found then raise exception 'Review the latest exam specification before generating.' using errcode = '40001'; end if;
  if v_spec.request_id is null or exists (select 1 from bloom_private.growth_ai_requests where id=v_spec.request_id
    and profile_id=v_profile and status='failed') then
    update public.bloom_study_exam_specs set request_id=gen_random_uuid() where conversation_id=p_conversation returning request_id into v_spec.request_id;
  end if;
  return v_spec.request_id;
end;
$$;

create function public.bloom_read_confirmed_exam_spec(p_conversation uuid,p_request uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select specification from public.bloom_study_exam_specs where conversation_id=p_conversation and request_id=p_request
    and profile_id=bloom_private.study_workspace_profile();
$$;

revoke all on function public.bloom_save_study_exam_spec(uuid,bigint,jsonb), public.bloom_confirm_study_exam_spec(uuid,bigint),
  public.bloom_read_confirmed_exam_spec(uuid,uuid) from public, anon, authenticated;
grant execute on function public.bloom_save_study_exam_spec(uuid,bigint,jsonb), public.bloom_confirm_study_exam_spec(uuid,bigint),
  public.bloom_read_confirmed_exam_spec(uuid,uuid) to authenticated;

do $$
declare v_export text := pg_get_functiondef('bloom_private.export_my_account_data(uuid,uuid)'::regprocedure);
begin
  execute replace(v_export, '''study_tutor_messages'',', '
    ''study_exam_specifications'', coalesce((select jsonb_agg(to_jsonb(t)-''request_id'') from public.bloom_study_exam_specs t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_tutor_messages'',');
end;
$$;

commit;
