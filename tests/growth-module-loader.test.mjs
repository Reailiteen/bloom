import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test, { after } from 'node:test';
import { build } from 'esbuild';

const workspace = await mkdtemp(join(tmpdir(), 'bloom-growth-loader-'));
after(() => rm(workspace, { recursive: true, force: true }));
const outfile = join(workspace, 'growth-modules.mjs');
await build({
  entryPoints: ['src/lib/growth-modules.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  plugins: [{
    name: 'growth-data-fixture',
    setup(build) {
      build.onResolve({ filter: /^\.\/supabase$/ }, () => ({ path: 'supabase', namespace: 'fixture' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: `
          const stagedStudyFields = /study_deleted_at|study_activity_kind|study_processing_status|study_processing_issue/;
          export const supabase = {
            rpc(name) {
              return {
                abortSignal() { return this; },
                then(resolve, reject) {
                  const result = name === 'bloom_get_study_plan_revision'
                    ? { data: null, error: { code: '42501' } }
                    : { data: null, error: null };
                  return Promise.resolve(result).then(resolve, reject);
                },
              };
            },
            from(table) {
              let fields = '';
              let single = false;
              let legacySchema = true;
              const result = {
                select(value) { fields = value; return this; },
                eq(column, value) {
                  if (column === 'profile_id' && value === 'current-profile') legacySchema = false;
                  return this;
                },
                gte() { return this; },
                limit() { return this; },
                abortSignal() { return this; },
                order() { return this; },
                range() { return this; },
                maybeSingle() { single = true; return this; },
                then(resolve, reject) {
                  return Promise.resolve(legacySchema && stagedStudyFields.test(fields)
                    ? { data: null, error: { code: '42703' } }
                    : { data: single ? null : table === 'bloom_study_plan_slots'
                      ? [{ id: 'slot', item_id: 'subject', day_of_week: 2, target_minutes: 30 }]
                      : [], error: null }
                  ).then(resolve, reject);
                },
              };
              return result;
            },
          };
        `,
      }));
    },
  }],
});
const modules = await import(pathToFileURL(outfile).href);

test('Tasks loads with an empty general-session list and its own focus-session list', async () => {
  const { sessions, taskFocusSessions, recordAttachments } = await modules.loadGrowthModule('current-profile', 'tasks');
  assert.deepEqual(sessions, []);
  assert.deepEqual(taskFocusSessions, []);
  assert.deepEqual(recordAttachments, []);
});

test('Reading lists, reports, and reader lookups work before the Study workspace migration', async () => {
  const profile = 'fixture-profile';
  const growth = await modules.loadGrowthModule(profile, 'read');
  assert.deepEqual(growth.items, []);
  assert.deepEqual(growth.sessions, []);
  assert.deepEqual(growth.taskFocusSessions, []);
  assert.deepEqual(growth.recordAttachments, []);
  assert.deepEqual(await modules.loadReadSessionsSince(profile, '2026-11-01T00:00:00.000Z'), []);
  assert.deepEqual(await modules.loadGrowthDocuments('read'), []);
  assert.deepEqual(await modules.loadGrowthDocumentsPage('read'), { documents: [], hasMore: false });
  assert.equal(await modules.loadGrowthItemById(profile, 'read', 'fixture-item'), null);
  assert.equal(await modules.loadGrowthDocumentById(profile, 'read', 'fixture-document'), null);
});


test('Study data and saved plan slots still load when the schedule revision RPC denies access', async () => {
  const study = await modules.loadGrowthModule('current-profile', 'study');
  assert.equal(study.studyPlanRevision, null);
  assert.equal(study.studyPlan[0].target_minutes, 30);

  const plan = await modules.loadStudyPlanModule('current-profile');
  assert.equal(plan.studyPlanRevision, null, 'an unverified plan must not get a writable revision');
  assert.deepEqual(plan.studyPlan, study.studyPlan);
});
