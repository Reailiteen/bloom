# Bloom website operations and contingency

## Required production configuration

Before routing public traffic, the operator must approve a domain and configure the environment listed in `website/.env.example`. At minimum this includes a Supabase service-role secret, two independent 32-byte link/rate secrets, reliable SMTP sender and monitored support inbox, and a production site origin. Public Supabase credentials are only for browser account authentication. Keep the service role server-only and grant its secrets only to the production runtime.

Do not accept waitlist submissions until the production database migration is applied, RLS and RPC access are verified, email delivery is tested, link expiry and unsubscribe/delete paths work, and the privacy notice is final. Do not apply a migration through this document; use the repository’s reviewed deployment process.

## Waitlist review and invitations

1. Restrict Supabase production access to the small set of operators who need it. The website provides no list/admin endpoint and anonymous or authenticated Supabase roles cannot read waitlist records.
2. Apply the platform-preferences migration before deploying the updated waitlist. For a review, use an approved internal Supabase administrator session. Filter to `status = 'confirmed'`. Beta review additionally requires `beta_interest = true`. Never export pending/unverified addresses as candidates.
3. If a temporary export is genuinely needed, include only the minimum columns, store it in an approved restricted location, delete it after use, and follow the finalized retention policy. Current retention is not decided.
4. Select beta participants manually using the approved criteria, then invite them via App Store Connect/TestFlight. A waitlist opt-in is not a TestFlight invitation. Apple requires external-build review for the first build and TestFlight builds expire after 90 days.
5. For each platform launch, send the launch notice only to confirmed waitlist participants whose `device_codes` include that platform. Existing iPhone registrations retain only iPhone updates. Send general product marketing only to people with the separate optional marketing consent. Provide the preference/delete link in every message. Use the final approved email provider and opt-out process; no bulk campaign integration is included in this site.
6. Process a deletion or unsubscribe immediately through the expiring signed management link. Do not copy the address into analytics or public issue trackers.

## Failure responses

| Failure | User behavior | Operator action |
| --- | --- | --- |
| Waitlist database unavailable | Show an unavailable/error state; do not claim enrollment | Check database status and server error monitoring without exporting user rows. Restore service, then ask the user to retry. |
| Email service unavailable | Registration remains unconfirmed; the response does not reveal whether an address exists | Repair SMTP/configuration and ask the user to retry. Confirmation links are generated from server-side secrets and expire. |
| Duplicate email | Normalized uniqueness prevents duplicate rows; the same public response is used | No manual merge needed. A confirmed address can request a management link. |
| Rate limit reached | Ask the visitor to wait | Check aggregate request/error metrics; never expose the HMAC fingerprint as an identifier in third-party analytics. |
| Contact email unavailable | Contact page returns a clear failure and in-app/support alternatives | Restore the mail route and test with an internal mailbox before reopening. No contact PII is stored in an app database. |
| A download is missing or invalid | The site has no public URL for unverified releases | Remove/keep the release unavailable in the platform manifest until checksum, signing and host availability are verified. |
| Website outage | Existing app services are separate; no outage page or public download bypass is required | Inspect hosting health, restore the last known-good website deployment and verify domain/TLS. Do not change app backend state as a website workaround. |
| Domain/TLS or secret mistake | Never serve a guessed link or expose stack details | Disable the affected deployment or integration, rotate compromised secrets through the authorized secret manager, redeploy and verify security headers. |

## Backup, monitoring and rollback

- Supabase backup availability, retention and restore procedure are not verified in the current project configuration. The owner must select and document a retention policy before public signups. Until then do not claim backups or automatic restoration.
- No website Sentry DSN, Amplitude key or deployment hosting credentials were available. Browser analytics remain off without configured key and visitor consent. Add privacy-reviewed Sentry monitoring before launch if approved.
- Keep website source in the existing repository and use the hosting provider’s deployment history only after access is authorized. Before each release, test the candidate preview; preview must remain noindex. If production has a regression, restore the prior known-good deployment in the hosting console, verify `/`, `/download`, `/ios`, `/support`, `/delete-account`, sitemap/robots, then communicate only after service is stable.
- Keep signed release artifacts in secure storage. Verify size, SHA-256, Developer ID/signature/notarization and clean-host install behavior before adding a direct download URL. A missing artifact is a blocker, not a reason to expose an internal build.

## Release checklist

- `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` pass from `website/`.
- Apply and validate Supabase changes only in the designated reviewed environment.
- Verify device selection, parent or guardian preferences, newsletter and beta consent defaults, confirmation, duplicate handling, signed preference change, unsubscribe and deletion on test addresses.
- Verify production account deletion only with an authorized test user, recent sign-in, family state and billing state.
- Verify release manifest and outbound URLs from production artifacts; no 404, unsigned DMG or placeholder store link.
- Confirm final legal documents, public support/privacy contacts and approved domain.
- Confirm public production indexing, canonical host, sitemap, Search Console/Bing verification and HTTPS after domain ownership.
- Check 320, 375, 390, 768, 1024, 1440 and 1920 widths, keyboard, reduced motion and screen-reader labels.
- Record measured Core Web Vitals/Lighthouse results before claiming target achievement.
