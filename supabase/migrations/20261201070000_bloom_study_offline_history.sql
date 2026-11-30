begin;

create function public.bloom_sync_independent_study_history(
  p_activity uuid,p_subject uuid,p_device uuid,p_device_name text,p_started timestamptz,p_completed timestamptz,p_duration integer
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_subject uuid := p_subject;
  v_previous public.bloom_growth_sessions%rowtype;
  v_result uuid;
begin
  if p_activity is null or p_device is null or length(trim(coalesce(p_device_name,''))) not between 1 and 80
    or p_started is null or p_completed is null or p_completed < p_started
    or p_completed > clock_timestamp() + interval '5 minutes' or p_duration is null
    or p_duration not between 1 and 43200 or p_duration > extract(epoch from p_completed - p_started) + 5 then
    raise exception 'Check the offline Study duration';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-session:' || v_profile || ':' || p_activity,0));
  select * into v_previous from public.bloom_growth_sessions where profile_id=v_profile and request_id=p_activity;
  if found then
    if v_previous.study_activity_kind is distinct from 'independent' or not v_previous.offline_self_reported
      or (v_previous.source_device_id,v_previous.started_at,v_previous.completed_at,v_previous.duration_seconds)
        is distinct from (p_device,p_started,p_completed,p_duration) then raise exception 'Request already used for another activity'; end if;
    return v_previous.id;
  end if;
  if v_subject is not null and not exists (select 1 from public.bloom_growth_items where id=v_subject
    and profile_id=v_profile and module_id='study' and item_type='subject' and study_deleted_at is null) then v_subject := null; end if;
  insert into public.bloom_growth_sessions(profile_id,module_id,item_id,source_device_id,source_device_name,request_id,
    status,started_at,completed_at,duration_seconds,offline_self_reported,study_activity_kind,study_eligible_seconds)
  values(v_profile,'study',v_subject,p_device,trim(p_device_name),p_activity,'completed',p_started,p_completed,p_duration,true,'independent',0)
    returning id into v_result;
  return v_result;
end;
$$;
revoke all on function public.bloom_sync_independent_study_history(uuid,uuid,uuid,text,timestamptz,timestamptz,integer)
  from public,anon,authenticated;
grant execute on function public.bloom_sync_independent_study_history(uuid,uuid,uuid,text,timestamptz,timestamptz,integer) to authenticated;

-- Keep ordinary activity start billing guards. Replaying finished independent history does not start a credit activity.
do $$
declare v_guard text := pg_get_functiondef('bloom_private.billing_guard_new_activity()'::regprocedure);
begin
  execute replace(v_guard,'  if not exists (select 1 from bloom_private.billing_config',
    '  if tg_table_name = ''bloom_growth_sessions'' then
    if new.study_activity_kind = ''independent'' and new.offline_self_reported and new.status = ''completed'' then return new; end if;
  end if;
  if not exists (select 1 from bloom_private.billing_config');
end;
$$;

commit;
