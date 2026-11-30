-- Treat the active plan snapshot as the sole source of workout weight.
-- Keep the established completion and offline validation logic intact by
-- replacing only the assignments that previously trusted the submitted value.
do $migration$
declare
  v_definition text;
  v_old text;
begin
  v_definition := pg_get_functiondef('bloom_private.complete_workout(uuid,jsonb)'::regprocedure);
  v_old := 'v_extra := nullif(v_item->>''weight_kg'', '''')::numeric;';
  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate online workout weight parsing';
  end if;
  execute replace(v_definition, v_old, 'v_extra := nullif(v_planned->>''target_weight_kg'', '''')::numeric;');

  v_definition := pg_get_functiondef('bloom_private.sanitize_offline_workout_results(jsonb,jsonb)'::regprocedure);
  v_old := 'v_weight := nullif(v_item->>''weight_kg'', '''')::numeric;';
  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate offline workout weight parsing';
  end if;
  v_definition := replace(v_definition, v_old, 'v_weight := null;');
  v_old := 'v_type := v_plan->>''measurement_type'';';
  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate offline workout plan snapshot';
  end if;
  v_definition := replace(v_definition, v_old,
    v_old || E'\n    v_weight := nullif(v_plan->>''target_weight_kg'', '''')::numeric;');
  execute v_definition;
end;
$migration$;
