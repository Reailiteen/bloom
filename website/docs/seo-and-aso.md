# Bloom SEO and store listing draft

No keyword volume, difficulty or traffic figures are claimed. Search intent and competitor positioning below are qualitative observations, not paid keyword research.

## Search intent and page map

| Page | Primary intent to serve | Supporting themes |
| --- | --- | --- |
| `/` | screen-time management, digital wellbeing, intentional screen time | productivity app, earned screen time, healthy technology habits |
| `/download` | Bloom app availability by device | Android app blocker, macOS focus tools, release requirements |
| `/ios` | iPhone screen-time and focus app launch updates | optional beta interest, TestFlight timing |
| `/#pillars` | productivity and personal growth app | exercise planning, study planning, reading tracker, tasks |
| `/#control-modes` | app blocking and focus routines | earned screen time, voluntary blocker, scheduled blocking |
| `/#families` | family screen-time management | parent-child digital habits, respectful guardian controls |
| `/faq` | practical questions and comparison-stage research | price availability, platforms, privacy, family use |
| `/delete-account` | branded account deletion action | privacy choices, account management |

Likely informational opportunities after accurate product and legal review: how earned screen time differs from a simple blocker; operating-system permissions for app blocking; setting family screen-time routines cooperatively. Search-console data should decide which one to write first. Competitor pages surfaced screen blockers (Opal, one sec, Freedom), structured task tools and family controls (Qustodio). Bloom’s differentiator is connecting activity ecosystems and more than one blocking approach.

## Technical SEO implemented

- Unique route titles/descriptions, semantic server-rendered content and heading hierarchy.
- Canonical URLs derive from `NEXT_PUBLIC_BLOOM_SITE_URL`; none are guessed.
- Preview/local builds receive noindex and block indexing. Production indexing and sitemap require an approved domain.
- `robots.txt`, `sitemap.xml`, share card, image alt text and local brand icon.
- Organization and SoftwareApplication JSON-LD only contains Bloom’s name, verified product category and descriptive text. No price, download links, reviews or IDs appear in schema.
- Search Console and Bing verification metadata are prepared through optional environment values; domain ownership has not been supplied, so verification is not configured.
- The privacy and terms draft, waitlist confirmation and waitlist-management paths are not indexed.

## Google Play draft metadata

Google Play currently lists a 30-character app-name limit, 80-character short description, and 4,000-character full description. These limits and listing requirements are documented by [Google Play Console Help](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en-US-u-mu-fahrenhe). Verify accepted limits in the live Play Console before submission.

- **Proposed title:** `Bloom: Screen Time & Focus` (26 characters)
- **Proposed short description:** `Make screen time intentional with movement, study, reading, tasks and focus.`
- **Category:** Lifestyle is a first-choice proposal; validate against the current Play Console categories and final app positioning.
- **Full description draft:**

  > Bloom connects exercise, study, reading and everyday tasks with more intentional screen time.
  >
  > Plan a workout, organize a lesson, keep a reading list or make a plan for daily responsibilities. When earned screen time is available and enabled on your device, meaningful activity can contribute credits you choose to use.
  >
  > Prefer another kind of boundary? Start a voluntary focus session or plan recurring blocks where your device supports them. Use Bloom on your own or choose optional family features with separate accounts and balances.
  >
  > Bloom is a paid product. Public pricing and availability will appear in the store when approved. Blocking and family tools require device permissions and vary by platform.

- **Screenshot sequence concept:** current home screen; exercise planning; study organization; reading list; tasks; earned-time controls and required permissions. Use only actual release captures from a stable production build. The existing safe home screenshot is an internal preview and must not be submitted as store art without review.
- **Feature graphic concept:** the four activity verbs arranged around one real device capture, with the short product promise. Use Google’s current official feature-graphic specifications and review all artwork in Play Console before submission.
- **Required listing links:** approved privacy policy, support URL and account deletion URL. Current legal drafts and domain do not meet submission readiness.

## Apple App Store draft metadata

Apple currently lists app name and subtitle limits of 30 characters, promotional text of 170, keywords of 100 characters, and description of 4,000. See [App Information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) and [Platform Version Information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information). Confirm in App Store Connect before submission.

- **Proposed name:** `Bloom: Focus & Screen Time` (27 characters)
- **Proposed subtitle:** `Earn time with meaningful work` (30 characters)
- **Proposed keywords:** `digital wellbeing,focus,blocker,study,reading,exercise,tasks,family`
- **Promotional text draft:** `Four ways to make progress. Three ways to take control. Build more intentional screen-time routines with exercise, study, reading and tasks.`
- **Description draft:**

  > Make screen time worth it. Bloom connects everyday progress with more intentional time online.
  >
  > Plan exercise, organize study, track what you read and bring daily tasks together. When earned screen time is available on your device, activities can contribute credits you choose to use.
  >
  > Choose the kind of boundary that fits your day: earn screen time through meaningful activities, start a voluntary focus session, or set recurring schedules where supported.
  >
  > Bloom works for individuals. Family features are optional and use separate accounts and balances.
  >
  > App controls vary by device and require the operating-system permissions shown in the app. Bloom is paid; the store product page will show approved prices and subscription terms.

- **Screenshot sequence concept:** show one complete, current iPhone experience for home, one pillar at a time, earned time setup and permission/active-state clarity. The iPhone build is not public, so do not create release screenshots from synthetic UI.
- **App preview:** optional; record a short, silent capture from the stable production app with captions for accessibility. No audio is needed.
- **Required links:** final privacy policy, tested support URL and product marketing URL. Add a publicly accessible privacy choices URL to `/delete-account` or a final privacy-control page after domain and policy approval.

## Future measurement

Connect Search Console and Bing Webmaster Tools after domain ownership. Submit only the production sitemap. Monitor impressions, queries, clicks, index coverage, branded vs non-branded discovery and platform-page entry paths. Build one evidence-based content page at a time; do not create dozens of thin pages. Analytics events omit email addresses, account IDs and any child details.
