begin;

create index bloom_growth_sessions_study_completed_at_idx
  on public.bloom_growth_sessions (profile_id, completed_at)
  include (item_id, duration_seconds)
  where module_id = 'study' and status = 'completed';

create index bloom_growth_reward_events_study_created_at_idx
  on public.bloom_growth_reward_events (profile_id, created_at)
  include (status, awarded_minutes)
  where module_id = 'study';

create index bloom_growth_reward_pending_queue_idx
  on public.bloom_growth_reward_events (profile_id, module_id, created_at, id)
  include (source_type, source_id, requested_minutes, awarded_minutes)
  where status = 'pending';

create function public.bloom_study_progress_summary()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_now timestamptz := statement_timestamp();
  v_today date;
  v_week_start date;
  v_time_zone text;
  v_today_start timestamptz;
  v_tomorrow_start timestamptz;
  v_week_start_at timestamptz;
  v_today_seconds bigint := 0;
  v_today_sessions bigint := 0;
  v_today_subject_count bigint := 0;
  v_week_seconds bigint := 0;
  v_week_sessions bigint := 0;
  v_week_subject_count bigint := 0;
  v_week_rewarded_minutes numeric := 0;
  v_week_pending_rewards bigint := 0;
  v_all_time_sessions bigint := 0;
  v_today_activities jsonb := '[]'::jsonb;
begin
  select coalesce(nullif(s.credit_timezone, ''), 'UTC') into v_time_zone
  from public.bloom_settings s where s.user_id = v_profile;
  v_time_zone := coalesce(v_time_zone, 'UTC');

  v_today := (v_now at time zone v_time_zone)::date;
  v_week_start := v_today - extract(dow from v_today)::integer;
  v_today_start := v_today::timestamp at time zone v_time_zone;
  v_tomorrow_start := (v_today + 1)::timestamp at time zone v_time_zone;
  v_week_start_at := v_week_start::timestamp at time zone v_time_zone;

  with recursive scoped_sessions as (
    select s.id, s.item_id, s.duration_seconds, s.completed_at
    from public.bloom_growth_sessions s
    where s.profile_id = v_profile and s.module_id = 'study' and s.status = 'completed'
      and s.completed_at >= v_week_start_at and s.completed_at < v_tomorrow_start
  ), item_ancestry(session_id, item_id, parent_id, item_type, path) as (
    select s.id, i.id, i.parent_id, i.item_type, array[i.id]
    from scoped_sessions s
    join public.bloom_growth_items i on i.id = s.item_id and i.profile_id = v_profile
    union all
    select a.session_id, parent.id, parent.parent_id, parent.item_type, a.path || parent.id
    from item_ancestry a
    join public.bloom_growth_items parent on parent.id = a.parent_id and parent.profile_id = v_profile
    where a.item_type <> 'subject' and not parent.id = any(a.path)
  ), subject_roots as (
    select session_id, min(item_id::text)::uuid as subject_id
    from item_ancestry where item_type = 'subject'
    group by session_id
  )
  select
    coalesce(sum(s.duration_seconds) filter (where s.completed_at >= v_today_start), 0)::bigint,
    count(*) filter (where s.completed_at >= v_today_start)::bigint,
    count(distinct coalesce(root.subject_id, s.item_id))
      filter (where s.completed_at >= v_today_start)::bigint,
    coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'item_id', s.item_id,
      'duration_seconds', s.duration_seconds, 'completed_at', s.completed_at)
      order by s.completed_at desc) filter (where s.completed_at >= v_today_start), '[]'::jsonb),
    coalesce(sum(s.duration_seconds), 0)::bigint,
    count(*)::bigint,
    count(distinct coalesce(root.subject_id, s.item_id))::bigint
  into v_today_seconds, v_today_sessions, v_today_subject_count, v_today_activities,
    v_week_seconds, v_week_sessions, v_week_subject_count
  from scoped_sessions s
  left join subject_roots root on root.session_id = s.id;

  select count(*)::bigint into v_all_time_sessions
  from public.bloom_growth_sessions s
  where s.profile_id = v_profile and s.module_id = 'study' and s.status = 'completed';

  select
    coalesce(sum(e.awarded_minutes) filter (where e.status = 'awarded'), 0),
    count(*) filter (where e.status = 'pending')::bigint
  into v_week_rewarded_minutes, v_week_pending_rewards
  from public.bloom_growth_reward_events e
  where e.profile_id = v_profile and e.module_id = 'study'
    and e.created_at >= v_week_start_at and e.created_at < v_tomorrow_start;

  return jsonb_build_object(
    'today_key', v_today,
    'week_start_key', v_week_start,
    'time_zone', v_time_zone,
    'today_seconds', v_today_seconds,
    'today_sessions', v_today_sessions,
    'today_subject_count', v_today_subject_count,
    'today_activities', v_today_activities,
    'week_seconds', v_week_seconds,
    'week_sessions', v_week_sessions,
    'week_subject_count', v_week_subject_count,
    'all_time_sessions', v_all_time_sessions,
    'week_rewarded_minutes', v_week_rewarded_minutes,
    'week_pending_rewards', v_week_pending_rewards
  );
end;
$$;

revoke all on function public.bloom_study_progress_summary() from public, anon;
grant execute on function public.bloom_study_progress_summary() to authenticated;

commit;
