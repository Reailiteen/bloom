begin;

create table public.bloom_study_plan_proposals (
  id uuid primary key,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  kind text not null check (kind in ('daily','weekly')),
  status text not null default 'draft' check (status in ('draft','approved','rejected')),
  revision bigint not null check (revision > 0),
  updated_at timestamptz not null default clock_timestamp(),
  approved_at timestamptz
);
create table public.bloom_study_plan_revisions (
  proposal_id uuid not null references public.bloom_study_plan_proposals(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  revision bigint not null,
  base_schedule_revision bigint not null,
  entries jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(proposal_id,revision)
);
alter table public.bloom_study_plan_proposals enable row level security;
alter table public.bloom_study_plan_revisions enable row level security;
revoke all on public.bloom_study_plan_proposals, public.bloom_study_plan_revisions from public, anon, authenticated;
grant select on public.bloom_study_plan_proposals, public.bloom_study_plan_revisions to authenticated;
create policy study_proposals_owner on public.bloom_study_plan_proposals for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id,'study'));
create policy study_plan_revisions_owner on public.bloom_study_plan_revisions for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id,'study'));

create function bloom_private.validate_study_proposal(p_profile uuid,p_kind text,p_entries jsonb)
returns void language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare
  v_now timestamptz := statement_timestamp();
  v_today date;
begin
  select (v_now at time zone coalesce((select credit_timezone from public.bloom_settings where user_id = p_profile),'UTC'))::date into v_today;
  if p_kind is null or p_kind not in ('daily','weekly') or jsonb_typeof(p_entries) is distinct from 'array'
    or jsonb_array_length(p_entries) not between 1 and 14 or octet_length(p_entries::text) > 14000 then
    raise exception 'Add between 1 and 14 study blocks';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_entries) e(subject_id uuid,date date,minutes integer,title text,reason text)
    where e.date is null or e.date not between v_today and v_today + case when p_kind = 'daily' then 0 else 6 end
      or e.minutes is null or e.minutes not between 1 and 240 or e.title is null or length(trim(e.title)) not between 1 and 120
      or length(coalesce(e.reason,'')) > 300
      or (e.subject_id is not null and not exists (select 1 from public.bloom_growth_items i where
        i.id = e.subject_id and i.profile_id = p_profile and i.module_id = 'study' and i.item_type = 'subject' and i.state = 'active')))
    or exists (select 1 from jsonb_to_recordset(p_entries) e(date date,minutes integer)
      group by date having sum(minutes) > 1440) then
    raise exception 'Check the dates, durations, and subjects in this proposal';
  end if;
end;
$$;
revoke all on function bloom_private.validate_study_proposal(uuid,text,jsonb) from public, anon, authenticated;

create function public.bloom_save_study_proposal(p_id uuid,p_revision bigint,p_kind text,p_entries jsonb)
returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_proposal public.bloom_study_plan_proposals%rowtype;
  v_schedule bigint;
begin
  if p_id is null or p_revision is null or p_revision < 0 then raise exception 'Check the plan revision'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-study-proposal:' || p_id,0));
  select * into v_proposal from public.bloom_study_plan_proposals where id = p_id and profile_id = v_profile for update;
  if found then
    if v_proposal.revision = p_revision + 1 and v_proposal.kind = p_kind and v_proposal.status = 'draft' and exists (
      select 1 from public.bloom_study_plan_revisions where proposal_id = p_id and revision = v_proposal.revision and entries = p_entries
    ) then return v_proposal.revision; end if;
    if (v_proposal.revision,v_proposal.kind,v_proposal.status) is distinct from (p_revision,p_kind,'draft') then
      raise exception 'This proposal changed on another device. Refresh and try again.' using errcode = '40001';
    end if;
  elsif p_revision <> 0 then raise exception 'Proposal unavailable' using errcode = '42501'; end if;
  perform bloom_private.validate_study_proposal(v_profile,p_kind,p_entries);
  select bloom_private.get_study_plan_revision() into v_schedule;
  if p_revision = 0 then
    insert into public.bloom_study_plan_proposals(id,profile_id,kind,revision) values (p_id,v_profile,p_kind,1);
  else
    update public.bloom_study_plan_proposals set revision = p_revision + 1, updated_at = clock_timestamp() where id = p_id;
  end if;
  insert into public.bloom_study_plan_revisions(proposal_id,profile_id,revision,base_schedule_revision,entries)
    values (p_id,v_profile,p_revision + 1,v_schedule,p_entries);
  return p_revision + 1;
end;
$$;

create function public.bloom_review_study_proposal(p_id uuid,p_revision bigint,p_approve boolean)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_proposal public.bloom_study_plan_proposals%rowtype;
  v_revision public.bloom_study_plan_revisions%rowtype;
  v_schedule bigint;
  v_status text := case when p_approve then 'approved' else 'rejected' end;
begin
  if p_approve is null then raise exception 'Choose whether to approve this proposal'; end if;
  select * into v_proposal from public.bloom_study_plan_proposals where id = p_id and profile_id = v_profile for update;
  if not found then raise exception 'Proposal unavailable' using errcode = '42501'; end if;
  if v_proposal.revision = p_revision and v_proposal.status = v_status then return; end if;
  if v_proposal.revision is distinct from p_revision or v_proposal.status <> 'draft' then
    raise exception 'This proposal changed on another device. Review the latest revision.' using errcode = '40001';
  end if;
  if p_approve then
    select * into strict v_revision from public.bloom_study_plan_revisions where proposal_id = p_id and revision = p_revision;
    insert into public.bloom_study_plan_state(profile_id) values(v_profile) on conflict do nothing;
    select revision into v_schedule from public.bloom_study_plan_state where profile_id = v_profile for update;
    if v_revision.base_schedule_revision <> v_schedule then
      raise exception 'The recurring schedule changed. Save and review this draft again.' using errcode = '40001';
    end if;
    perform bloom_private.validate_study_proposal(v_profile,v_proposal.kind,v_revision.entries);
  end if;
  update public.bloom_study_plan_proposals set status = v_status, updated_at = clock_timestamp(),
    approved_at = case when p_approve then clock_timestamp() end where id = p_id;
end;
$$;
revoke all on function public.bloom_save_study_proposal(uuid,bigint,text,jsonb), public.bloom_review_study_proposal(uuid,bigint,boolean)
  from public, anon, authenticated;
grant execute on function public.bloom_save_study_proposal(uuid,bigint,text,jsonb), public.bloom_review_study_proposal(uuid,bigint,boolean)
  to authenticated;

do $$
declare v_export text := pg_get_functiondef('bloom_private.export_my_account_data(uuid,uuid)'::regprocedure);
begin
  execute replace(v_export, '''study_tutor_messages'',', '
    ''study_plan_proposals'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_plan_proposals t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_plan_revisions'', coalesce((select jsonb_agg(to_jsonb(t)) from public.bloom_study_plan_revisions t where t.profile_id = p_profile_id), ''[]''::jsonb),
    ''study_tutor_messages'',');
end;
$$;

commit;
