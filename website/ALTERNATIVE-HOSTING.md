# Bloom showcase hosting

## Full website on Netlify

Use a separate project on a free Netlify team and use its `netlify.app` hostname first. Keep the current DNS records and Vercel project in place.

With Node 24, run from the repository root. Replace the project name if it is already taken. If prompted to select a team, choose the free team authorized for Bloom.

```sh
cd website
npm ci
npx --yes netlify-cli@27.20.1 login
npx --yes netlify-cli@27.20.1 deploy --site-name bloom-qu-showcase --prod
```

The deploy command builds the site and invokes Netlify’s Next.js adapter. The CLI prints the assigned `https://…netlify.app` URL. For a Git-connected project, set the base directory to `website`, build command to `npm run build`, and publish directory to `.next`. The checked-in `website/netlify.toml` selects Node 24 and keeps this deployment out of search indexes. [Netlify’s Next.js setup](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/)

In the Netlify project settings, use the following variables. Add credentials through the project’s secret settings. On the free tier, use the default scope. The table identifies where each value is consumed. Keep server credentials out of build commands, public variables, and source files. [Netlify environment variable scopes](https://docs.netlify.com/build/environment-variables/overview/#scopes)

| Scope | Variables | Purpose |
| --- | --- | --- |
| Builds and Functions | `NEXT_PUBLIC_BLOOM_SITE_URL` | Exact HTTPS origin of the temporary site, with no path. Used for email links and metadata. |
| Functions | `BLOOM_NETLIFY=true` | Use the client IP metadata provided by Netlify for rate limits. |
| Functions | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BLOOM_RATE_LIMIT_SECRET` | Waitlist and contact database operations and rate limits. Use the existing Bloom website’s approved backend settings. |
| Functions, optional | `BLOOM_LINK_SIGNING_SECRET` | Previously issued waitlist confirmation and management links. |
| Functions, optional | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SUPPORT_INBOX` | Support delivery and legacy waitlist management emails. New waitlist signup sends no email. `SMTP_PORT` defaults to `587`. |
| Builds | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Enable the existing browser account-deletion sign-in flow. |
| Builds, optional | `NEXT_PUBLIC_AMPLITUDE_API_KEY`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION` | Analytics and search verification. Leave these unset for an untracked showcase. |

Apply the direct waitlist database migration before enabling signup. Redeploy after configuring the variables. Open the provider URL on Qatar University Wi-Fi before sharing it. Smoke-test the five marketing pages, mobile navigation, images, and a test signup with an approved test address. Check signup in the database and test email delivery if you enable the contact form.

```sh
npx --yes netlify-cli@27.20.1 deploy --prod
```

## Standalone static copy

The full site requires Node.js for contact and waitlist POST handlers, including confirmation and preference management. Next.js static export cannot run them. The showcase export retains the public pages, original responsive assets and client interactions. It disables submissions and shows a notice. Browser account sign-in is unavailable in the static copy. [Next.js static export guide](https://nextjs.org/docs/app/guides/static-exports)

From the repository root, build to a new directory and upload its contents. The static copy needs no site environment variables. It can also be served locally for the showcase.

```sh
node website/scripts/build-showcase.mjs website/out
python3 -m http.server 8080 --bind 127.0.0.1 --directory website/out
```

For an existing free Cloudflare account, use Pages Direct Upload. The dashboard accepts a ZIP with `index.html` at its root. For Wrangler, upload the directory.

```sh
npx --yes wrangler login
npx --yes wrangler pages project create bloom-qu-showcase --production-branch main
npx --yes wrangler pages deploy website/out --project-name bloom-qu-showcase --branch main
```

To publish a short-lived Netlify URL without an account, run from a clean directory with only the export. Claim the site within one hour to keep it online. [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Netlify anonymous deploys](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/#anonymous-deploys)

```sh
upload_dir=$(mktemp -d)
cp -R website/out/. "$upload_dir/"
cd "$upload_dir"
npx --yes netlify-cli@27.20.1 deploy --allow-anonymous --created-via cli --no-build --dir .
```
