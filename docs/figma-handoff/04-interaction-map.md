# Interaction map

`interactions.json` is the canonical control-by-control prototype map. It contains **331 interaction records** across all 84 screen IDs: each authored screen action is represented, with 30 additional shared, platform, confirmation, and state controls. `screenActionCoverage` records the number of inventory actions covered; the remaining records make implicit controls explicit.

## Record contract

Each record specifies:

- `interactionId`: stable `INT-{SCREEN}-{NN}` reference.
- `sourceScreenId`: existing ID from `screens.json`.
- `elementName` and `elementType`: control to place or state to model.
- `trigger`: tap/click, submit, selection, gesture, or dismissal.
- `destinationScreenIds`: zero or more existing screen IDs; `[]` means an in-place state/service action.
- `interactionBehavior`, `transitionType`, `conditions`, `stateChanges`, and `expectedFeedback`.
- `prototypeMethod`: native Figma variables/connections where sufficient, or Figma Make/manual configuration for branching logic.

## Wiring rules

1. Use screen IDs as frame names and Figma variables for role, platform, theme, permissions, activity status, credits, and consent.
2. Route changes use **Navigate to**. In-place changes use **Change to** on a component variant or a variable update. Sheets/dialogs use overlay presentation and have close, outside-dismiss, and explicit cancel outcomes where the app supports them.
3. Keep error, loading, empty, permission-denied, pending, and success outcomes attached to the initiating interaction. Do not make all buttons navigate to a generic success frame.
4. A permission choice changes the simulated permission state only. It must not assert actual OS authorization or enforcement.
5. A successful activity completion changes the relevant activity state once. The credit result depends on the server response simulation and can be awarded, pending guardian review, capped, disabled, ineligible, or pending sync.
6. Credit spending is disabled unless `walletStatus = confirmed` and `availableMinutes >= requestedMinutes`. Offline mode can queue activity completion but cannot authorize spending.
7. Each destination ID must exist in `screens.json`. The handoff validator checks this. A component state may be a destination only if it is named in the interaction’s behavior and a corresponding variant is listed in the screen inventory.

## Interaction families

| Family | Typical controls | Prototype treatment |
|---|---|---|
| Navigation | Dock, desktop rail, section tabs, feature tiles, back/close | Navigate to canonical frames. Preserve role/module visibility variables. |
| Forms | Sign-in, pairing, task/book/plan editors, waitlist | Field component variants for focus/error/disabled; Submit changes to loading, then simulated outcome. |
| Session controls | Start, pause, resume, finish, cancel | In-place session component states; finish routes to completion view. Cancel opens confirmation if present. |
| Permission controls | OS settings CTA, selection authorization, retry | Navigate to platform setup variants, then update only the mock permission variable. |
| Focus and credit controls | Start Focus, choose targets, unlock/spend, stop | Simulate reservation/settlement; separate “saved” selection from “active enforcement.” |
| Dialogs and sheets | Confirm, filters, notices, guardian decision | Overlay component variants; explicit close/cancel/confirm. |
| AI | Prompt, consent, send, accept/reject proposal | Figma Make recommended for variable text and conditional responses; native Figma for fixed demo branches. |
| Profile/family | Switch profile, assignments, approvals, pairing | Change `activeRole` and profile fixture; separate child wallet variables. |
| Website | Waitlist, confirmation link, preference management, support | Web-only flow frames; form/API outcomes are simulated, never send real email. |

## Required feedback for actions

- **Pending:** visible busy state with duplicate submission prevented.
- **Validation:** field-level error plus retained user input.
- **Success:** confirmation and refreshed summary/ledger/progress state.
- **Failure:** plain-language explanation, retry or safe return path.
- **Cancellation:** return to prior view and preserve or discard draft according to the app behavior recorded per interaction.
- **Unsupported platform:** explain what remains available and do not show an active blocker state.

For the exact source element, trigger, condition, transition, expected feedback, and destination set, use `interactions.json`. Flow-owned connections must also match `flows.json` and the Mermaid diagrams.
