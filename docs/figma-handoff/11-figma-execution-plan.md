# Figma execution plan

Build the prototype in milestones so the visual system, product rules, and navigation are validated before every state is wired. No milestone changes production code.

## Milestones

### M0 — Import and audit the handoff

- Read `00` through `12`, `screens.json`, `flows.json`, `interactions.json`, `design-tokens.json`, domain notes, Mermaid sources, and screenshot notes.
- Use `SCREEN-ID` as the canonical frame identity. Confirm 84 IDs, 347 listed variants, 20 flows, and 331 interactions.
- Verify current/future labels, platform capability rules, and separate personal/guardian/child data fixtures.
- Treat existing Figma artifacts or old screenshots as references only until their provenance and relation to current code are reviewed.

### M1 — Establish Figma library and responsive shell

- Create page `00 — Design System`; import exact tokens and all three themes.
- Build common shell, mobile dock, desktop rail/section tabs, forms, buttons, cards, status, progress, sheets, reader/session controls.
- Validate a small Home, Focus, Study, and Settings sample at mobile and desktop sizes before proceeding.
- Keep current screenshots absent if capture prerequisites are unavailable; use source references and clearly marked historical imagery instead.

### M2 — Draw screens and variants by domain

- Work through pages `02`–`11`, then `15 — Public Website` using inventory IDs and frame naming convention.
- Draw every unique view and account for each listed variant through explicit frames or component variants.
- Separate route-level screens from overlays/component states; use shared instances to avoid duplicates.
- Annotate each frame with source file, status, role, platform, and `variantId` in the description.

### M3 — Wire journeys and simulate state

- Build the 20 journeys from `flows.json` and the matching Mermaid sources.
- Attach all 331 interaction records to their source element; use `interactions.json` as the detail checklist.
- Configure global variables and deterministic fixtures from `05-state-simulation.md`.
- Test primary completion, cancellation, validation/error, offline pending, unsupported platform, permission denial, role switch, and empty states.
- Keep credit spending disabled in the offline simulation; dedupe rewards by stable activity ID; keep child and parent wallets separate.

### M4 — Quality and handoff review

- Run the cross-file validator below; resolve all missing screen/destination/diagram references.
- Review prototype routes against each screen’s source entry and exit points; review controls by screen coverage.
- Review layouts for themes, display scale, keyboard focus, readable labels, RTL sensitivity, and reduced-motion behavior.
- Confirm the public website is separate, future features are labeled, and no real/private data or unsupported claims appear.
- Record known Figma limitations, any deferred variants, and a link to the final Figma file plus a page/frame export.

## Validation checklist

- [ ] All `screens.json` screen IDs resolve to a Figma frame, alias, or documented non-prototype fallback.
- [ ] Every screen has a start/entry path, or is explicitly a direct-start, fallback, external route, or component-only state.
- [ ] Each of 20 flows has a start, completion, and alternative/cancel outcomes.
- [ ] Each flow destination and interaction source/destination exists in the screen inventory.
- [ ] Every screen `userActions` value is represented in `interactions.json` and connected to feedback or a destination.
- [ ] All 347 listed variants are accounted for or listed as a deliberate deferral.
- [ ] Theme, platform, role, permission, offline, loading/error, empty, and reward outcomes match the package.
- [ ] Credit variables do not allow offline spending or duplicate reward events.
- [ ] A mock child’s wallet/data is separate from its guardian’s; private AI conversations remain private.
- [ ] UI contains no real names, account data, production URLs/tokens, secret values, or patient/family records.
- [ ] UI contains no music or human/animal facial imagery.
- [ ] All pages use a shared component library and current Bloom tokens.

## Final delivery from Figma

Provide the editable Figma file, its prototype start-point URLs, a short list of journeys tested, known deferred states, and a frame map keyed by `screenId`/`variantId`. Keep the handoff package beside the file or attach the whole `docs/figma-handoff/` directory so an offline reviewer can trace every connection.
