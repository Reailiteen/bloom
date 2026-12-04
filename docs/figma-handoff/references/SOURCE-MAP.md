# Repository source map

This index identifies the primary evidence used for the handoff. `screens.json` maps each of the 46 Expo route/layout files and 19 website pages to screen IDs. This source map is an orientation guide, not a copy of the source or a substitute for reviewing the current route handler.

## Client surfaces

| Area | Primary paths | What to inspect |
|---|---|---|
| Expo routes and layouts | `src/app/` | Auth, onboarding, tab/pillar routes, dynamic sections, account/settings/family, Focus, devices, subscription, legal and invite paths. Route coverage is enumerated in `screens.json`. |
| Shared shell/UI | `src/components/app-shell.tsx`, `src/components/bloom-ui.tsx`, `src/components/route-overlay.tsx` | Navigation, header/profile menu/notices, themes, buttons, forms, panels, dialogs and desktop/mobile behavior. |
| Four pillars | `src/components/pillar-home-screen.tsx`, `growth-module-screen.tsx`, `read-module-screen.tsx`, `independent-study-panel.tsx`, `study-tutor-workspace.tsx` | Reused pillar UI, Study workspace, reading library/session and task/exercise panels. |
| Theme and navigation state | `src/theme.ts`, `src/lib/theme-context.tsx`, `src/lib/locale-context.tsx`, `src/lib/module-manifest.ts`, `src/lib/module-visibility.ts` | Design tokens, themes, language, capabilities and user-visible module filtering. |
| Auth, account and role | `src/lib/auth.tsx`, `src/lib/account-controls.ts`, `src/lib/family.ts`, `src/lib/module-assignments.ts`, `src/lib/profile-switch.ts` | Profile resolution, parent/child routes, account controls and assignment handling. |
| Credits and activity | `src/lib/bloom.ts`, `src/lib/growth-modules.ts`, `src/lib/exercise-records.ts`, `src/lib/offline-sync-service.ts`, `src/lib/wallet-refresh-signal.ts` | Ledger reads, activity reward requests, records, offline queue and wallet refresh. |
| Focus, devices, sync | `src/lib/device-support-matrix.ts`, `src/lib/devices.ts`, `src/lib/blocking-rules-sync.ts`, `src/lib/macos-blocking.ts`, `src/lib/close-device-access.ts` | Platform capability matrix, device status, website rules, native bridge and revocation. |
| Study/AI | `src/lib/study-workspace.ts`, `src/lib/growth-ai.ts`, `src/lib/coach.ts`, `src/lib/study-workspace-model.ts`, `src/components/growth-feature-panels.tsx` | Study API calls, tutor/coach/proposals, assessments, document assistance and UI conditionals. |
| Billing | `src/lib/billing.ts`, `src/lib/payments/` | Provider-neutral client access and RevenueCat/web payment adapters. |
| Public site | `website/app/`, `website/src/` | Separate Next.js marketing, waitlist, legal, contact/support, iOS verification/management and deletion routes. API routes are not app screens. |

## Backend and data model

### Supabase schema groups

The migration tree (`supabase/migrations/*.sql`) is the schema source. Generated client types are at `src/lib/database.types.ts`. The following schema-qualified table names were discovered from migrations; groupings are by product purpose, not an assertion that every table is currently used by a visible screen.

- **Identity, household and devices:** `profiles`, `bloom_profiles`, `bloom_profile_accounts`, `bloom_households`, `bloom_household_members`, `bloom_child_profiles`, `bloom_child_module_assignments`, `bloom_devices`, `bloom_settings`.
- **Exercise and shared rewards:** `exercises`, `bloom_workout_plans`, `bloom_plan_exercises`, `bloom_workout_sessions`, `workout_logs`, `bloom_credit_ledger`, `bloom_credit_sessions`, `bloom_growth_reward_rules`, `bloom_growth_reward_events`, `point_awards`, `screen_time_transactions`, `user_rewards`, `user_achievements`, `achievement_definitions`.
- **Study/Read/Tasks growth:** `bloom_growth_items`, `bloom_growth_records`, `bloom_growth_sessions`, `bloom_growth_record_attachments`, `bloom_growth_documents`, `bloom_growth_memory`, `bloom_study_subject_details`, `bloom_study_topics`, `bloom_study_assessments`, `bloom_study_plan_state`, `bloom_study_plan_slots`, `bloom_study_plan_proposals`, `bloom_study_plan_revisions`, `bloom_study_plan_changes`, `bloom_study_practice_evidence`, `bloom_study_exam_specs`, `bloom_study_conversations`, `bloom_study_tutor_messages`, `bloom_document_help_answers`, `bloom_task_focus_sessions`, `bloom_weekly_pillar_goals`.
- **Focus and usage:** `blocking_rules`, `bloom_blocking_rules`, `bloom_website_rules`, `bloom_usage_sessions`, `emergency_breaks`, `app_usage_insights`.
- **Family/social/coach:** `bloom_coach_settings`, `bloom_coach_messages`, `bloom_coach_proposals`, `bloom_competitions`, `bloom_competition_participants`, `bloom_competition_badges`, `bloom_competition_friend_invites`, `bloom_friendships`, `friendships`, `bloom_social_profiles`, `leaderboards`, `leaderboard_members`, `leaderboard_period_scores`.
- **Subscriptions and account control:** `bloom_subscription_plans`, `bloom_subscription_products`, `bloom_subscriptions`, `bloom_plan_entitlements`, `bloom_billing_events`, `bloom_account_export_requests`, `bloom_account_deletion_jobs`.
- **Website and notification:** `bloom_website_waitlist`, `bloom_website_waitlist_events`, `bloom_website_rate_limits`, `notifications`, `media`.

The private `bloom_private` schema also contains internal tables for account/pairing/revocation, AI quotas and operations, workout/study operation idempotency, study jobs/attempts/practice/tutoring, usage/device keys, reward adjustments, competition administration and billing. Names found in migrations include `child_account_link_requests`, `child_pairing_codes`, `child_provisioning_grants`, `household_invites`, `parent_unlock_devices`, `revoked_auth_sessions`, `coach_requests`, `competition_admins`, `competition_link_invites`, `growth_ai_quota_events`, `growth_ai_requests`, `growth_create_operations`, `offline_task_completion_operations`, `parent_credit_adjustments`, `study_activity_operations`, `study_exam_attempts`, `study_material_jobs`, `study_practice_sets`, `study_tutoring_activities`, `study_workspace_operations`, `workout_plan_create_operations`, `usage_credit_anchors`, `usage_device_keys`, `countdown_device_keys`, `credit_reward_offer`, and billing/tap tables (`billing_*`, `tap_*`). The `bloom_private` schema is not itself a table. These internal identifiers are not a UI/data-access contract; use protected RPCs/Edge Functions rather than depicting direct access.

Use migrations and typed RPC signatures for exact authorization, constraints and transitions. Do not assume table presence alone proves a user-facing feature or deployed migration.

### Edge Functions and API handlers

Relevant Supabase Edge Function families found under `supabase/functions/`:

- Auth/family/device/account: `bloom-pair-child`, `bloom-provision-child`, `bloom-unlock-parent`, `bloom-revoke-device`, `bloom-account-export`, `bloom-account-delete`.
- AI/growth: `bloom-coach`, `bloom-growth-ai`, `bloom-study-tutor`, `bloom-study-material-worker`, `bloom-study-document-help`, `bloom-mock-exam-assess`, `bloom-read-reflection`.
- Billing: `bloom-billing`, `bloom-revenuecat`, `bloom-tap` and `_shared/payments/*` adapters/webhook reconciliation.
- Website: Next.js route handlers under `website/app/api/` handle contact, waitlist, confirmation and management.

Request/response validation, consent, role checks, idempotency and deployment state belong to server code. Figma should simulate them locally, with no real outbound calls.

## Native clients and enforcement

- Cross-platform blocking bridge: `modules/bloom-blocking/src/`.
- iOS Screen Time: `modules/bloom-blocking/ios/`, app extensions in `native/` and iOS target configuration/plugins.
- Android accessibility/usage and schedule services: `modules/bloom-blocking/android/`.
- macOS desktop/native: `src-tauri/`, `native/macos/`, and `src/components/macos-focus.tsx`.
- Read `src/lib/device-support-matrix.ts` before drawing any platform enforcement state. Native test files prove code behavior under a test harness, not physical acceptance.

## Product documentation and verification

- Architecture: `docs/structure/architecture.md`, `docs/db/schema-class-diagram.md`, `docs/db/schema.sql`.
- Product intent: `docs/bloom-super-app-roadmap.md`, `docs/bloom-prioritized-feature-scope.md`, `docs/bloom-long-term-vision-prd.md`.
- Family/coach/competition: `docs/family-coach-competitions.md`.
- Data and workflows: `docs/account-sync-and-workflow-audit.md`.
- Billing: `docs/billing-sandbox.md`, `docs/billing-verification.md`.
- Current/historical repository audit: `docs/repository-audit-2026-11-26.md`; distinguish dated findings from inspected current code.
- Native QA: `docs/macos-verification.md`, `docs/qa/PHYSICAL_VERIFICATION.md`, `docs/qa/` plans and execution trackers.
- Feature design references: `docs/diagrams/use-case-specs/`, `docs/diagrams/use-cases/`; treat them as specifications/history, not proof of implementation.

Only source paths, table identifiers and public documentation references are included. No `.env` values, keys, production records, or database exports are included.
