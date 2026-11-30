-- The session snapshot is the only source for logged weight. Normalize the
-- stored result after online completion and offline acceptance, including old
-- clients that still submit a workout-time weight value.
create function bloom_private.enforce_workout_snapshot_weights()
returns trigger language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  v_item jsonb;
  v_plan jsonb;
  v_exercise_id uuid;
  v_weight numeric;
  v_clean jsonb := '[]'::jsonb;
begin
  if new.status <> 'completed' or jsonb_typeof(new.exercise_results) is distinct from 'array' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status <> 'in_progress' then return new; end if;
  elsif tg_op = 'INSERT' then
    if not coalesce(new.offline_self_reported, false) then return new; end if;
  end if;

  for v_item in select value from jsonb_array_elements(new.exercise_results) loop
    v_plan := null;
    v_weight := null;
    begin
      v_exercise_id := nullif(v_item->>'exercise_id', '')::uuid;
    exception when others then
      v_exercise_id := null;
    end;
    if v_exercise_id is not null then
      select value into v_plan from jsonb_array_elements(new.plan_snapshot)
        where value->>'exercise_id' = v_exercise_id::text limit 1;
    end if;
    if v_plan->>'measurement_type' = 'reps_weight' then
      v_weight := nullif(v_plan->>'target_weight_kg', '')::numeric;
    end if;
    if v_weight is null then
      v_clean := v_clean || jsonb_build_array(v_item - 'weight_kg');
    else
      v_clean := v_clean || jsonb_build_array(jsonb_set(v_item - 'weight_kg', '{weight_kg}', to_jsonb(v_weight), true));
    end if;
  end loop;
  new.exercise_results := v_clean;
  return new;
end;
$$;
revoke all on function bloom_private.enforce_workout_snapshot_weights() from public, anon, authenticated;

create trigger bloom_enforce_workout_snapshot_weights
  before insert or update of status, exercise_results on public.bloom_workout_sessions
  for each row execute function bloom_private.enforce_workout_snapshot_weights();
