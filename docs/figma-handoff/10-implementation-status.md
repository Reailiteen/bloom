# Implementation status and confidence

Status is assessed from code and current repository documentation, not from a live production account. The status value for each screen is in `screens.json`; capabilities with no screen use the separate table below.

## Screen inventory status counts

| Status | Count | Interpretation |
|---|---:|---|
| Fully implemented | 39 | Route/UI and expected code path exist. This includes the working explicit app-not-found fallback. It does not imply live provider/native acceptance. |
| Partially implemented | 44 | Screen exists, but a runtime setting, remote service, platform capability, content/configuration, or verification dependency limits the complete path. |
| UI only | 1 | Internal design gallery only; not a production product journey. |
| Broken or disconnected | 0 | No inventoried view was verified as a broken/disconnected intended product screen. |
| Backend only | 0 | No screen row is backend-only; backend-supported features are listed separately. |
| Planned but not implemented | 0 | No screen row is a roadmap concept; planned capabilities are listed separately. |

The 84 screen IDs comprise authenticated/product app views, website routes, and fallback/reference views. The inventory’s `statusEvidence` explains each screen; do not promote a partially implemented path to “fully live” in the prototype.

## Backend-only and planned capabilities

| Capability | Status | Evidence and prototype treatment |
|---|---|---|
| Push notification delivery/inbox on the `notifications` table | Backend only / not connected to an app flow found | Initial schema defines the table; current header is an in-app notices/reminders popover. Simulate only what the header currently renders. |
| Standalone web and Windows app/site enforcement | Planned/unimplemented | `device-support-matrix.ts` marks unsupported; web adapter reports unsupported; no packaged browser extension. Display unsupported state, not fake blocking. |
| Organization Mode | Planned | Long-term vision doc calls it a later extension. Exclude from current journeys; optional future concept only. |
| Camera-based workout form checking/rep count | Planned/excluded from selected scope | Prioritized feature scope excludes; do not show camera permission or result as current. |
| Reading audio and clubs | Planned/excluded | Prioritized feature scope excludes; no current UI journey. |
| Study mastery maps/groups | Planned/excluded | Prioritized feature scope excludes; no current UI journey. |

## Implemented but externally conditional

- **Authentication and family:** Supabase Auth/Edge Functions are wired in source; email delivery, tokens, deployment, role and valid test account are external dependencies.
- **Ledger/rewards:** shared server-ledger flows and growth reward code exist; do not calculate from client-only state or assume every activity is eligible. The current checkout includes uncommitted changes; audit status reflects that checkout and not a release build.
- **AI:** coach, tutor, document help, assessment and study plan paths are source-backed; provider configuration, consent/eligibility, quota, network and server deployment control actual outcomes.
- **Billing:** provider adapters and subscription records exist; plan catalog, prices, currency, checkout provider and entitlement result are server/provider-dependent. Prototype plan data must be fictional or sourced from separately approved current catalog information.
- **Native Focus:** iOS/Android/macOS adapters exist; `device-support-matrix.ts` marks physical acceptance open for supported OSes. A saved choice is not enforcement confirmation.
- **Sync/offline:** a profile/device-scoped queue and server reconciliation are present in source; network and conflict outcomes cannot be proven from route inspection alone. Offline spending remains prohibited.
- **Public website:** route UI and API handler code exist; deployment, contact mail and waitlist email delivery are not verified live.

## Evidence hierarchy

1. Current UI component, event handler, domain service, native adapter, schema/migration, and Edge Function source.
2. Current support matrix and platform QA notes.
3. Dated PRDs and historical audits for intent or exclusions, clearly labeled as such.
4. Historical screenshots only as non-acceptance visual references; not copied into this package.

The repository contains a significant pre-existing dirty working tree. This package did not modify or reset it. “Current implementation” refers to files as inspected on 2026-12-02, including those edits, and does not claim that they are deployed or release-ready.
