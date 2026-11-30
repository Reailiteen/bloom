begin;

create or replace function bloom_private.export_my_account_data(p_profile_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_storage_paths text[];
  v_payload jsonb;
begin
  if p_profile_id is null or p_user_id is null or not exists (
    select 1 from public.bloom_profile_accounts a
    where a.user_id = p_user_id and a.profile_id = p_profile_id
  ) then
    raise exception 'Account ownership verification failed' using errcode = '42501';
  end if;

  select coalesce(array_agg(d.storage_path order by d.created_at desc), '{}'::text[])
  into v_storage_paths
  from public.bloom_growth_documents d
  where d.profile_id = p_profile_id and d.status = 'ready';

  v_payload := jsonb_build_object(
    'profile_id', p_profile_id,
    'exported_at', clock_timestamp(),
    'storage_paths', to_jsonb(v_storage_paths),
    'data', jsonb_build_object(
      'profile', (select to_jsonb(p) from public.bloom_profiles p where p.id = p_profile_id),
      'settings', (select to_jsonb(s) from public.bloom_settings s where s.user_id = p_profile_id),
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', bs.id, 'status', bs.status, 'billing_provider', bs.billing_provider,
        'current_period_start', bs.current_period_start, 'current_period_end', bs.current_period_end,
        'cancel_at_period_end', bs.cancel_at_period_end
      ) order by bs.created_at desc) from public.bloom_subscriptions bs where bs.payer_user_id = p_profile_id), '[]'::jsonb),
      'workout_plans', coalesce((select jsonb_agg(to_jsonb(wp) order by wp.created_at desc) from public.bloom_workout_plans wp where wp.user_id = p_profile_id), '[]'::jsonb),
      'workout_plan_exercises', coalesce((select jsonb_agg(to_jsonb(pe) order by pe.plan_id, pe.position)
        from public.bloom_plan_exercises pe join public.bloom_workout_plans wp on wp.id = pe.plan_id where wp.user_id = p_profile_id), '[]'::jsonb),
      'workout_sessions', coalesce((select jsonb_agg(to_jsonb(ws) order by ws.started_at desc) from public.bloom_workout_sessions ws where ws.user_id = p_profile_id), '[]'::jsonb),
      'credit_ledger', coalesce((select jsonb_agg(to_jsonb(cl) order by cl.created_at desc) from public.bloom_credit_ledger cl where cl.user_id = p_profile_id or cl.usage_profile_id = p_profile_id), '[]'::jsonb),
      'credit_sessions', coalesce((select jsonb_agg(to_jsonb(cs) order by cs.started_at desc) from public.bloom_credit_sessions cs where cs.user_id = p_user_id), '[]'::jsonb),
      'usage_sessions', coalesce((select jsonb_agg(to_jsonb(us) order by us.started_at desc) from public.bloom_usage_sessions us where us.user_id = p_user_id), '[]'::jsonb),
      'devices', coalesce((select jsonb_agg(to_jsonb(dv) order by dv.last_seen_at desc) from public.bloom_devices dv where dv.profile_id = p_profile_id and dv.removed_at is null), '[]'::jsonb),
      'blocking_rules', coalesce((select jsonb_agg(to_jsonb(br) order by br.created_at) from public.bloom_blocking_rules br where br.user_id = p_profile_id), '[]'::jsonb),
      'website_rules', coalesce((select jsonb_agg(to_jsonb(wr) order by wr.created_at) from public.bloom_website_rules wr where wr.user_id = p_profile_id), '[]'::jsonb),
      'growth_items', coalesce((select jsonb_agg(to_jsonb(gi) order by gi.created_at desc) from public.bloom_growth_items gi where gi.profile_id = p_profile_id), '[]'::jsonb),
      'growth_sessions', coalesce((select jsonb_agg(to_jsonb(gs) order by gs.started_at desc) from public.bloom_growth_sessions gs where gs.profile_id = p_profile_id), '[]'::jsonb),
      'task_focus_sessions', coalesce((select jsonb_agg(to_jsonb(tfs) order by tfs.started_at desc) from public.bloom_task_focus_sessions tfs where tfs.profile_id = p_profile_id), '[]'::jsonb),
      'growth_records', coalesce((select jsonb_agg(to_jsonb(gr) order by gr.created_at desc) from public.bloom_growth_records gr where gr.profile_id = p_profile_id), '[]'::jsonb),
      'growth_record_attachments', coalesce((select jsonb_agg(to_jsonb(gra) order by gra.created_at desc) from public.bloom_growth_record_attachments gra where gra.profile_id = p_profile_id), '[]'::jsonb),
      'growth_documents', coalesce((select jsonb_agg(to_jsonb(gd) order by gd.created_at desc) from public.bloom_growth_documents gd where gd.profile_id = p_profile_id), '[]'::jsonb),
      'growth_reward_rules', coalesce((select jsonb_agg(to_jsonb(grr) order by grr.module_id) from public.bloom_growth_reward_rules grr where grr.profile_id = p_profile_id), '[]'::jsonb),
      'growth_reward_events', coalesce((select jsonb_agg(to_jsonb(gre) order by gre.created_at desc) from public.bloom_growth_reward_events gre where gre.profile_id = p_profile_id), '[]'::jsonb),
      'study_plan_slots', coalesce((select jsonb_agg(to_jsonb(sps) order by sps.day_of_week, sps.item_id) from public.bloom_study_plan_slots sps where sps.profile_id = p_profile_id), '[]'::jsonb),
      'study_plan_changes', coalesce((select jsonb_agg(to_jsonb(spc) order by spc.original_date desc) from public.bloom_study_plan_changes spc where spc.profile_id = p_profile_id), '[]'::jsonb),
      'weekly_pillar_goals', coalesce((select jsonb_agg(to_jsonb(wpg) order by wpg.module_id) from public.bloom_weekly_pillar_goals wpg where wpg.profile_id = p_profile_id), '[]'::jsonb),
      'growth_ai_settings', coalesce((select jsonb_agg(to_jsonb(gas) order by gas.module_id) from public.bloom_growth_ai_settings gas where gas.profile_id = p_profile_id), '[]'::jsonb),
      'growth_memory', (select to_jsonb(gm) from public.bloom_growth_memory gm where gm.profile_id = p_profile_id),
      'coach_settings', (select to_jsonb(cs) from public.bloom_coach_settings cs where cs.profile_id = p_profile_id),
      'coach_messages', coalesce((select jsonb_agg(to_jsonb(cm) order by cm.created_at) from public.bloom_coach_messages cm where cm.profile_id = p_profile_id), '[]'::jsonb),
      'coach_proposals', coalesce((select jsonb_agg(to_jsonb(cp) order by cp.created_at desc) from public.bloom_coach_proposals cp where cp.profile_id = p_profile_id), '[]'::jsonb),
      'study_tutor_messages', coalesce((select jsonb_agg(to_jsonb(tm) order by tm.created_at desc) from public.bloom_study_tutor_messages tm where tm.profile_id = p_profile_id), '[]'::jsonb),
      'document_help_answers', coalesce((select jsonb_agg(to_jsonb(da) order by da.created_at desc) from public.bloom_document_help_answers da where da.profile_id = p_profile_id), '[]'::jsonb),
      'competition_participation', coalesce((select jsonb_agg(to_jsonb(cp) order by cp.requested_at desc) from public.bloom_competition_participants cp where cp.profile_id = p_profile_id), '[]'::jsonb),
      'competition_invites', coalesce((select jsonb_agg(to_jsonb(ci) order by ci.created_at desc) from public.bloom_competition_friend_invites ci where ci.invitee_id = p_profile_id), '[]'::jsonb),
      'competition_badges', coalesce((select jsonb_agg(to_jsonb(cb) order by cb.awarded_at desc) from public.bloom_competition_badges cb where cb.profile_id = p_profile_id), '[]'::jsonb)
    )
  );

  insert into public.bloom_account_export_requests(profile_id, requested_by_user_id, status, file_count)
  values (p_profile_id, p_user_id, 'completed', coalesce(cardinality(v_storage_paths), 0));
  return v_payload;
end;
$$;

commit;
