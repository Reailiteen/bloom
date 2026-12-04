# Design Review: Bloom app-wide redesign

Reviewed against: the user-provided app-wide UI/UX redesign brief
Direction: warm, calm, pillar-first product UI
Date: 2026-12-04

## Screenshots captured

The reviewed copies are in this folder's `screenshots/` directory. The handoff package retains the capture manifest and canonical originals at `docs/figma-handoff/screenshots/`.

| Capture | View |
|---|---|
| `screenshots/AUTH-SIGN-IN/ios-simulator/AUTH-SIGN-IN--AUTH-SIGN-IN--V01.png` | iPhone 17 Pro simulator, Light, English |
| `screenshots/AUTH-PASSWORD-RESET/ios-simulator/AUTH-PASSWORD-RESET--AUTH-PASSWORD-RESET--V03.png` | iPhone 17 Pro simulator, invalid-link state |
| `screenshots/LEGAL-APP/ios-simulator/LEGAL-APP--baseline.png` | iPhone 17 Pro simulator, Legal |
| `screenshots/DESIGN-GALLERY/ios-simulator/DESIGN-GALLERY--DESIGN-GALLERY--V01.png` | iPhone 17 Pro simulator, component gallery |
| `screenshots/AUTH-SIGN-IN/web-desktop/AUTH-SIGN-IN--V01--light-en-1440x1000.png` | Web, desktop, Light, English |
| `screenshots/AUTH-SIGN-IN/web-desktop/AUTH-SIGN-IN--V01--dark-en-1440x1000.png` | Web, desktop, Dark, English |
| `screenshots/AUTH-SIGN-IN/web-desktop/AUTH-SIGN-IN--V01--high-contrast-ar-1.3-1440x1000.png` | Web, desktop, High Contrast, Arabic RTL, 1.3 scale |
| `screenshots/AUTH-SIGN-IN/web-mobile/AUTH-SIGN-IN--V01--high-contrast-ar-1.3-390x844.png` | Web, mobile, High Contrast, Arabic RTL, 1.3 scale |
| `screenshots/DESIGN-GALLERY/web-desktop/DESIGN-GALLERY--V01--light-en-1440x1000.png` | Web, desktop, Light, English |
| `screenshots/DESIGN-GALLERY/web-desktop/DESIGN-GALLERY--V02--dark-en-1440x1000.png` | Web, desktop, Dark, English |
| `screenshots/DESIGN-GALLERY/web-desktop/DESIGN-GALLERY--V03--high-contrast-en-1440x1000.png` | Web, desktop, High Contrast, English |
| `screenshots/DESIGN-GALLERY/web-mobile/DESIGN-GALLERY--V03--high-contrast-ar-1.3-390x844.png` | Web, mobile, High Contrast, Arabic RTL, 1.3 scale |

## Summary

The shared system now uses a warm palette with Light, Dark, and High Contrast tokens. The mobile shell presents Home and available pillars, a labeled Focus action, and grouped More destinations; desktop navigation follows the same grouping. The sampled web and iOS screens are visually coherent, and review corrected duplicate wordmarks on Legal and Password Reset plus missing Arabic sign-in actions. An isolated fictional parent fixture now renders all 80 navigable routes at desktop and mobile viewport sizes without blank pages, error boundaries, redirects, navigation failures, or console errors. That smoke pass does not cover the full role and state matrix, and app-wide acceptance remains open.

## Must complete before acceptance

1. **Review authenticated routes and state variants.** The inventory maps 84 screens, 347 variants, 20 flows, and 331 interactions. The synthetic route smoke pass covers a fictional parent profile only. Verify real role/module gates and loading, empty, error, permission, offline-pending, and role-specific states with isolated fixtures.
2. **Verify native Focus on supported physical devices.** Confirm permission grant/revocation, actual enforcement, and recovery on physical iOS, Android, and macOS builds. Replacing the installed iPhone app is authorized, but the paired iPhone is currently unavailable to developer tooling; no install or data change was made. Its previously observed installed build was 1.0.2 build 4 while this checkout is build 2. No Android device is attached, and this SDK has no emulator binary. Native macOS policy tests passed, but live macOS enforcement was not run.

## Should complete

1. **Expand responsive and accessibility review.** Current web captures use 390×844 and 1440×1000. Review the full route set at mobile, tablet, and desktop sizes, with Arabic/RTL and 1.0/1.15/1.3 display scales. Keyboard-only navigation, screen-reader output, and reduced-motion behavior still need direct checks.
2. **Review runtime appearance modes across product routes.** All three palettes are represented in the gallery, but Light, Dark, and High Contrast have not been visually checked on every authenticated route.

## What works well

- Shared screen, panel, button, field, and typography components read from semantic theme tokens in `src/components/bloom-ui.tsx`; the palettes and contrast utilities live in `src/theme.ts`.
- `src/components/app-shell.tsx` aligns the mobile dock, Focus shortcut, grouped More menu, and desktop rail while retaining existing Expo route destinations.
- RTL-aware text and translation helpers are shared in `src/lib/locale-context.tsx`; the Arabic sign-in capture now includes the recovery, account, and legal actions.
- Legal and Password Reset now render one Bloom wordmark each.
- The legacy UI snapshot is retained under `archive/ui-v1/` and excluded from TypeScript in `tsconfig.json`.
- The synthetic 80-route audit caught empty-string conditional children in Study reflection and Subscription; both now render boolean guards and the sweep is clear.

## Verification

- `npm run typecheck` — passed.
- `npm run lint` — 0 errors; 2 existing unused-state warnings in `src/app/sign-in.tsx:29` (`showFamilyOptions` and its setter).
- `npm run test:unit` — 144 passed.
- `npm run test:growth-features` — 21 passed.
- `npm run test:macos-state` — 7 passed.
- `npm run test:macos-native` — native policy and bridge checks passed; the script exited successfully.
- `BLOOM_TEST_POSTGRES_BIN=/opt/homebrew/bin bash tests/run-schema-local.sh` — 97 migrations, 42 SQL fixtures, and concurrency checks passed against a disposable local database.
- `npm run build:web` — passed.
- `./android/gradlew -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a` — Android debug compile passed in 55 seconds; no device was available for installation or Focus verification.
- Synthetic parent fixture route sweeps — 80/80 navigable routes rendered at 1440×1000 and 390×844; 0 blank pages, error boundaries, sign-in redirects, navigation failures, or console errors.
- `./node_modules/.bin/expo run:ios --device <simulator>` — iOS simulator build succeeded with 0 errors and 5 native warnings (Expo CoreModule visibility and app-extension version mismatch).
- `python3 docs/figma-handoff/references/validate-handoff.py` — passed; all inventory cross-references and 12 canonical screenshot records resolve.
- `git diff --check` — passed.
