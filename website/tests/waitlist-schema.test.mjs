import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(new URL("../../supabase/migrations/20261128000002_bloom_website_waitlist.sql", import.meta.url), "utf8");

test("waitlist storage has no anonymous or authenticated access", () => {
  for (const table of ["bloom_website_waitlist", "bloom_website_waitlist_events", "bloom_website_rate_limits"]) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`, "u"));
  }
  assert.match(migration, /revoke all on public\.bloom_website_waitlist[\s\S]+from public, anon, authenticated/u);
  assert.match(migration, /grant all on public\.bloom_website_waitlist[\s\S]+to service_role/u);
  assert.match(migration, /adult_or_guardian boolean not null check \(adult_or_guardian\)/u);
  assert.match(migration, /confirmation_generation uuid/u);
  assert.match(migration, /management_expires_at timestamptz/u);
  assert.match(migration, /beta_interest boolean not null default false/u);
  assert.match(migration, /marketing_consent boolean not null default false/u);
});

test("all privileged waitlist RPCs are restricted to the server role", () => {
  const grants = migration.match(/grant execute on function public\.bloom_website_[^;]+;/gu) ?? [];
  assert.equal(grants.length, 7);
  for (const grant of grants) assert.match(grant, /to service_role;$/u);
  const revokes = migration.match(/revoke all on function public\.bloom_website_[^;]+;/gu) ?? [];
  assert.equal(revokes.length, grants.length);
  for (const revoke of revokes) assert.match(revoke, /from public, anon, authenticated;$/u);
});
