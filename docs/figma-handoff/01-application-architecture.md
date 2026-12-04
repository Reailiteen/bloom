# Application architecture

## Product surfaces

Bloom is one product with three client presentations and a separate public website:

| Surface | Implementation | What the prototype should represent |
|---|---|---|
| iOS and Android | Expo Router + React Native under `src/`; shared UI/services with platform adapters | Mobile dock, immersive sessions, platform-specific Focus setup and permissions |
| macOS | Tauri host loading the shared web export; native Swift services/extensions and Tauri commands | Desktop rail, section navigation, wide workspace, native status/setup and reader support |
| Standalone web | Expo web build | Responsive app UI and account/activity services where supported; Focus enforcement is explicitly unavailable |
| Public website | Separate Next.js app under `website/` | Marketing, waitlist, FAQ, downloads, account support and legal pages; separate from the authenticated app |

Windows is not a supported native client. A responsive web layout on Windows does not provide Windows app/site blocking.

## Runtime structure

```mermaid
flowchart LR
  UI[Expo Router screens and shared components]
  Services[src/lib domain services]
  Backend[Supabase Auth, Postgres, RLS, RPCs and Edge Functions]
  Ledger[Server-authoritative credit ledger]
  Offline[Per-profile/device pending activity queue]
  Native[Platform adapters]
  IOS[iOS Family Controls and Safari extensions]
  AND[Android Usage Access and Accessibility service]
  MAC[macOS Tauri host, filter, monitor and policy broker]
  Web[Standalone web: no native enforcement]
  Marketing[Separate Next.js website]
  UI --> Services --> Backend
  Backend --> Ledger
  Services --> Offline
  Services --> Native
  Native --> IOS
  Native --> AND
  Native --> MAC
  Native --> Web
  Marketing --> Backend
```

The client asks the backend to validate activity and spending. Supabase functions/RPCs own profile authorization, eligibility, idempotency, caps, reservations, settlement and billing state. Offline activity records remain pending until accepted; a cached balance cannot authorize spending. Focus can record/protect an activity but cannot award twice for the activity it supports.

## Main service domains

- **Identity and roles:** Supabase Auth, profile/account mapping, household membership, child profiles, device pairing and profile switching. App route gates improve navigation; database policies and protected server operations enforce authorization.
- **Four pillars:** Exercise plans/sessions and workout results; Study/Read/Tasks growth items, sessions and records; Study workspace and assessment data; private document storage/processing; task focus.
- **Focus and blocking:** Shared TypeScript blocking interface, platform adapters and device-local targets/permissions. Website rules may sync to supported devices, but enforcement is platform-specific.
- **Credits:** One server ledger and wallet across all pillars/devices; earning rules, reward events, approvals, caps and session reservation/settlement. `credit-history.tsx` renders the ledger, not a locally estimated balance.
- **Synchronization:** Profile/device registry, revision-aware writes, offline activity queue and explicit retry/conflict states. Selections and permissions remain device-specific.
- **AI:** Edge functions and consent/eligibility checks support movement coaching, Study tutor, document help, mock exam assessment, Study proposals, task breakdown and reading reflection. Provider configuration and limits remain runtime-dependent.
- **Billing:** Provider-neutral registry and server account/usage state; mobile RevenueCat adapter plus web billing/Tap paths. A prototype may demonstrate the UI path but must use illustrative plans/prices unless the current catalog is supplied separately.
- **Social/family:** Optional household and child profiles, separate wallets, assignments, guardian-scoped controls and competition/coaching approvals.
- **Public website:** Next.js pages and waitlist/contact/account-support routes; waitlist consent and API flows are independent of the app’s navigation.

## Navigation and layout

- **Mobile:** Floating bottom dock for Home plus visible/assigned Exercise, Study, Read and Tasks. Focus, Progress, Activity, Devices, Family and Settings are contextual destinations through the app header, pillar screens and settings.
- **Desktop/macOS:** Persistent rail for Home, visible pillars, Focus, Progress, Activity, Devices, Family and Settings. Pillar and Focus section bars add a second navigation level. Keyboard shortcuts exist on macOS.
- **Immersive views:** Workout sessions, reader sessions, Study focus/learning checks and some file views hide the regular shell and provide their own exit.
- **Route guards:** Authentication, onboarding completion, profile readiness, child route restrictions and module assignments can redirect before a route renders.
- **Build variant:** `EXPO_PUBLIC_BLOOM_STUDY_WORKSPACE=true` turns on modern Study navigation and workspace panels; false/unset shows the legacy Study route pattern. Treat these as distinct prototype variants.

## Backend map and evidence

| Domain | Client entry points | Server/native support |
|---|---|---|
| Auth/account | `src/lib/auth.tsx`, `src/lib/account-controls.ts`, `src/app/sign-in.tsx` | Supabase Auth, profile RPCs, account export/deletion Edge Functions |
| Exercise | `src/lib/bloom.ts`, `src/lib/exercise-records.ts` | workout plan/session RPCs, exercise catalog, credit awards |
| Study/Read/Tasks | `src/lib/growth-modules.ts`, `src/lib/study-workspace.ts`, `src/lib/growth-ai.ts` | `bloom_growth_*` tables/RPCs; Study AI/document workers; reward events |
| Focus | `src/lib/macos-blocking.ts`, `src/lib/blocking-rules-sync.ts`, `modules/bloom-blocking/` | iOS extensions, Android service, macOS Tauri/native filter and policy broker |
| Family | `src/lib/family.ts`, `src/lib/module-assignments.ts`, `src/lib/coach.ts` | household/child RPCs, pairing, parent controls and approval operations |
| Devices/sync | `src/lib/devices.ts`, `src/lib/offline-sync-service.ts` | `bloom_devices`, revocation and offline reconciliation RPCs |
| Billing | `src/lib/billing.ts`, `src/lib/payments/` | `bloom-billing`, RevenueCat/Tap adapters, billing tables and webhook reconciliation |
| Website | `website/app/**`, `website/src/lib/**` | Next.js API routes, waitlist tables/RPCs, rate limits and mail integration |

See [the source map](references/SOURCE-MAP.md), [platform differences](09-platform-differences.md), and [implementation status](10-implementation-status.md) for exact route and file evidence.

## Product scope versus roadmap

Current UI and backend work is not equivalent to every old use-case document. The long-term PRD labels several audience and product ideas as hypotheses. The selected feature-scope document excludes camera-based form/rep feedback, Reading audio/clubs, Study mastery maps/groups, Organization Mode expansion and Windows enforcement. Keep those off current app frames. The “Future Features” Figma page may show them only as visibly proposed items if the prototype author decides they add value.
