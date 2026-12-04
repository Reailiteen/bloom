# Figma workspace architecture

Create one Bloom Figma file with the user-requested pages, plus a separate public website page because the repository contains a distinct Next.js surface. Keep shared components and states on the central pages and use instances elsewhere.

## Pages and required content

| Page | Required frames and contents | Prototype wiring / start | Dependencies |
|---|---|---|---|
| `00 — Design System` | Bloom tokens; Light/Dark/High Contrast; button, field, card, empty/error, progress, shell, navigation, dialog, Focus and session components with variants. | No flow start. Add a small component playground with state toggles. | `design-tokens.json`; `06-design-system.md`. |
| `01 — Application Architecture` | Platform map; app/site boundaries; mobile/desktop shell; role and platform matrix; route/flow index; state variable reference. | Start at architecture index; links to selected journeys. | `01`, `09`, `10`; all JSON inventories. |
| `02 — Authentication and Onboarding` | Sign-in, create account, reset, email confirmation, child pairing/link/restore, onboarding, validation/loading/error. | Start `AUTH-SIGN-IN`; connect `FLOW-AUTH-ONBOARD`. | Auth variables, public/private role, optional family. |
| `03 — Home and Dashboard` | Home, app catalog, module hidden/assigned states, home cards, empty/loading/error. | Start `HOME`; connect each available pillar and secondary navigation. | Shell, role/module visibility, sample dashboard data. |
| `04 — Screen Time and Credits` | Focus home, target selection, manual Focus, routine list/editor, OS setup/denied/unsupported, credit history, spend and reward outcome variants. | Start `FOCUS-HOME`; include `FLOW-FOCUS-SETUP`, `FLOW-FOCUS-ROUTINE`, `FLOW-CREDIT-SPEND`, `FLOW-OFFLINE-SYNC`. | Platform, permission, confirmed wallet, target, reservation and status variables. |
| `05 — Study` | Legacy and modern variants, Today, subjects/courses, workspace, weekly plan, practice, exams, tutor, documents/help, learning check, active/completed session. | Start `STUDY-TODAY`; connect session, AI, document help, plan and exam paths. | `studyWorkspaceEnabled` variant, consent/quota, activity/reward state. |
| `06 — Exercise` | Home, library, details, custom plan editor, workout list, active session, completion, reward outcomes and empty/error. | Start `EXERCISE-HOME`; connect plan → session → result. | Exercise accent; session counters; reward/idempotency state. |
| `07 — Reading` | Today, library, add/edit item, detail, discover, notes/reflection, file library, reader, session and completion; web/native file support variants. | Start `READ-TODAY`; connect `FLOW-READ-SESSION`. | Reader web-only support, progress/bookmark state, reward eligibility. |
| `08 — Tasks` | Today, projects, task form, checklist, Focus, AI breakdown draft, completion/reward. | Start `TASKS-TODAY`; connect task create → focus → complete. | Draft/apply state; task ID; reward outcome. |
| `09 — Family and Guardian` | Family overview, child detail, assignments, controls, coach consent/proposals, competitions, pending/approve/decline, child scope. | Start `FAMILY-OVERVIEW`; connect pairing and guardian review. | Parent/child fixtures, separate wallets, approval state, scoped visibility. |
| `10 — Settings and Synchronization` | Settings, profile, account, privacy, profile switch, device inventory/detail, sync, offline pending/conflict/retry, notices. | Start `SETTINGS`; use `FLOW-OFFLINE-SYNC`, `FLOW-ACCOUNT-CONTROLS`, `FLOW-NOTICES`. | Theme/language/scale, device-local target/permissions, sync state. |
| `11 — Subscriptions` | Plan/entitlement views, payer-managed child view, provider selection, checkout pending/success/failure/restore. | Start `SUBSCRIPTION`; connect `FLOW-BILLING`. | Fictional product/price data; subscription variables. |
| `12 — Shared Components and States` | Reusable loading, empty, errors, confirmation, permission denied, offline, retry, success, pending approval, reward outcomes. | No primary flow; links back to owning screen variants. | All component variants and tokens. |
| `13 — Future Features` | Index only; optionally show explicitly labeled concept cards for Organization expansion, Windows enforcement, camera feedback, Reading audio/clubs, Study mastery/groups. Do not present them as current product frames. | No prototype connection from current product flows unless the user explicitly asks for speculative concepts. | `10-implementation-status.md`; source-scope docs. |
| `14 — Complete Interactive Prototype` | Connected, review-ready primary journeys for first-use, each pillar, Focus setup/spend, family pairing/guardian approval, subscription, account controls and offline recovery. Include index and reset control. | Primary starting points: `AUTH-SIGN-IN`, `HOME`, plus role/platform variant entry links. | All pages and variables. |
| `15 — Public Website` | Website home, features, how-it-works, FAQ, waitlist, verify/manage, downloads, iOS info, contact/support, account deletion, legal and not-found. | Start `WEBSITE-HOME`; connect waitlist/contact/legal journeys. | Must stay separate from authenticated app navigation. |

## Frame naming and linking

Use `SCREEN-ID / platform / role / state` (example: `FOCUS-HOME / iOS / personal / permission-denied`). If one screen has multiple state variants, keep the inventory’s `variantId` in the frame description or name. Components use `Bloom / Component / Variant` (example `Bloom / Button / Primary`). Do not create duplicate component definitions on domain pages.

Create a prototype index with labeled links for role, platform, theme and major flow. In `14`, show representative combinations and branch menus that permit review without completing a long journey. Figma frame destinations must reference IDs in `screens.json`; component state destinations should use a stable component/variant name and corresponding inventory variant.

## Variable sets

Create the global variables specified in `05-state-simulation.md`; component-local states should include `busy`, `disabled`, `error`, `expanded`, `selected`, `permission`, `reward`, and `empty`. Add separate device contexts for platform, permissions, selected targets and sync. Keep `profileId`, wallet, consent and guardian decisions scoped to the active profile. Avoid embedding a live balance or real data in component properties.

## Deliverable checks

- The 84 screen IDs exist as a frame or an explicit route/state alias, with 347 listed variants accounted for in a checklist.
- Every one of the 20 flows has a start point, completion state, and cancellation/error route.
- All 331 interaction records are assigned to a source component/frame and have an outcome.
- Each platform, role, theme, empty/error/loading and permission branch from the source is included or explicitly deferred with reason.
- The current and future feature pages are visually distinct and labeled.
- Run the inventory validator in the final execution phase; export the Figma page/frame map next to the handoff package.
