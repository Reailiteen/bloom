# ChatGPT Work master prompt — Bloom interactive Figma prototype

You are preparing a high-fidelity, clickable Figma prototype of **Bloom**, the four-pillar personal growth and screen-time management app. Work from the complete `docs/figma-handoff/` package. The prototype is a design artifact only: do not alter the production repository, database, backend, live accounts, or any real data.

## Product in one view

Bloom’s four first-class pillars are **Exercise, Study, Read, and Tasks**. **Focus and Screen Time** are shared services across them. Personal Mode must work without supervision. Family is an optional extension with distinct parent and child profiles, accounts and wallets. macOS uses a Tauri desktop host; iOS/Android are Expo React Native; standalone web is a separate app presentation. A Next.js public marketing/support site is a distinct surface.

The current audit inventory contains **84 unique screen IDs**, **347 listed screen variants**, **20 major journeys**, and **331 mapped interactions**. The screen inventory, flow map and interaction map use stable IDs. Preserve these IDs in frame names/descriptions and use them to connect the work back to the source.

## Required reading order

1. `00-master-overview.md` for scope, terminology, coverage and constraints.
2. `01-application-architecture.md` for clients, service boundaries, data and navigation.
3. `02-screen-inventory.md` and `screens.json` for every screen/variant and exact source/entry/exit/status details.
4. `03-user-flows.md`, `flows.json`, and every referenced `diagrams/*.mmd` for complete journeys.
5. `04-interaction-map.md` and `interactions.json` for each actionable control and result.
6. `05-state-simulation.md` for deterministic variables, events, outcomes and reset.
7. `06-design-system.md` and `design-tokens.json` for current Bloom visual identity.
8. `07-ux-audit.md` for evidence-based issues and separate recommendations. Do not implement its recommendations as current behavior.
9. `08-figma-architecture.md` for pages, frame naming, component reuse and page dependencies.
10. `09-platform-differences.md`, `10-implementation-status.md`, and `references/SOURCE-MAP.md` for capability limits, backend/native evidence and status confidence.
11. `11-figma-execution-plan.md` for build and validation phases.
12. `screenshots/README.md` and `screenshots/manifest.json` for capture limitations and historical image references.
13. The domain notes under `domains/` for pillar and service details.

If an older PRD, old screenshot, or other statement conflicts with the current machine-readable inventory and source evidence summarized here, preserve the current status and label the older statement historical. Do not silently invent behavior to fill a visual gap.

## Non-negotiable product behavior

- One server-authoritative credit ledger is shared across all four pillars and devices. Every reward is idempotent; Focus cannot award a second reward for an activity it supports.
- Offline activities remain pending until server acceptance. A cached balance must never authorize offline spending.
- Device-specific target selections and permissions remain device-specific where the OS requires it.
- Distinguish selected targets, OS authorization, connected service, active enforcement, and unsupported platform. Never imply saved configuration is active enforcement.
- Parent and child profiles keep separate accounts and wallets. Family reveals only explicitly permitted information. Child Study tutor questions/answers are private.
- AI depends on consent/eligibility, provider configuration, quota, network, and server deployment. Use curated fictional responses; never call a live model or upload real material.
- Billing products, prices, currency, checkout and entitlements depend on current provider/catalog configuration. Use fictional examples and clearly label them.
- iOS/Android/macOS native enforcement still needs physical verification. Standalone web and Windows blocking are unsupported. Do not draw a fabricated browser extension or pretend the OS permission was granted.
- Integrated PDF/EPUB reading is listed for web only; show a clear platform-specific state.
- Push notification delivery/inbox is not connected to the current header. The current UI is an in-app notices/reminders popover; prototype only that visible scope.
- Do not show Organization Mode, camera-based exercise feedback, Reading audio/clubs, or Study mastery maps/groups as implemented. If shown on `13 — Future Features`, visibly label each concept as proposed/future.

## Design requirements

Preserve the current Bloom system from `design-tokens.json`: pale blue-white surfaces, navy text, rounded cards, understated borders, native sans typography, MaterialIcons, and the four semantic pillar colors (Exercise green, Study blue, Read violet, Tasks magenta). Build Light, Dark, and High Contrast variants. Reuse shared components across domain pages. Use platform layouts from the handoff: mobile dock; desktop rail and section tabs; immersive session/reader screens. Follow display-scale, reduced-motion, and focus-state variants. Do not add music or human/animal face imagery.

## Figma workspace to create

Create the user’s requested pages with these exact names:

`00 — Design System`; `01 — Application Architecture`; `02 — Authentication and Onboarding`; `03 — Home and Dashboard`; `04 — Screen Time and Credits`; `05 — Study`; `06 — Exercise`; `07 — Reading`; `08 — Tasks`; `09 — Family and Guardian`; `10 — Settings and Synchronization`; `11 — Subscriptions`; `12 — Shared Components and States`; `13 — Future Features`; `14 — Complete Interactive Prototype`.

Also create `15 — Public Website` because the current repository contains a separate Next.js public site. Do not blend its routes into the signed-in app’s navigation.

Build shared components once on pages 00 and 12 and use instances elsewhere. Name each screen frame `SCREEN-ID / platform / role / state`, and include its `variantId` and source paths in frame description. Use component naming `Bloom / Component / Variant`. Match frame state and action outcome to the JSON maps.

## Prototype construction

1. Start with the shared component library and shell. Confirm a mobile and desktop sample before bulk drawing.
2. Create all 84 screen IDs and account for all 347 variants as explicit frames or component variants. Do not duplicate route screens for shared overlays; use component variants/overlays.
3. Create every one of the 20 flow start points, ordered steps, branch outcomes, cancellation and completion state from `flows.json` and its Mermaid file.
4. Wire all 331 interactions from `interactions.json`. Navigation goes to a valid screen ID. In-place actions update a variable or component state and show the specified feedback. Forms must show pending, validation, success or recovery.
5. Use deterministic, clearly fictional fixtures and a `Reset demo` control as specified in `05-state-simulation.md`. Make sure the reset restores roles, wallets, activities, approvals, permissions, selected targets, offline queue, subscription, notices and AI consent.
6. Use Figma native connections/variables for normal navigation, fixed branch variants and overlays. Use Figma Make or manual configuration for dynamic arithmetic, timers, editable lists, AI chat, and sync conflicts. If Make is unavailable, implement a curated fixed branch, not a real backend.
7. Connect primary journeys from `14 — Complete Interactive Prototype`, but make each domain page independently reviewable. Add clear platform/role/theme entry links.

## Validation before delivery

Run every checklist item in `11-figma-execution-plan.md`. At minimum, verify all screen IDs, variants, flow destinations, interaction sources/outcomes, and Mermaid references; test successful completion plus cancellation, error/retry, offline pending, permission-denied, unsupported platform, parent/child, and reward-result paths. Confirm the offline spending restriction and reward idempotency. Ensure no real personal data, secrets, copied production records, fabricated capability claims, or non-current roadmap items are presented as real.

## Deliverable

Return an editable Figma file containing the pages, component library, interactive journey starts, and a reset mechanism. Include the Figma link, a frame/variant index keyed to the provided IDs, the journeys you exercised, any deliberately deferred variants, and known simulation limitations. If current screenshots cannot be captured, keep the source-code and historical-reference notes visible as references; do not pretend they are fresh captures.
