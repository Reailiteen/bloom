# Bloom public website

An isolated Next.js site inside the Bloom Expo repository. It does not introduce another app shell for the product, and it uses only the existing account deletion function. Public release links are centralized in `src/lib/site.ts`; an unavailable build has no URL and cannot produce a download button.

## Local preview

Use Node 24. From this directory:

```sh
npm ci
npm run dev
```

The site opens at `http://127.0.0.1:3000`. It is safe to preview without environment values. The waitlist, contact delivery and browser account sign-in remain unavailable until their required credentials are configured. No form should report success while its service is unavailable.

## Checks

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run start
```

The repository’s SQL tests and migration bootstrap are separate from these frontend checks.

## Configuration

Copy `.env.example` to `.env.local` only for a local setup. Never commit real values.

Production requires:

- An owner-approved HTTPS domain in `NEXT_PUBLIC_BLOOM_SITE_URL`.
- A legitimate Supabase project URL and server-only service-role credential for waitlist APIs. `SUPABASE_SERVICE_ROLE_KEY` is never exposed to browser code.
- A 32-byte-or-longer random `BLOOM_RATE_LIMIT_SECRET` and a different 32-byte-or-longer `BLOOM_LINK_SIGNING_SECRET`. Generate these using an approved secret manager; do not reuse the app’s Supabase service key.
- SMTP credentials and a monitored `SUPPORT_INBOX`. Email confirmation is required before the waitlist records a confirmed member. The server does not send marketing mail from analytics or expose participant addresses.
- Public Supabase URL and publishable key only if the website account-deletion sign-in path is enabled.
- Optional Amplitude project key only after the privacy operator approves collection and its consent behavior. Analytics is off until both configured and accepted.
- Optional Google or Bing verification strings after domain ownership is established.

The website should run at the `website/` root in a hosting project. Preview builds are noindex. Production builds remain noindex unless the public origin is explicitly set and the platform reports a production environment.

## Pages

- `/` product story and verified platform availability
- `/download` platform states and release details
- `/ios` confirmed iPhone launch waitlist and separate beta interest
- `/faq`, `/support`, `/contact`
- `/delete-account` authenticated request through Bloom’s existing deletion function
- `/privacy`, `/terms` explicitly marked drafts, `noindex` until approved
- `/cookies` analytics consent explanation
- `/ios/verify` and `/ios/manage` private, `noindex` email flows

## Release records

Update the matching platform entry in `src/lib/site.ts` only after the production artifact has been verified. For a downloadable release, populate version, URL, minimum OS, architectures, file size, release notes, SHA-256 checksum and last updated date from the actual artifact. Keep any field unknown as `null`. Android must use the verified Play listing; macOS must pass Developer ID, notarization, Gatekeeper and architecture checks before a DMG URL is set. Never put internal or unsigned builds in `public/`.
