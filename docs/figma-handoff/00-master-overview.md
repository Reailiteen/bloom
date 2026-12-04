# Bloom — Interactive Prototype Handoff

**Source inventory baseline:** 2026-12-02
**Visual evidence update:** 2026-12-04
**Audit scope:** Current repository working tree. This handoff package records behavior and visual evidence; the app redesign is implemented in `src/`.

## Purpose

This package is the source of truth for building a clickable, high-fidelity Figma prototype of Bloom without changing the production application. It describes verified application behavior, the public website, backend-supported capabilities, platform boundaries, known gaps and proposed UX improvements. Read `12-chatgpt-work-master-prompt.md` when handing the package to another AI agent.

## Coverage at a glance

| Area | Verified scope | Inventory |
|---|---|---|
| Product app | Expo Router React Native app on iOS/Android; shared web app and macOS Tauri host | 46 Expo route files, mapped in `screens.json` |
| Pillars | Exercise, Study, Read, Tasks | 34 pillar views; Home, Activity, Progress and Credit History are inventoried separately |
| Shared services | Auth, onboarding, Focus, credits, devices/sync, family, subscription, AI, social, account | Included in screen, flow and interaction maps |
| Public website | Separate Next.js public marketing, waitlist and support surface | 19 page routes, plus the not-found fallback |
| Backend/native | Supabase schema, RPCs/Edge Functions, iOS Screen Time, Android blocking module, macOS Tauri/native services | Summarized in `01`, `09` and `10`; source map in `references/` |
| Design system | Source tokens, component patterns, themes and responsive shell | `06-design-system.md` and `design-tokens.json` |

The machine-readable inventory contains **84 unique screen IDs**, **347 explicitly listed screen variants**, **20 user flows**, and **331 mapped interactions**. The interaction set covers all 301 authored screen actions plus 30 additional shared/conditional controls. Variant count includes state, role, platform and responsive layout variants listed in `screens.json`; it is a prototype planning count, not a count of production routes or every possible field value. The design token inventory describes **15 reusable component families**.

## Screenshot status

On 2026-12-04, anonymous/sample-state screens were captured on an iPhone 17 Pro simulator and local Chromium at 1440×1000 and 390×844. The set covers Light, Dark, High Contrast, Arabic RTL, and 1.3 text scale on Sign-in and the development gallery, plus Legal and invalid Password Reset on iOS. These focused captures do not cover authenticated product workflows or physical Focus permissions/enforcement. See `screenshots/README.md` and `screenshots/manifest.json`.

## Audit milestones

1. Repository and documentation inventory; current working-tree baseline recorded.
2. Route, variant, backend/native and platform analysis; 84-screen inventory built.
3. Journey and control mapping; 20 Mermaid flows and 331 interaction records built.
4. Design tokens, UX evidence, page architecture, state simulation and handoff prompt prepared.
5. Cross-reference validation passed with `references/validate-handoff.py`.
6. iOS simulator and desktop/mobile web visual review found and fixed duplicate wordmarks on Legal and Password Reset and missing Arabic sign-in actions; 12 reviewed captures now resolve in the screenshot manifest.

## How to read the package

1. `01-application-architecture.md` explains the app surfaces, data boundaries and build/runtime variants.
2. `02-screen-inventory.md` is the human-readable index; `screens.json` is the canonical field-level inventory.
3. `03-user-flows.md` and `flows.json` define end-to-end journeys and branches. Mermaid diagrams are under `diagrams/`.
4. `04-interaction-map.md` and `interactions.json` connect controls to destinations, states and feedback.
5. `05-state-simulation.md` defines deterministic prototype data and reset behavior.
6. `06-design-system.md` and `design-tokens.json` preserve the implementation’s visual language.
7. `07-ux-audit.md` separates current behavior from recommended improvements.
8. `08-figma-architecture.md` and `11-figma-execution-plan.md` specify the Figma file structure and construction order.
9. `09-platform-differences.md` and `10-implementation-status.md` prevent unsupported behavior from being presented as live.
10. `12-chatgpt-work-master-prompt.md` gives a self-contained build brief for the Figma agent.

## Coverage checklist

- [x] Authentication, account recovery, child pairing/linking and onboarding.
- [x] Home, pillar catalog, hidden/assigned modules and shared navigation.
- [x] Exercise plans, library, details, sessions, activity and progress.
- [x] Study legacy and modern workspace, subjects, weekly plan, practice, exams, tutor, documents and learning checks.
- [x] Reading library, discovery, sessions, progress, notes, files and reader-platform limits.
- [x] Tasks, projects, task Focus and AI breakdown.
- [x] Screen-time credits, earning rules, purchase/unlock, ledger and offline pending behavior.
- [x] Focus rules, schedules, manual Focus, app/site selections and permission branches by OS.
- [x] Guardian/child roles, household, assignments, controls, approvals and profile switching.
- [x] Devices, remote status, sync and account settings.
- [x] Billing providers, subscriptions and conditional payer/child experience.
- [x] AI movement coach, Study tutor, document help, task breakdown and reading reflection.
- [x] Competition/social flows, invites and guardian approval.
- [x] Header notices/reminders and notification implementation gap.
- [x] Separate public website, waitlist, support, privacy, terms and deletion flows.
- [x] Supabase migrations/functions, shared UI, native modules, Tauri services and PRDs.
- [x] Screenshot feasibility and existing reference capture provenance documented.

## Evidence and confidence

**Verified from code:** route registration, rendered UI branches, handlers, capability gates, Supabase calls, native adapters, theme tokens, responsive shell and current docs/PRDs.
**Not verified live:** account-specific data, active provider/catalog configuration, email delivery, production Edge Function state, actual native permission prompts, cross-device enforcement, restart recovery or any physical-device behavior. Do not simulate those as guaranteed facts.

The repository has pre-existing uncommitted edits. The audit includes the current checked-out content (including the visible reward-offer admin control) and avoids changing or reverting any pre-existing file. No secrets, environment values, real account records, or production data were copied into this handoff.

## Prototype principles

- Make Bloom’s four pillars and shared Focus/credit model legible without forcing users through a blocker setup path.
- Model server-authoritative balances, approvals, idempotent reward outcomes and offline pending states as explicit prototype data.
- Show platform-specific enforcement readiness and setup as simulation only; never label a saved selection as active enforcement.
- Keep guardian and child wallets separate. Show only explicitly shared child summaries.
- Retain Bloom’s existing colors, rounded calm surfaces, native sans typography and restrained botanical/product imagery.
- Do not add music, human or animal facial imagery, invented product features, or real private data.
- Present roadmap items only as clearly labeled future concepts, not as implemented screens.
