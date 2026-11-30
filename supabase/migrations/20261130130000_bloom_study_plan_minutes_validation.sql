begin;

do $$
declare
  v_definition text := pg_get_functiondef('bloom_private.save_study_plan(jsonb)'::regprocedure);
  v_updated text;
begin
  v_updated := replace(v_definition, '[0-9]{1,3}', '[0-9]{1,4}');
  if v_updated = v_definition then
    raise exception 'Expected Study plan minute validation was not found';
  end if;
  execute v_updated;
end;
$$;

commit;
