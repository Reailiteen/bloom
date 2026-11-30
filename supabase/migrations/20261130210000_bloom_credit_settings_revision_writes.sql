begin;

alter table public.bloom_settings
  add column revision bigint not null default 1 check (revision > 0);

create function bloom_private.bump_credit_settings_revision()
returns trigger language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if (to_jsonb(new) - array['revision', 'updated_at']) is distinct from
    (to_jsonb(old) - array['revision', 'updated_at']) then
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  else
    new.revision := old.revision;
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;
revoke all on function bloom_private.bump_credit_settings_revision() from public, anon, authenticated;
create trigger bloom_credit_settings_revision
  before update on public.bloom_settings
  for each row execute function bloom_private.bump_credit_settings_revision();

commit;
