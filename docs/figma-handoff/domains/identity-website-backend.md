# Identity, public website and backend domains

## Authentication and access

`AUTH-SIGN-IN`, `AUTH-PASSWORD-RESET`, `LEGAL-APP`, `ONBOARDING` include adult sign-in/create account, password recovery, child pairing/link/restore and destination restore. Supabase Auth and family/account Edge Functions provide backend support. Email delivery, token expiry, role mapping and deployed policies are runtime/server-dependent; use deterministic fictional flows only.

Authorization is enforced through database policies and protected server operations in addition to route gates. The prototype should show only role-allowed actions and route outcomes, but must not claim it reproduces backend security.

## Public Next.js website

The website is a separate surface: public home, product/FAQ, how-it-works, waitlist/confirmation/management, downloads/iOS routes, contact/support, deletion, legal, labels and not-found. Route inventory is in `screens.json`; UI is under `website/app/`, handlers under `website/app/api/`.

Waitlist confirmation, management links, contact email, iOS verification and deletion interactions require server or email state. In Figma, simulate a pending confirmation, success, invalid/expired token, retry and error. Do not send email or expose real tokens.

## Backend/database

Supabase migrations and generated `src/lib/database.types.ts` define profile, household, device, growth, exercise, Focus, credit, billing, AI, social and public website data groups. Edge Functions provide family, account, AI and billing endpoints. Use `references/SOURCE-MAP.md` for key identifiers and source paths. Schema presence does not establish that a screen is complete, a migration deployed, a provider configured, or RLS verified in production.

## Account and privacy controls

`ACCOUNT`, `PRIVACY` and `WEBSITE-DELETE-ACCOUNT` cover privacy/settings/account export or deletion surfaces. Export/deletion job and identity checks are asynchronous server operations. Prototype request/processing/complete/error states without submitting real requests or real account data.
