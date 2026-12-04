# User-flow map

`flows.json` contains the machine-readable flows with preconditions, start screen, ordered interactions, decision points, destination IDs, state changes, completion criteria and alternatives. Each major flow has a Mermaid source file under `diagrams/`.

## Primary end-to-end journeys

| Flow ID | User objective | Starts | Success state | Diagram |
|---|---|---|---|---|
| `FLOW-AUTH-ONBOARD` | Sign up/sign in, choose a first intention, reach a pillar | `AUTH-SIGN-IN` | Authenticated profile reaches Home or chosen pillar | `diagrams/auth-onboarding.mmd` |
| `FLOW-EXERCISE-REWARD` | Complete a workout and see a server-confirmed reward result | `EXERCISE-HOME` | Workout saved once; ledger/reward status refreshed | `diagrams/exercise-reward.mmd` |
| `FLOW-STUDY-SESSION` | Start focused Study, finish, and optionally verify learning | `STUDY-TODAY` | Server session completed and result shown | `diagrams/study-session.mmd` |
| `FLOW-STUDY-AI` | Ask the Study tutor and continue into a next action | `STUDY-TUTOR` | Consent/quota checked; response and next steps visible | `diagrams/study-ai.mmd` |
| `FLOW-DOCUMENT-HELP` | Upload a learning document and ask a source-aware question | `STUDY-DOCUMENTS` | Answer cites available source material | `diagrams/document-help.mmd` |
| `FLOW-READ-SESSION` | Add/select a book, read, save position and reflect | `READ-LIBRARY` | Session and position saved; optional notes available | `diagrams/reading-session.mmd` |
| `FLOW-TASK-FOCUS` | Capture a task, focus on it, complete it and see reward status | `TASKS-TODAY` | Task completion saved and reward outcome surfaced | `diagrams/task-focus.mmd` |
| `FLOW-CREDIT-SPEND` | Use available credits to unlock selected apps/sites | `FOCUS-HOME` | Server reservation accepted; device enforces only when confirmed | `diagrams/credit-spend.mmd` |
| `FLOW-FOCUS-SETUP` | Configure blocking on the current supported OS | `FOCUS-HOME` | OS/native status reports protection ready | `diagrams/focus-permissions.mmd` |
| `FLOW-FOCUS-ROUTINE` | Schedule recurring blocks on iOS/Android | `FOCUS-ROUTINES` | Device routine saved and reflects actual status | `diagrams/focus-routines.mmd` |
| `FLOW-FAMILY-PAIR` | Create a family/child profile and pair a child device | `FAMILY-OVERVIEW` | Child device is linked to a separate child account/profile | `diagrams/family-pairing.mmd` |
| `FLOW-GUARDIAN-REVIEW` | Change a child’s access/reward rules or decide a pending request | `FAMILY-CHILD` | Guardian action accepted and child view refreshes | `diagrams/guardian-controls.mmd` |
| `FLOW-OFFLINE-SYNC` | Complete eligible work offline and reconcile later | Any activity | Queue item accepted, archived or explicitly resolved as conflict | `diagrams/offline-sync.mmd` |
| `FLOW-BILLING` | Review plan/usage and complete an available checkout path | `SUBSCRIPTION` | Provider confirms or explains the result; entitlement refreshes | `diagrams/subscription.mmd` |
| `FLOW-COACH` | Set consent/preferences, ask coach, review plan proposal | `MOVEMENT-COACH` | Proposal is accepted/rejected; a plan changes only after approval | `diagrams/coach-proposal.mmd` |
| `FLOW-COMPETITION` | Create/join an event and view standings | `COMPETITIONS` | Membership/approval and results are reflected | `diagrams/competition.mmd` |
| `FLOW-WAITLIST` | Join the public launch list and manage confirmation/preferences | `WEBSITE-WAITLIST` | Email confirmed or recoverable state shown | `diagrams/waitlist.mmd` |
| `FLOW-ACCOUNT-CONTROLS` | Export account data or submit deletion request | `ACCOUNT` or `WEBSITE-DELETE-ACCOUNT` | Request status is explicit and account action is authenticated | `diagrams/account-controls.mmd` |
| `FLOW-NOTICES` | Review a reminder or account/device notice | `NOTIFICATIONS-POPOVER` | User reaches the relevant Study/Focus/settings destination or closes it | `diagrams/notices.mmd` |

## Branches that must remain visible in prototype

- **Auth:** create account vs sign in; email confirmation; reset link; child pairing; child account link; saved child restore; expired code; network error; successful redirect with intended destination.
- **Onboarding:** chosen activity vs “Explore on my own”; Screen Time goal when permission/enforcement is unavailable; child profile skips adult onboarding.
- **Activities:** no item yet, active activity resume, cancel/leave confirmation, result saved, offline pending, conflict with a newer device revision, retry/error.
- **Rewards:** awarded; pending guardian approval; capped; credits disabled; activity rule disabled; not eligible; server response uncertain. Do not use a generic “earned” confirmation for all outcomes.
- **Focus:** permission missing/denied/revoked; unsupported platform; no targets selected; stale sync; insufficient balance; active countdown; request recovery; supported/unsupported browser target.
- **Family:** no household, create/join, pairing expired, parent-auth failure, child module unassigned, guardian approval pending, request approved/declined, removal/leave confirmation.
- **Billing:** no plan/transition access, payer-managed child, mobile store path, web provider path, checkout pending/failure/restore, entitlement not yet refreshed. Prices/products are illustrative unless confirmed catalog data is supplied.
- **AI:** consent off, adult eligibility required for restricted flow, request pending, provider/quota/network error, answer/proposal returned, clear conversation confirmation, accepted/rejected proposal.
- **Reader:** unsupported file/platform, loading/retry, saved location, bookmark, file removed, offline behavior; do not offer in-app PDF/EPUB reading on iOS/Android.
- **Website:** form validation, waitlist success, confirmation required, expired/invalid token, preferences management, unavailable mail/API.

## Flow completion criteria

Every successful journey ends in a screen ID or a component state, not an implied backend side effect. `flows.json` uses `destinationScreenIds` for routable views and `completionState`/`expectedStateChanges` for service outcomes. Cancellation and failure branches return to a usable prior screen, keep drafts when the source does, and preserve retry/error feedback. Route destinations are checked against `screens.json`.
