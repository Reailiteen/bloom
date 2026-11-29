# Bloom website research and launch readiness

Prepared from the source repository, product screenshots and live reference sites on 28 November 2026. This is an implementation note, not legal advice.

## Product and availability facts used

- The product organizes Exercise, Study, Reading and Tasks and connects them with earned screen time, voluntary focus blocking and recurring schedules where device support permits.
- Personal use does not require family supervision. Family accounts keep separate profiles and balances. Guardian features depend on the device, permissions and actual build.
- Bloom is a paid product. Public prices, store links and a general free tier or public trial are not available for the website to claim.
- No verified Android Play listing was found. The app identifiers in Android app configuration disagree, so the website does not link a store page.
- The current macOS artifact is not a safe public download. The audited DMG was unsigned and the app was Developer ID signed but not notarized. There is no public download.
- Bloom is not yet publicly available on iPhone. This site offers a separate adult-submitted launch list and beta-consideration opt-in. The registration does not guarantee beta selection or a permanent free subscription.
- Windows is planned with no release-date commitment.
- The website mark uses the four-color petal artwork checked into the Expo icon package at `assets/expo.icon/Assets/bloom-petals.png`.

## Visual research summary

| Reference | What was observed | Applied to Bloom |
| --- | --- | --- |
| [Aura](https://www.aurahealth.io/) | Calm editorial atmosphere, generous whitespace, warm photography, large type and soft color transitions | Primary reference for the premium, emotionally open hero, quiet section rhythm and large editorial headings |
| [Opal](https://www.opalapp.com/) | Direct focus product message, visual explanation of blocking and a clear path from problem to product | Clear explanation of earned time, voluntary focus and schedules, with actual platform limitations beside them |
| [Qustodio](https://www.qustodio.com/en/) | Family reassurance, platform clarity and visible support/privacy paths | Respectful family section, separate personal accounts and discoverable support, deletion and privacy links |
| [Structured](https://structured.app/) | Product shown as an everyday routine rather than an abstract promise | Activity and behavioral-loop storytelling |
| [one sec](https://www.onesec.app/) | Deliberate friction presented as a small, humane intervention | Non-punitive language and choice-led screen-time explanation |
| [Todoist](https://todoist.com/) | Clear task/product representation and strong hierarchy | Short, benefit-led pillar messaging without feature-card repetition |

Desktop and mobile reference experiences were reviewed. The revised site pairs a cool paper background and cobalt typography with full-width product photography, ruled feature lists, and a dark section for the three blocking modes. Real Bloom home and activity captures sit apart from the supporting artwork. The iPhone waitlist puts the form beside the headline on desktop and immediately below it on mobile.

The ImageGen prompts for the two supporting assets were:

- [Hero artwork](../public/images/bloom-light-study.webp). Create a wide editorial photograph of overlapping, translucent cast-glass sheets inspired by folded petals. Use hard directional light, deep ink blue and lapis, and a quiet field for a separately placed product capture. Exclude people, devices, interfaces, lettering and logos.
- [Family artwork](../public/images/bloom-family-table.webp). Photograph a shared oak kitchen table with two worn notebooks, a pencil, a child’s drawing and mismatched chairs in afternoon light. Frame the scene without people, screens, lettering or logos.

## Implemented route map

`/` tells the main story, `/download` reports release readiness, and `/ios` owns launch consent. `/faq`, `/support`, `/contact`, `/delete-account` and `/cookies` serve common support and trust needs. `/privacy` and `/terms` are visibly unapproved drafts with `noindex`. `/ios/verify` uses a user-confirmed POST rather than confirming on link-scanner GET. `/ios/manage` gives a signed, expiring link to change optional interests, unsubscribe or delete the waitlist record.

Suggested later pages, only after platform availability is real: an Android product page, a macOS installation guide with verified signing information, an iPhone launch page once the App Store submission is public, and a family controls guide based on the shipped guardian experience. Do not create thin keyword pages before product facts are ready.

## Accessibility, performance and technical controls

- Semantic server-rendered content, single primary heading per page, native disclosure accordions, keyboard-operable navigation, explicit form labels and status regions, visible focus, reduced-motion styles, and 16px mobile inputs are implemented.
- Contrast uses a darker text tint than the initial muted brand token for body copy.
- Photos are local, cropped with responsive Next Image output and lazy-loaded below the fold. Fonts are self-hosted.
- CSP, frame/content/referrer/permissions policies and HSTS are set. Third-party connections are limited to configured Supabase and Amplitude.
- Canonical URLs are conditional on an owner-approved site origin. Sitemap and indexing are disabled on local and preview environments. Draft legal and private token pages are `noindex`.
- Organization and SoftwareApplication structured data use only product description and category. No prices, ratings, ratings count, package IDs, download numbers or reviews are fabricated.

Performance and WCAG 2.2 AA are targets, not measured claims. Browser inspection and automated checks are recorded in the delivery summary.

## Compliance checklist

| Area | Implementation or source finding | Status before commercial launch |
| --- | --- | --- |
| Google Play account deletion | Google requires an in-app path and a public web deletion link for apps that create accounts. Bloom’s secure website route invokes the existing authenticated deletion function. [Policy](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) | **Blocker:** publish a real privacy policy and approved domain; verify parity against the Play Console declaration |
| Apple account deletion | Apple requires account deletion in-app and, where completion occurs on the web, a direct link to that page. [Guideline 5.1.1(v)](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) | **Blocker:** test the production in-app and website path with an account, family edge case and active billing state |
| Apple privacy disclosures | Store privacy policy URL and app privacy data declarations must match the real app and SDK behavior. [App privacy](https://developer.apple.com/help/app-store-connect/reference/app-information/app-privacy/) | **Blocker:** finish operator and processor inventory, retention and store form review |
| TestFlight | External beta requires an App Store Connect build and the first external build passes TestFlight App Review; TestFlight builds expire after 90 days. [Overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) · [External testing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/) | **Blocker for beta invitation:** Apple build, testing details, support contact and approved external build must exist. Waitlist has no direct TestFlight promise. |
| Qatar PDPPL | Qatar Law No. 13 of 2016 covers personal-data processing, and Qatar NCSA materials call out consent, direct marketing and parental authorization for some minor-data processing. [Official law PDF](https://almeezan.qa/EnglishLaws/132016.pdf) · [NCSA summary](https://ncsa.gov.qa/en/pages/personal-data-privacy-personal-data-privacy-protection-law) | **Blocker:** determine the controller, purposes, lawful basis, transfers, notices and child/guardian controls with Qatar counsel |
| GDPR | Article 8 sets the consent age at 16 where consent is the applicable basis for directly offered information society services to a child; Member States may lower it to at least 13. [Regulation, Article 8](https://eur-lex.europa.eu/eli/reg/2016/679/2016-05-04/eng/pdf) | **Blocker if EU markets are targeted:** choose target markets and assess children’s consent, representative, transfers and other GDPR duties with counsel |
| COPPA | Applies to covered US child-directed services and certain services with actual knowledge of under-13 users; covered operators generally need verifiable parental consent before collection. [FTC FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) | **Blocker if applicable:** assess app and family onboarding before US child signups; a website checkbox alone is not parental verification for child accounts |
| Direct email marketing | Optional product-news consent is separate and unchecked. Launch-list confirmation and the requested launch announcement are separate from optional marketing consent. | **Blocker:** approve sender/domain, wording, retention and opt-out handling in every launch jurisdiction |
| Analytics and cookies | Website Amplitude events only run with a configured key and an explicit local consent choice. Email and child details are excluded. | **Important:** verify actual region/consent requirements and the Amplitude project retention/settings before enabling the key |
| Paid subscriptions | No price, free trial or refund promise is shown. Account deletion says store subscription cancellation is separate and flags Tap billing review. | **Blocker:** approve public pricing, renewal/auto-renewal disclosures, refunds, cancellation URLs and merchant information |
| Privacy and Terms | Pages are labeled drafts, are `noindex` and identify unresolved company/contact/retention facts. | **Blocker:** do not publish as final until all unresolved facts and counsel review are complete |
| Accessibility | Keyboard navigation, focus rings, semantic FAQ, responsive layouts, motion preference and clear input labels are implemented. | **Important:** complete manual screen-reader and contrast testing across release browsers |

### Source-based app data inventory

The repository review recorded account email and identifiers, profiles and guardian/child links; exercise, study, reading and task records; private study/reading document uploads; optional AI requests and responses sent through configured Edge Functions; device-level selected app identifiers and a server-authoritative screen-time credit ledger; subscription and payment status; and optional crash/analytics SDKs. Mac configured website addresses are handled locally. Source docs identify Supabase, RevenueCat, Tap, Apple and Google billing, Sentry and Amplitude integrations. The configured AI processor identity, production settings, data-region contracts, backup retention, refund SLA and legal operator were not verified. See the repository’s existing `docs/legal-privacy-drafts.md` for the detailed source inventory; its marked owner review items remain open.

## Commercial and operational blockers

1. **Commercial launch blocker:** approved legal entity/operator name and address, launch markets, public domain, monitored privacy/support contact, final privacy policy and final terms.
2. **Commercial launch blocker:** configure and test Supabase waitlist storage, distinct HMAC secrets, email provider, sender domain and inbox. Do not accept entries until all are ready.
3. **Commercial launch blocker for downloads:** verify Android application ID and Play listing. Re-sign/rebuild/notarize and Gatekeeper-test macOS before publishing a DMG. Set release manifest fields only from signed production artifacts.
4. **Commercial launch blocker for store submission:** finalize Apple/Google privacy and data-safety forms, account deletion declaration, app metadata, support/privacy URLs and accessibility review.
5. **Important:** connect monitoring, configure an approved analytics project only after consent/privacy review, and add official Google Play branding assets when a real listing exists.

No external store submissions, email sends, cloud migrations or deployments were performed in this work.
