# Bloom Study workspace implementation and rollout

The subject-centered workspace is available in builds with `EXPO_PUBLIC_BLOOM_STUDY_WORKSPACE=true`. The default is off. The database migrations keep legacy growth item, file, session, question, plan, tutor, and ledger IDs in place. They should remain applied during a rollback.

## Implemented

| Area | Available in the staged workspace |
| --- | --- |
| Today and Subjects | Five shared navigation destinations, name-only and repeated creation, optional subject details, topic editing, typed assessment dates and batch preview, in-app reminders, activity history, archive and restore, and deletion with retained history. |
| Planning | Recommendations favor active work, approved proposals, recurring blocks, and upcoming weighted assessments. Daily and weekly proposals have saved revisions, editable blocks, and explicit approval of the reviewed version. Approval adds dated blocks alongside the existing recurring schedule. |
| Materials | Private PDF, DOCX, and PPTX uploads, individual retry, separate processing status, extraction checkpoints, same-profile reuse of completed extraction, editable heading-derived topics, and quoted source validation. PDF text can be loaded into the manual exam editor for review. |
| Practice | Five-question default, saved-question selection from due reviews and mistakes, an AI option when a topic has no questions, immediate checked answers, saved review timing, and an estimate based on distinct graded questions. Legacy self-ratings remain available. |
| Mock exams | Manual drafts, paste and extracted PDF text import, key preview, question editing and reordering, nine response formats, AI draft specifications with exact-revision confirmation, pinned server attempts, answer and flag autosave, deterministic marks, and manual written marking. Recovered answers are available separately from the graded server copy. |
| Tutor | Multiple private conversations with general or academic context, history, rename and deletion, source-help handoff, Study workflow links, timed sessions that exclude provider wait, and the existing consent, eligibility, quotas, Fireworks and usage reservations. |
| Activity and credits | Online independent study with pause, resume, check-in, finish and optional reflection. Fully offline independent study syncs as self-reported history. Managed independent study, practice, exams, and tutoring share one active growth session per profile. Eligible Study time uses the existing timed rate, caps and approval rules, and excludes overlapping Reading and Exercise. |

## Stage the worker

Apply the migrations to staging before deploying the new Edge Function and the updated tutor and document-help functions. Keep the existing approved Fireworks configuration and use synthetic accounts. Configure a dedicated worker token of at least 32 characters as `BLOOM_STUDY_MATERIAL_WORKER_TOKEN` on the Edge Function and as `bloom_study_worker_token` in Supabase Vault. Store the full protected worker endpoint in Vault as `bloom_study_worker_url`. Use the project’s approved secret-management process for both values.

With Supabase Cron and the HTTP extension enabled, the following job runs one extraction checkpoint and checks overdue exams each minute. Adjust frequency after measuring queue age and Edge runtime in staging. No values are embedded in the schedule. [Supabase scheduled functions](https://supabase.com/docs/guides/functions/schedule-functions) · [Edge Function limits](https://supabase.com/docs/guides/functions/limits)

```sql
select cron.schedule(
  'bloom-study-material-worker',
  '* * * * *',
  $job$
  select net.http_post(
    url := endpoint.decrypted_secret,
    headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  )
  from vault.decrypted_secrets endpoint
  cross join vault.decrypted_secrets token
  where endpoint.name = 'bloom_study_worker_url'
    and token.name = 'bloom_study_worker_token';
  $job$
);
```

Enable the flag for a staging build after verifying worker authentication, private file availability, extraction progress, and synthetic Fireworks requests. Roll back the client by rebuilding with the flag off. The migration retains Study records and ledger entries. Managed activities already in progress retain a route to finish.

## Release gaps

- Lab checks and a feature-flagged web export were run locally. The full A–L device and browser journeys, accessibility interaction, and signed iOS and Android builds still need verification. No production migration, worker schedule, flag change, or live provider call was made.
- Independent Study reports the device’s actual blocking status and opens Focus controls. Session-scoped iOS and Android enforcement is still open.
- The Study worker processes materials and finalizes expired attempts. AI exam generation uses an interactive Fireworks request reserved against the confirmed specification. Durable background AI generation and live approved-provider verification are still open.
- Exam marks and rewards use answers received by the server before the deadline. The originating device can save its recovered copy for review. The worker finalizes the server copy after 24 hours. Grading locally frozen answers recovered after the deadline would require a trusted freeze mechanism. Written answers in pinned attempts support manual marking.
- Study indexes excerpts and document headings, and source help retrieves relevant excerpts from a selected document. Rich concept and learning-objective indexing, cross-source tutor retrieval, media attachments for exam diagrams, and confidence across exam and practice evidence remain open.
- Browser drafts that have reached the server can be resumed. Unsynced browser answers stay in the open view because the browser lacks Bloom’s protected app storage. Native restart, cross-device reconciliation, and permission revocation need device verification.

## Local verification

Verified on 2026-11-30 with disposable local database fixtures:

- `npm run typecheck` and `npm run lint` passed.
- `npm run test:unit` passed all 130 tests; `npm run test:macos-state` passed all 7 tests.
- `npm run test:schema` passed, including Study privacy, lifecycle, retry, reward and duplicate-submission fixtures. `npm run test:bootstrap` replayed 109 migrations and passed idempotent seed checks.
- Deno checked the material worker, Study Tutor and document-help functions. The document extraction and AI assessment suites passed all 7 tests.
- `npm run test:macos-native` passed the macOS native checks. `npm run build:web` passed with `EXPO_PUBLIC_BLOOM_STUDY_WORKSPACE=true` and `EXPO_NO_DOTENV=1`, exporting to a temporary directory.
- `git diff --check` passed.

These checks do not cover signed mobile builds, live Fireworks calls, deployed Supabase scheduling, or physical-device restart, offline recovery and blocking behavior. The Study workspace remains feature-flagged off by default.
