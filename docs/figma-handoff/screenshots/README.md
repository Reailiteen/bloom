# Screenshot references

## Current simulator and browser captures

On 2026-12-04, the app was captured on an iPhone 17 Pro simulator (iOS 26.2) and in local headless Chromium at desktop and mobile web viewports:

- iOS simulator: Sign-in, legal disclosures, the invalid password-reset-link state, and the development-only design-system gallery in Light mode.
- Standalone web: Sign-in and the design-system gallery at 1440×1000 and 390×844; Light, Dark, High Contrast, and Arabic RTL at 1.3 display scale are represented.
- Screenshots contain no authenticated account, family, or child data. The Arabic invalid-link copy is fictional.
- A duplicate Bloom wordmark found on Legal and Password Reset was removed and both screens were recaptured.

These are focused visual captures, not a full route/state review or physical-device acceptance. Authenticated product routes, Android, macOS, and physical iOS/Android/macOS Focus permission/enforcement were not verified. The capture list and metadata are in `manifest.json`.

## Historical references found

The repository contains image references dated 2026-11-21 under `.design/bloom-superapp-redesign/screenshots/` for Home, Study, Read, Tasks, Activity, Devices, Family, Focus (light/dark), Progress, and Settings (light/dark/high contrast). `docs/qa/PHYSICAL_VERIFICATION.md` states that physical verification remains pending. These images were not copied into this package because their exact build and account/data provenance could not be confirmed. Use them only after a local owner reviews them for privacy and confirms the source build; they are not current acceptance evidence.

## Re-capture instructions

On a machine with local browser automation enabled or a booted simulator, launch a clean demo/test account with fictional content, capture each screen/variant/platform, and save as `screenshots/{SCREEN-ID}/{platform}/{SCREEN-ID}--{variantId}.png`. Record capture date, app revision/build mode, platform/viewport, theme, demo role, and whether the image is current or historical in `manifest.json`. Do not capture real family/patient data, account identifiers, secrets, or personal notifications.
