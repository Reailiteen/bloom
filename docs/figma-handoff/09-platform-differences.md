# Platform differences

Bloom shares much of its Expo UI, but permission, navigation, reader support and blocking enforcement differ by host. Figma should model the difference as an explicit platform variant and never infer enforcement from saved settings.

| Platform | Shell and navigation | Focus/blocking | Reading files | Verification status |
|---|---|---|---|---|
| iOS | Expo React Native, mobile safe areas and floating Home/pillar dock; immersive reader/workout/session views. | Family Controls / Screen Time authorization; apps/sites/categories are device-scoped. Native extensions and route/session lifecycle exist. | Integrated PDF/EPUB reader is not listed as supported on native iOS; use platform support state/open path shown in source. | `device-support-matrix.ts` marks physical verification open for signed iPhone/iPad, countdown expiry, restart, revocation and reconnect. |
| Android | Expo React Native, mobile dock; native Accessibility/Usage permission setup. | Accessibility Service needed for app blocking; routines and target selections are device/profile scoped. | Native integrated PDF/EPUB reader is not listed as supported. | Physical verification open for countdown, restart, permission change and reconnect; no authorized device noted. |
| macOS (Tauri) | Shared web export within Tauri host; persistent desktop rail, section navigation, wide layouts and keyboard shortcuts. | Accessibility and System Extension/Login Items approval; app and website protection via native services; status is based on native monitor/policy reports. | Web reader surface available in host where supported. | Device matrix leaves signed-build acceptance open for specified app targets, early finish settlement, restart and permission behaviors. |
| Standalone web | Expo web app; at desktop width persistent rail and bounded content. Public Next.js site is separate. | App and website blocking unsupported; no packaged browser extension. Focus may be shown as unavailable/context only. | `module-manifest.ts` explicitly lists PDF/EPUB formats for web. | No physical enforcement applies. Browser/OS file behavior may differ by runtime and was not captured live. |
| Windows | Web responsive UI may open in a browser; no supported Windows native client/enforcement path. | App and website blocking unsupported. Roadmap concepts are not implemented. | Web reader is browser feature-dependent; do not imply Windows enforcement. | No Windows verification path. |

## Prototype behavior by platform

- Selecting a platform updates shell layout and capability copy. Never change the user’s actual OS settings.
- Model permission steps as screens with a mock “Continue as authorized” and “Deny/Not now” branch. Add a reset to `unknown`/`denied`.
- Show three distinct statuses: **selected** (local preferences), **authorized/connected** (permission and native service), **active** (enforcement confirmed). “Saved” alone cannot mean “protected.”
- Unsupported web/Windows paths should display the actual unsupported state and available non-enforcement UI; do not fabricate an extension install or Settings screen.
- Distinguish macOS desktop host from a normal browser at the same screen width.
- Keep module screens available across platforms only where route manifest says so; annotate file viewing as platform-specific.

## Evidence files

- Capability matrix: `src/lib/device-support-matrix.ts`.
- Pillar and reader manifest: `src/lib/module-manifest.ts`.
- Blocking bridge/web fallback: `modules/bloom-blocking/src/BloomBlockingModule.ts`, `BloomBlocking.types.ts`, `BloomBlockingModule.web.ts`.
- Native platform layers: `modules/bloom-blocking/ios/`, `modules/bloom-blocking/android/`, `src-tauri/`.
- Specific setup screens: `src/components/ios-focus-settings.tsx`, `android-focus-settings.tsx`, `macos-focus.tsx`, and `src/app/(app)/focus.tsx`.
- Human-oriented verification notes: `docs/macos-verification.md`, `docs/repository-audit-2026-11-26.md`, and platform tests under native module paths. Historical verification is not equivalent to current signed-build acceptance.
