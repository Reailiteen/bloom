begin;
insert into auth.users(id) values
  ('00000000-0000-0000-0000-000000000411'),
  ('00000000-0000-0000-0000-000000000412'),
  ('00000000-0000-0000-0000-000000000413'),
  ('00000000-0000-0000-0000-000000000414'),
  ('00000000-0000-0000-0000-000000000415'),
  ('00000000-0000-0000-0000-000000000416'),
  ('00000000-0000-0000-0000-000000000417'),
  ('00000000-0000-0000-0000-000000000418'),
  ('00000000-0000-0000-0000-000000000419');
insert into public.bloom_settings(user_id, credits_enabled) values
  ('00000000-0000-0000-0000-000000000411', true),
  ('00000000-0000-0000-0000-000000000412', true),
  ('00000000-0000-0000-0000-000000000413', true),
  ('00000000-0000-0000-0000-000000000414', true),
  ('00000000-0000-0000-0000-000000000415', true),
  ('00000000-0000-0000-0000-000000000416', false),
  ('00000000-0000-0000-0000-000000000417', true),
  ('00000000-0000-0000-0000-000000000418', true),
  ('00000000-0000-0000-0000-000000000419', true);
insert into bloom_private.competition_admins(user_id) values ('00000000-0000-0000-0000-000000000418');
insert into public.bloom_households(id, owner_user_id, name)
  values ('90000000-0000-0000-0000-000000000415', '00000000-0000-0000-0000-000000000414', 'Reward floor test family');
insert into public.bloom_household_members(household_id, user_id, role) values
  ('90000000-0000-0000-0000-000000000415', '00000000-0000-0000-0000-000000000414', 'parent'),
  ('90000000-0000-0000-0000-000000000415', '00000000-0000-0000-0000-000000000415', 'child');
insert into public.exercises(id, name, measurement_type, is_system) values
  ('10000000-0000-0000-0000-000000000411', 'Offer floor reps', 'reps_only', true);

do $$
declare
  v_task uuid;
  v_plan uuid;
  v_workout uuid;
  v_study jsonb;
  v_study_id uuid;
  v_low_rate_study uuid;
  v_reading uuid;
  v_read_session uuid;
  v_low_rate_session uuid;
  v_second_task uuid;
  v_offer_state jsonb;
  v_amount numeric;
  v_bonus numeric;
  v_spend_session uuid;
  v_reserved_ms bigint;
  v_event uuid;
  v_offline_task uuid;
  v_offline_session uuid;
  v_offline_completed_at timestamptz;
  v_focus_task uuid;
  v_focus_session uuid;
  v_child_task_one uuid;
  v_child_task_two uuid;
  v_child_event_one uuid;
  v_child_event_two uuid;
  v_award_one numeric;
  v_award_two numeric;
  v_over90_plan uuid;
  v_over90_one uuid;
  v_over90_two uuid;
begin
  if has_table_privilege('authenticated', 'bloom_private.credit_reward_offer', 'SELECT')
    or has_function_privilege('anon', 'public.bloom_set_credit_reward_offer(boolean)', 'EXECUTE') then
    raise exception 'The reward offer admin surface is too broadly granted';
  end if;

  -- Reset the singleton so this fixture remains repeatable after prior runs.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000418', true);
  perform public.bloom_set_credit_reward_offer(false);

  -- A normal reward recorded before activation stays normal after activation.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000412', true);
  begin
    perform public.bloom_set_credit_reward_offer(true);
    raise exception 'A non-admin enabled the offer';
  exception when insufficient_privilege then null;
  end;
  perform public.bloom_save_growth_reward_rules(auth.uid(), 'tasks', true, 5, 30, 120, 5, false);
  v_task := public.bloom_create_growth_item('tasks', 'task', 'Pre-activation task', '', null, null,
    '90000000-0000-0000-0000-000000000401');
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);
  select id into v_event from public.bloom_growth_reward_events where profile_id = auth.uid() and source_id = v_task;
  if (select awarded_minutes from public.bloom_growth_reward_events where id = v_event) <> 5
    or (select offer_eligible from public.bloom_growth_reward_events where id = v_event) then
    raise exception 'Pre-activation completion did not keep its normal award';
  end if;
  perform set_config('bloom.pre_activation_task', v_task::text, true);
  v_offline_task := public.bloom_create_growth_item('tasks', 'task', 'Queued offline task', '', null, null,
    '90000000-0000-0000-0000-000000000402');
  v_offline_completed_at := clock_timestamp();
  perform set_config('bloom.offline_task', v_offline_task::text, true);
  perform set_config('bloom.offline_completed_at', v_offline_completed_at::text, true);

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000418', true);
  v_offer_state := public.bloom_set_credit_reward_offer(true);
  if (v_offer_state->>'enabled')::boolean is not true or (v_offer_state->>'activated_at')::timestamptz is null
    or (public.bloom_get_credit_reward_offer()->>'activated_at')::timestamptz is distinct from (v_offer_state->>'activated_at')::timestamptz then
    raise exception 'Admin offer activation timestamp was not recorded and returned';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000412', true);
  v_task := current_setting('bloom.pre_activation_task')::uuid;
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"active","progress_percent":0}'::jsonb);
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);
  if (select count(*) from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) <> 1
    or (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) <> 5
    or (select offer_bonus_minutes from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) <> 0 then
    raise exception 'Retrying a reopened pre-activation task created a duplicate offer reward';
  end if;
  perform public.bloom_sync_offline_task_completion_v2('90000000-0000-0000-0000-000000000403',
    current_setting('bloom.offline_task')::uuid,
    (select revision from public.bloom_growth_items where id = current_setting('bloom.offline_task')::uuid),
    current_setting('bloom.offline_completed_at')::timestamptz);
  if (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid()
      and growth_source_id = current_setting('bloom.offline_task')::uuid) <> 90
    or (select offer_bonus_minutes from public.bloom_credit_ledger where user_id = auth.uid()
      and growth_source_id = current_setting('bloom.offline_task')::uuid) <> 85 then
    raise exception 'Offline Task accepted after activation did not receive its offer reward';
  end if;

  -- A qualifying Study session still receives the floor when its configured
  -- ordinary rate rounds below ledger precision.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000419', true);
  update public.bloom_settings set exercise_minutes_per_award = 10080, time_award_minutes = 0.01
    where user_id = auth.uid();
  v_study := public.bloom_start_independent_study(null, 'Low rate Study', 10,
    '90000000-0000-0000-0000-000000000429', 'Offer test device', '90000000-0000-0000-0000-000000000430');
  v_low_rate_session := (v_study->>'id')::uuid;
  update public.bloom_growth_sessions set study_active_since = clock_timestamp() - interval '10 minutes'
    where id = v_low_rate_session;
  perform public.bloom_transition_independent_study(v_low_rate_session,
    (select study_revision from public.bloom_growth_sessions where id = v_low_rate_session), 'finish',
    '90000000-0000-0000-0000-000000000431');
  if (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid()
      and growth_source_id = v_low_rate_session) <> 90 then
    raise exception 'A qualifying Study session lost the offer floor when its ordinary rate rounded to zero';
  end if;

  -- A default Personal profile earns a separate 90-minute entry per pillar,
  -- plus another 90 for a second task completion on the same day.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000411', true);
  v_plan := public.bloom_create_workout_plan('Reward floor workout',
    '[{"exercise_id":"10000000-0000-0000-0000-000000000411","sets":1,"target":1}]'::jsonb);
  select session_id into v_workout from public.bloom_start_workout(v_plan);
  perform public.bloom_complete_workout(v_workout,
    '[{"exercise_id":"10000000-0000-0000-0000-000000000411","sets_completed":1,"reps_completed":1}]'::jsonb);

  v_study := public.bloom_start_independent_study(null, 'Reward floor study', 10,
    '90000000-0000-0000-0000-000000000411', 'Offer test device', '90000000-0000-0000-0000-000000000411');
  v_study_id := (v_study->>'id')::uuid;
  update public.bloom_growth_sessions set study_active_since = clock_timestamp() - interval '10 minutes' where id = v_study_id;
  perform public.bloom_transition_independent_study(v_study_id,
    (select study_revision from public.bloom_growth_sessions where id = v_study_id), 'finish',
    '90000000-0000-0000-0000-000000000417');

  v_reading := public.bloom_create_growth_item('read', 'reading', 'Reward floor reading', '', null, null,
    '90000000-0000-0000-0000-000000000412');
  v_read_session := public.bloom_start_growth_session('read', v_reading,
    '90000000-0000-0000-0000-000000000413', 'Offer test device', '90000000-0000-0000-0000-000000000414');
  update public.bloom_growth_sessions set started_at = clock_timestamp() - interval '10 minutes' where id = v_read_session;
  perform public.bloom_finish_growth_session(v_read_session);

  -- Offline self-reported timers and Task Focus support sessions do not earn.
  v_offline_session := (public.bloom_sync_offline_growth_session('90000000-0000-0000-0000-000000000423',
    'read', v_reading, '90000000-0000-0000-0000-000000000424', 'Offline offer test device',
    clock_timestamp() - interval '10 minutes', clock_timestamp(), 600)->>'session_id')::uuid;
  if exists (select 1 from public.bloom_growth_reward_events where profile_id = auth.uid() and source_id = v_offline_session)
    or exists (select 1 from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_offline_session) then
    raise exception 'An offline self-reported timer earned an automatic reward';
  end if;

  v_focus_task := public.bloom_create_growth_item('tasks', 'task', 'Focus only task', '', null, null,
    '90000000-0000-0000-0000-000000000425');
  v_focus_session := public.bloom_start_task_focus(v_focus_task, '90000000-0000-0000-0000-000000000426');
  perform public.bloom_finish_task_focus(v_focus_session, false);
  if exists (select 1 from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_focus_task) then
    raise exception 'Ending a Task Focus session earned a Task reward';
  end if;

  v_task := public.bloom_create_growth_item('tasks', 'task', 'Reward floor task', '', null, null,
    '90000000-0000-0000-0000-000000000415');
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);

  if not exists (select 1 from public.bloom_growth_reward_events where profile_id = auth.uid()
    and module_id = 'study' and source_id = v_study_id) then
    raise exception 'Study did not generate a reward event; session %, activated at %',
      (select row_to_json(s)::text from public.bloom_growth_sessions s where id = v_study_id),
      v_offer_state->>'activated_at';
  end if;

  if (select sum(amount_minutes) from public.bloom_credit_ledger where user_id = auth.uid()
    and created_at >= (v_offer_state->>'activated_at')::timestamptz) <> 360 then
    raise exception 'Four default Personal pillar completions should add 360 minutes; got % (workout %, study %, read %, tasks %)',
      (select coalesce(sum(amount_minutes), 0) from public.bloom_credit_ledger where user_id = auth.uid()
        and created_at >= (v_offer_state->>'activated_at')::timestamptz),
      (select coalesce(sum(amount_minutes), 0) from public.bloom_credit_ledger where user_id = auth.uid() and workout_session_id is not null),
      (select coalesce(sum(amount_minutes), 0) from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'study'),
      (select coalesce(sum(amount_minutes), 0) from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'read'),
      (select coalesce(sum(amount_minutes), 0) from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'tasks');
  end if;
  if (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid() and workout_session_id = v_workout) <> 90
    or (select offer_bonus_minutes from public.bloom_credit_ledger where user_id = auth.uid() and workout_session_id = v_workout) <> 90
    or (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'study') <> 90
    or (select amount_minutes from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'read') <> 90
    or (select count(*) from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'tasks') <> 1
    or (select sum(amount_minutes) from public.bloom_credit_ledger where user_id = auth.uid() and growth_module_id = 'tasks') <> 90 then
    raise exception 'A qualifying pillar activity missed its 90-minute offer floor';
  end if;

  v_second_task := public.bloom_create_growth_item('tasks', 'task', 'Second reward floor task', '', null, null,
    '90000000-0000-0000-0000-000000000416');
  perform public.bloom_patch_growth_item(v_second_task,
    (select revision from public.bloom_growth_items where id = v_second_task), '{"state":"completed","progress_percent":100}'::jsonb);
  if (select sum(amount_minutes) from public.bloom_credit_ledger where user_id = auth.uid()
    and created_at >= (v_offer_state->>'activated_at')::timestamptz) <> 450
    or (select count(*) from public.bloom_credit_ledger where user_id = auth.uid() and offer_bonus_minutes > 0) <> 5 then
    raise exception 'The additional same-day completion should add another 90 minutes in its own ledger entry';
  end if;
  if public.bloom_credit_balance() <> 450
    or (select sum(amount_minutes) from public.bloom_credit_ledger where user_id = auth.uid() and entry_type = 'earned') <> 450 then
    raise exception 'Screen Time balance does not match the server-confirmed earned ledger';
  end if;
  select session_id, reserved_ms into v_spend_session, v_reserved_ms
    from public.bloom_start_usage_session('90000000-0000-0000-0000-000000000427',
      '90000000-0000-0000-0000-000000000428', 60000);
  if v_reserved_ms < 60000 or not exists (select 1 from public.bloom_usage_sessions where id = v_spend_session
    and user_id = auth.uid() and reserved_ms >= 60000) then
    raise exception 'The earned shared balance could not start the normal Screen Time spending flow';
  end if;

  -- Normal awards above the floor remain intact; only the floor bonus is
  -- excluded from the 120-minute ordinary account cap.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000417', true);
  update public.bloom_settings set reps_per_award = 1, rep_award_minutes = 100,
    weekly_earning_cap_minutes = 120 where user_id = auth.uid();
  v_over90_plan := public.bloom_create_workout_plan('Normal award above floor',
    '[{"exercise_id":"10000000-0000-0000-0000-000000000411","sets":1,"target":1}]'::jsonb);
  select session_id into v_over90_one from public.bloom_start_workout(v_over90_plan);
  perform public.bloom_complete_workout(v_over90_one,
    '[{"exercise_id":"10000000-0000-0000-0000-000000000411","sets_completed":1,"reps_completed":1}]'::jsonb);
  select amount_minutes, offer_bonus_minutes into v_amount, v_bonus from public.bloom_credit_ledger where workout_session_id = v_over90_one;
  if v_amount <> 100 or v_bonus <> 0 then raise exception 'Normal 100-minute reward was changed'; end if;
  perform public.bloom_complete_workout(v_over90_one, '[]'::jsonb);
  select session_id into v_over90_two from public.bloom_start_workout(v_over90_plan);
  perform public.bloom_complete_workout(v_over90_two,
    '[{"exercise_id":"10000000-0000-0000-0000-000000000411","sets_completed":1,"reps_completed":1}]'::jsonb);
  select amount_minutes, offer_bonus_minutes into v_amount, v_bonus from public.bloom_credit_ledger where workout_session_id = v_over90_two;
  if v_amount <> 90 or v_bonus <> 70
    or (select count(*) from public.bloom_credit_ledger where workout_session_id = v_over90_one) <> 1
    or (select sum(amount_minutes - offer_bonus_minutes) from public.bloom_credit_ledger
      where user_id = auth.uid() and entry_type = 'earned') <> 120 then
    raise exception 'Workout retry or offer cap accounting was incorrect';
  end if;

  -- An explicit rule opt-out and the shared credits switch still block awards.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000413', true);
  perform public.bloom_save_growth_reward_rules(auth.uid(), 'tasks', false, 5, 30, 120, 5, false);
  v_task := public.bloom_create_growth_item('tasks', 'task', 'Explicit opt-out task', '', null, null,
    '90000000-0000-0000-0000-000000000418');
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);
  if exists (select 1 from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) then
    raise exception 'An explicit reward opt-out was ignored';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000416', true);
  v_task := public.bloom_create_growth_item('tasks', 'task', 'Credits-off task', '', null, null,
    '90000000-0000-0000-0000-000000000419');
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);
  if exists (select 1 from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) then
    raise exception 'The offer bypassed the shared credits switch';
  end if;

  -- Guardian review stays required, and offer top-ups do not consume the base cap.
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000414', true);
  perform public.bloom_set_child_module_assignments('00000000-0000-0000-0000-000000000415', array['tasks']::text[]);
  perform public.bloom_save_growth_reward_rules('00000000-0000-0000-0000-000000000415', 'tasks', true, 100, 500, 500, 5, true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000415', true);
  v_child_task_one := public.bloom_create_growth_item('tasks', 'task', 'Approved offer task one', '', null, null,
    '90000000-0000-0000-0000-000000000420');
  perform public.bloom_patch_growth_item(v_child_task_one,
    (select revision from public.bloom_growth_items where id = v_child_task_one), '{"state":"completed","progress_percent":100}'::jsonb);
  select id into v_child_event_one from public.bloom_growth_reward_events where profile_id = auth.uid() and source_id = v_child_task_one;
  if (select status from public.bloom_growth_reward_events where id = v_child_event_one) <> 'pending' then
    raise exception 'Guardian approval was bypassed';
  end if;
  v_child_task_two := public.bloom_create_growth_item('tasks', 'task', 'Approved offer task two', '', null, null,
    '90000000-0000-0000-0000-000000000421');
  perform public.bloom_patch_growth_item(v_child_task_two,
    (select revision from public.bloom_growth_items where id = v_child_task_two), '{"state":"completed","progress_percent":100}'::jsonb);
  select id into v_child_event_two from public.bloom_growth_reward_events where profile_id = auth.uid() and source_id = v_child_task_two;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000414', true);
  v_award_one := public.bloom_review_growth_reward(v_child_event_one, true);
  v_award_two := public.bloom_review_growth_reward(v_child_event_two, true);
  if v_award_one <> 100 or v_award_two <> 90
    or (select offer_bonus_minutes from public.bloom_growth_reward_events where id = v_child_event_two) <> 70
    or (select sum(amount_minutes - offer_bonus_minutes) from public.bloom_credit_ledger
      where user_id = '00000000-0000-0000-0000-000000000415' and entry_type = 'earned') <> 120 then
    raise exception 'Parent-approved rewards did not preserve the normal cap and offer floor';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000418', true);
  perform public.bloom_set_credit_reward_offer(false);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000411', true);
  v_task := public.bloom_create_growth_item('tasks', 'task', 'Offer disabled task', '', null, null,
    '90000000-0000-0000-0000-000000000422');
  perform public.bloom_patch_growth_item(v_task,
    (select revision from public.bloom_growth_items where id = v_task), '{"state":"completed","progress_percent":100}'::jsonb);
  if exists (select 1 from public.bloom_credit_ledger where user_id = auth.uid() and growth_source_id = v_task) then
    raise exception 'Turning off the offer did not stop future completions';
  end if;
  if (select sum(amount_minutes) from public.bloom_credit_ledger where user_id = auth.uid()
    and created_at >= (v_offer_state->>'activated_at')::timestamptz) <> 450 then
    raise exception 'Turning off the offer changed credits that had already been earned';
  end if;
end; $$;
rollback;
