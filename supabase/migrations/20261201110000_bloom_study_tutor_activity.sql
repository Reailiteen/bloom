begin;

create table bloom_private.study_tutoring_activities (
  session_id uuid primary key references public.bloom_growth_sessions(id) on delete cascade,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  conversation_id uuid references public.bloom_study_conversations(id) on delete set null,
  exchanges integer not null default 0,
  provider_request uuid
);
revoke all on bloom_private.study_tutoring_activities from public,anon,authenticated;

create function public.bloom_get_study_tutoring()
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select bloom_private.study_activity_state(s) || jsonb_build_object('conversationId',t.conversation_id,
    'exchanges',t.exchanges,'providerWaiting',t.provider_request is not null)
  from public.bloom_growth_sessions s join bloom_private.study_tutoring_activities t on t.session_id=s.id
  where s.profile_id=bloom_private.study_workspace_profile() and s.status='in_progress';
$$;

create function public.bloom_start_study_tutoring(p_conversation uuid,p_device uuid,p_name text,p_operation uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_conversation public.bloom_study_conversations%rowtype;
  v_existing public.bloom_growth_sessions%rowtype;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
begin
  if p_conversation is null or p_device is null or p_operation is null or length(trim(coalesce(p_name,''))) not between 1 and 80
    then raise exception 'Choose a Study conversation and device'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-ai:' || v_profile,0));
  select * into v_existing from public.bloom_growth_sessions where profile_id=v_profile and request_id=p_operation;
  if found then
    if v_existing.study_activity_kind is distinct from 'tutor' or v_existing.source_device_id<>p_device
      or not exists (select 1 from bloom_private.study_tutoring_activities where session_id=v_existing.id and conversation_id=p_conversation)
      then raise exception 'Request already used for another activity'; end if;
    return v_existing.id;
  end if;
  if not exists (select 1 from public.bloom_growth_ai_settings p where profile_id=v_profile and module_id='study'
    and sharing_consent and ((not bloom_private.is_child_profile(v_profile) and adult_attested)
      or (bloom_private.is_child_profile(v_profile) and parent_enabled and parent_sharing_consent and minor_eligible_attested)))
    then raise exception 'Study tutor consent and eligibility are required' using errcode='42501'; end if;
  select * into v_conversation from public.bloom_study_conversations where id=p_conversation and profile_id=v_profile for share;
  if not found then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  insert into public.bloom_growth_sessions(profile_id,module_id,item_id,source_device_id,source_device_name,request_id,
    started_at,study_activity_kind,study_limit_minutes,study_active_since)
  values(v_profile,'study',v_conversation.item_id,p_device,trim(p_name),p_operation,v_now,'tutor',120,v_now) returning id into v_id;
  insert into bloom_private.study_tutoring_activities(session_id,profile_id,conversation_id) values(v_id,v_profile,p_conversation);
  return v_id;
exception when unique_violation then
  raise exception 'Resume or finish the active Study activity first' using errcode='23505';
end;
$$;

create function bloom_private.capture_study_tutor_time()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_session public.bloom_growth_sessions%rowtype;
  v_tutor bloom_private.study_tutoring_activities%rowtype;
  v_now timestamptz := clock_timestamp();
  v_until timestamptz;
  v_remaining numeric;
begin
  if new.request_kind <> 'study_tutor' or new.conversation_id is null then return new; end if;
  select s.* into v_session from public.bloom_growth_sessions s join bloom_private.study_tutoring_activities t on t.session_id=s.id
    where s.profile_id=new.profile_id and s.status='in_progress' and t.conversation_id=new.conversation_id for update of s;
  if not found then return new; end if;
  select * into v_tutor from bloom_private.study_tutoring_activities where session_id=v_session.id;
  if tg_op='INSERT' and new.status='pending' and v_tutor.provider_request is null then
    v_remaining := v_session.study_limit_minutes * 60 - bloom_private.study_interval_seconds(v_session.study_active_intervals);
    if v_session.study_active_since is not null and v_remaining > 0 then
      v_until := least(v_now,v_session.study_active_since + make_interval(secs=>least(120,v_remaining)::double precision));
      if v_until > v_session.study_active_since then
        v_session.study_active_intervals := v_session.study_active_intervals
          + tstzmultirange(tstzrange(v_session.study_active_since,v_until,'[)'));
      end if;
    end if;
    update public.bloom_growth_sessions set study_active_since=null,study_active_intervals=v_session.study_active_intervals,
      study_revision=study_revision+1 where id=v_session.id;
    update bloom_private.study_tutoring_activities set provider_request=new.id where session_id=v_session.id;
  elsif tg_op='UPDATE' and old.status='pending' and new.status in ('completed','failed') and v_tutor.provider_request=new.id then
    update public.bloom_growth_sessions set study_active_since=v_now,study_revision=study_revision+1 where id=v_session.id;
    update bloom_private.study_tutoring_activities set provider_request=null,exchanges=exchanges+(new.status='completed')::integer where session_id=v_session.id;
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.capture_study_tutor_time() from public,anon,authenticated;
create trigger bloom_capture_study_tutor_time after insert or update of status on bloom_private.growth_ai_requests
  for each row execute function bloom_private.capture_study_tutor_time();

create function public.bloom_finish_study_tutoring(p_session uuid,p_revision bigint,p_cancel boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_session public.bloom_growth_sessions%rowtype;
  v_tutor bloom_private.study_tutoring_activities%rowtype;
  v_now timestamptz;
  v_until timestamptz;
  v_remaining numeric;
  v_eligible integer;
begin
  if p_cancel is null then raise exception 'Choose a tutoring action'; end if;
  select * into v_session from public.bloom_growth_sessions where id=p_session and profile_id=v_profile and study_activity_kind='tutor' for update;
  if not found then raise exception 'Tutoring activity unavailable' using errcode='42501'; end if;
  if (v_session.status='completed' and not p_cancel) or (v_session.status='cancelled' and p_cancel) then return bloom_private.study_activity_state(v_session); end if;
  if v_session.status<>'in_progress' or v_session.study_revision is distinct from p_revision then
    raise exception 'This activity changed on another device. Refresh and try again.' using errcode='40001';
  end if;
  select * into strict v_tutor from bloom_private.study_tutoring_activities where session_id=p_session;
  if not p_cancel then
    if v_tutor.exchanges < 1 then raise exception 'Complete a tutor exchange before finishing'; end if;
    v_now := clock_timestamp();
    v_remaining := v_session.study_limit_minutes * 60 - bloom_private.study_interval_seconds(v_session.study_active_intervals);
    if v_session.study_active_since is not null and v_remaining > 0 then
      v_until := least(v_now,v_session.study_active_since + make_interval(secs=>least(120,v_remaining)::double precision));
      if v_until > v_session.study_active_since then
        v_session.study_active_intervals := v_session.study_active_intervals + tstzmultirange(tstzrange(v_session.study_active_since,v_until,'[)'));
      end if;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('bloom-credit-earn:' || v_profile,0));
    v_eligible := bloom_private.study_nonoverlapping_seconds(v_profile,v_session.study_active_intervals,v_now);
  end if;
  update public.bloom_growth_sessions set status=case when p_cancel then 'cancelled' else 'completed' end,
    study_revision=study_revision+1,study_active_since=null,study_active_intervals=v_session.study_active_intervals,
    study_eligible_seconds=v_eligible,completed_at=v_now,
    duration_seconds=case when not p_cancel then floor(bloom_private.study_interval_seconds(v_session.study_active_intervals))::integer end
    where id=p_session returning * into v_session;
  return bloom_private.study_activity_state(v_session);
end;
$$;
revoke all on function public.bloom_get_study_tutoring(),public.bloom_start_study_tutoring(uuid,uuid,text,uuid),
  public.bloom_finish_study_tutoring(uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.bloom_get_study_tutoring(),public.bloom_start_study_tutoring(uuid,uuid,text,uuid),
  public.bloom_finish_study_tutoring(uuid,bigint,boolean) to authenticated;

commit;
