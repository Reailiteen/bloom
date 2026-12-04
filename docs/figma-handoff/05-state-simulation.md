# Application state simulation

The prototype uses deterministic sample fixtures. It must not call Bloom APIs, use real accounts, store real child data, or imply that backend/native actions happened. All displayed names, balances, activities, dates, quotes, plans, and provider outcomes should be clearly fictional.

## Global variables

| Variable | Initial value | Notes |
|---|---|---|
| `activeRole` | `personal` | `personal`, `guardian`, or `child`; household is optional. |
| `activePlatform` | `ios` | `ios`, `android`, `macos`, `web`, or `windows`; Windows/web enforcement unsupported. |
| `themeMode` | `light` | `light`, `dark`, `highContrast`. |
| `profileId` | `demo-personal` | Switch to isolated `demo-parent` / `demo-child` fixtures. |
| `online` | `true` | Offline queue may accept activity records; spending stays blocked. |
| `walletStatus` | `confirmed` | `confirmed`, `loading`, `error`, `pending-sync`. |
| `availableMinutes` | `45` | Illustrative confirmed server balance only. Guardian and child values never share a wallet. |
| `pendingActivityIds` | `[]` | Local demo queue awaiting server acceptance. |
| `creditsEnabled` | `true` | Apply activity-specific rule/cap/approval outcomes. |
| `permissionStatus` | `unknown` | Platform-specific: `unknown`, `denied`, `authorized`, `revoked`. |
| `blockingStatus` | `inactive` | `unsupported`, `setup-required`, `ready`, `active`, `degraded`. Only `active` when mock service confirms it. |
| `selectedTargets` | `[]` | Device-specific; do not sync across simulated devices unless a flow explicitly does so. |
| `focusStatus` | `inactive` | `inactive`, `starting`, `active`, `paused`, `finished`, `error`. |
| `activityStatus` | `not-started` | Pillar-specific state, with `draft`, `active`, `completed`, `cancelled`, `pending-sync`. |
| `rewardOutcome` | `none` | `awarded`, `pending-approval`, `capped`, `disabled`, `ineligible`, `pending-sync`, `error`. |
| `guardianApproval` | `not-required` | `not-required`, `pending`, `approved`, `declined`. |
| `aiConsent` | `off` | Explicit opt-in per demo profile; no prompt leaves the prototype. |
| `aiQuota` | `available` | `available`, `reached`, `provider-unavailable`. |
| `subscriptionState` | `free` | `free`, `checkout-pending`, `active`, `failed`, `restore-pending`. Product/price data stays illustrative. |
| `syncState` | `current` | `current`, `offline`, `syncing`, `conflict`, `failed`. |

## Simulation specifications

| Simulation | Initial state | Events and transitions | Feedback / reset | Recommended method |
|---|---|---|---|---|
| Authentication/onboarding | Anonymous; empty form | Submit valid demo credentials → loading → onboarding/home. Invalid → inline field error. Child pairing → code entry → linked/expired/error. | Preserve entered values on retry. Reset role/profile to personal sign-out. | Native Figma for fixed branches; Make for form validation. |
| Home/progress | Four pillars visible; no activity today | Select pillar → corresponding Today frame; finish activity → update progress and reward result. | Dashboard cards update from the same variables; reset all activity fixture. | Native Figma variables/components. |
| Exercise | Plan draft; session idle | Start → active timed/reps session; pause/resume; finish → saved workout → reward outcome; cancel → confirmation → return. | Show saved workout and ledger outcome only once per stable demo activity ID. | Native Figma for scripted sessions; Make for counter/timer. |
| Study session | Selected subject/topic; no active session | Start → active; pause/resume; finish → completion/reflection; optional learning check; reward result based on mock server. | Separate activity completion from reward eligibility. | Make for timer/answers; native Figma for fixed branch. |
| Study AI and document help | Consent off; no conversation | Consent + eligible user → prompt enabled; send → pending → fixed response/citation or quota/provider error; proposal → review → accept/reject. | Never imply generated answer is factual or tied to a real uploaded document. Reset conversation and consent independently. | Make strongly recommended for chat; native Figma for curated responses. |
| Reading | Empty or one fictional book; position 0 | Add/select book → details; start session → reading state; progress/bookmark/notes → update book; finish → completion/reflection. | Separate text-file reader support: in-app PDF/EPUB reader is web-only. Reset book fixture and position. | Native Figma frames; Make for draggable progress or rich text. |
| Tasks | One fictional priority; incomplete | Create/edit task → save draft; focus → session; complete task → saved/completed and reward result; AI breakdown → proposal draft, then user edits/applies. | Keep AI breakdown uncommitted until Apply. Reset task to incomplete. | Native Figma for navigation; Make for dynamic list edits. |
| Credit earning | Confirmed balance; no pending activity | Activity finish → mock server outcome. If offline → pending, no balance update. If online accepted → add once; if guardian required → pending approval; if capped/disabled/ineligible → no increment. | Ledger event ID prevents duplicate award. Reset balance and events to fixture. | Native Figma variants for each outcome; Make for arithmetic/idempotency. |
| Credit spending | Confirmed balance 45; no reservation | Choose target and duration; insufficient balance → disabled/error; confirmed spend → reservation then settled; cancel/early finish follows a separate outcome. Offline → never allow spend. | Show available/reserved/settled separately; reset ledger and targets. | Make recommended for conditional arithmetic; fixed scripted branches in native Figma. |
| Focus and permissions | `permissionStatus=unknown`; `blockingStatus=setup-required` | Choose platform → relevant setup; deny → recovery instructions; authorize mock → select target → start → active if platform supported. Web/Windows → unsupported state. | Label “Prototype permission state” where shown; reset permission/targets per device. | Native Figma for platform branch screens; Make for state matrix. |
| Routines | No routine | Add schedule → draft → save; trigger permission or unsupported branch; disable/delete → confirmation. | Do not show schedule as protecting apps unless active status is separately confirmed. Reset routines array. | Native Figma component variants; Make for schedule editing. |
| Guardian/child | Parent profile selected; separate demo child | Pair child → linked; assignment/toggle → parent state; child requests access/reward → pending; guardian approve/decline → child view updates. | Child balance remains independent; private Study tutor content is not shown to family. Reset both fixtures separately. | Make recommended for cross-role state; native Figma for fixed example. |
| Cross-device/offline sync | Device A online; Device B absent | Offline activity → local pending; return online → syncing → accepted/conflict/failed. Conflict offers keep latest/review; no duplicate reward. | Device-specific targets and permissions do not copy. Reset queue and revisions. | Make recommended; native Figma for fixed recovery branches. |
| Subscription | Free; no provider | Select plan → checkout pending; success → entitlement active; failure/restore-pending → retry/help. | Use “Example plan” and fictional currency/price or omit price. No real checkout. Reset to free. | Native Figma for fixed outcome; Make for plan comparison. |
| Notifications | No new notices; optional assessment reminder | Open notice popover; reminder → Study subject; device notice → Devices; close/outside → return. | Do not simulate push delivery; the current consumer is in-app reminders/status. Reset notices list. | Native Figma overlay and variables. |
| Public waitlist | Empty form; unverified | Submit → validation/pending; simulated confirmation required/success; token expired/invalid → recovery. | No email is sent from Figma. Reset confirmation state. | Native Figma fixed branches; Make for form. |

## Native Figma versus Figma Make

Native Figma prototyping can represent frame navigation, overlays, component variants, fixed variable changes, simple booleans, and curated success/error paths. Use it for the main journey and predefined branch matrices.

Use Figma Make or manual setup for arithmetic (wallet balance/reservation/settlement), timers and counters, editable lists, conditional forms, role switching across shared data, asynchronous sync conflict simulation, or conversational AI. Where Make is not used, provide a deterministic set of fixed prototype branches and clearly label the state reset control. Never use a real backend as a shortcut.

## Reset control

Include a prototype-only “Reset demo” control on the prototype index or debug panel. It restores all global variables, both parent/child fixtures, activities, target selections, routine state, wallet events, consent, notices, and subscription state. It is not a Bloom product feature.
