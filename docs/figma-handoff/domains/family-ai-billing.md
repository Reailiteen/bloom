# Family, AI and subscription domains

## Family / guardian / child

Family is optional; personal mode does not require a household or guardian. Screen IDs include `FAMILY-OVERVIEW`, `FAMILY-CHILD`, `CHILD-COACHING`, `CHILD-COMPETITIONS`, plus auth pairing and profile switching. Source is in `src/lib/family.ts`, `module-assignments.ts`, `coach.ts`, `src/app/(app)/family*`, and `src/app/(app)/profile-switch.tsx`.

Prototype rules:

- Parent and child are separate profile fixtures with separate balances/accounts.
- Pairing, child-account linking, assignment and parent approval are distinct operations.
- Child experience is constrained by assigned modules and profile role.
- Only explicitly shared summaries are visible to a guardian. Child tutor conversations remain private according to current Study copy/logic.
- Include no household, pairing code invalid/expired, pending request, approved, declined, and remove/leave confirmation states.

## AI

Code-backed AI surfaces include movement coach/proposals, Study tutor, Study document help/material processing, mock exam assessment, Study plan proposals, reading reflection, and task breakdown. Relevant Edge Functions: `bloom-coach`, `bloom-growth-ai`, `bloom-study-tutor`, `bloom-study-material-worker`, `bloom-study-document-help`, `bloom-mock-exam-assess`, and `bloom-read-reflection`.

The prototype uses only fictional fixed/curated text and documents. Represent consent off, eligibility required, request pending, provider/quota/network failure, response returned, and proposal accepted/rejected. Keep proposals editable and uncommitted until user action. Do not claim a generated suggestion was validated by an actual provider.

## Subscriptions

`SUBSCRIPTION` has provider-neutral UI and billing services in `src/lib/billing.ts`, `src/lib/payments/`, plus Supabase billing adapters/functions. Mobile RevenueCat and web Tap/Dodo/provider paths are present in the repository. Actual plans, localization, price, checkout and entitlement are environment/provider-dependent. The Figma prototype must use labeled fictional plans, no real checkout, and pending/success/failure/restore outcomes.

Use `FLOW-BILLING` and distinguish adult payer, child on payer-managed access, mobile store path, web checkout path and entitlement refresh. Do not imply that closing checkout activated a plan.
