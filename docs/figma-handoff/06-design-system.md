# Existing design system

The extracted tokens are in `design-tokens.json`. Source files: `src/theme.ts`, `src/lib/theme-context.tsx`, `src/components/bloom-ui.tsx`, and `src/components/app-shell.tsx`. Use these values as the design baseline. The handoff is not a redesign brief.

## Brand and color

Bloom uses a pale blue-white canvas, navy ink, white/light tinted surfaces, fine cool borders, rounded cards and restrained shadows. Pillar accents are stable semantic identities: Exercise green `#19D96B`, Study blue `#247BFF`, Read violet `#9155F7`, Tasks magenta `#E743C8`. The corresponding deeper text/action shades are `#087A42`, `#1E5EBE`, `#6D35C7`, and `#B21D93`. Use the deeper shades for readable labels and actions; accent fills alone do not replace accessible text contrast.

Shared palette includes ink `#141B35`, muted ink `#586784`, canvas `#F7F9FF`, surface `#FFFFFF`, soft surface `#EDF2FA`, border `#DFE6F1`, strong border `#C6D0E0`, info/focus `#247BFF`, success `#117A48`, warning `#B87914`, and danger `#C14360`. Dark and high-contrast theme values are fully specified under `themes` in JSON; preserve their separate module accents and component states.

## Type, spacing, shape, motion

- Font family is the platform’s native sans fallback; no bundled display typeface. Use monospace only for identifiers/code-like values.
- Type scale: display 32/38, page 26/32, section 20/26, card 17/23, body 15/22, supporting 13/19, caption 11/16 px; weights 400/500/600/700/800.
- Spacing scale is 4 px increments: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Radii: controls 10, fields 12, cards 20, hero 24, sheets 28, pill 999 px.
- Motion source values: press 140 ms, interaction 180 ms, card 220 ms, sheets 240–320 ms, progress 300 ms. Respect reduced-motion mode.

## Shared components to build first

| Figma component | Existing behavior / source |
|---|---|
| `Bloom / Screen` and `Desktop Content` | Safe-area mobile content and bounded desktop width (`bloom-ui.tsx`). |
| `Bloom / Panel` | Bordered shared surface/card. |
| `Bloom / Button` | Primary, secondary, tertiary, destructive, busy, disabled, hover, focus. |
| `Bloom / Field` | Default, focused, error, helper, disabled; label, hint and validation feedback. |
| `Bloom / Module Tile` | Pillar-colored entry point with icon and supporting copy. |
| `Bloom / Empty State` and `Status Banner` | Empty, loading/recovery and info/success/warning/danger states. |
| `Bloom / Progress Bar` | Labeled goal/progress indicator. |
| `Bloom / Mobile Dock` | Home plus visible/assigned pillars. |
| `Bloom / Desktop Rail + Section Tabs` | Persistent desktop destinations and in-pillar navigation. |
| `Bloom / Header + Space Selector + Notices` | Profile context, space selection and in-app notice/reminder popover. |
| `Bloom / Route Overlay` | Shared back/close presentation on selected detail/settings routes. |
| `Bloom / Dialog and Sheet` | Confirm, filter and destructive action surfaces. |
| `Bloom / Session Controls` | Start/pause/resume/finish/cancel and status variants. |
| `Bloom / Focus Permission Card` | OS-specific explanation and status. |
| `Bloom / Reader` | Private file viewer states, with platform support constraints. |

Use MaterialIcons from `@expo/vector-icons`. Use `BloomMark`/`BloomWordmark` from `bloom-ui.tsx`. Existing botanical fields, workspace objects and pillar artwork live under `src/assets/images/bloom/` and `src/assets/bloom-images.ts`. Do not add music visuals, human/animal facial imagery, or unrelated illustration styles.

## Theme and responsive rules

Build Light, Dark, and High Contrast variants for shared components and representative frames. Persisted theme and display scale are device settings; scale options are 1.0, 1.15, and 1.3. Mobile uses a safe-area layout with a five-destination floating dock (Home plus visible/assigned pillars). At desktop widths (web/Tauri; shell breakpoint around 1024 px), use the persistent rail; compact rail below 1100 px and section tabs inside pillars. Bound content width. Activity, Family, Progress, and Devices use multi-column layouts in selected wide views. Workout, reader and selected Study sessions are immersive and hide the shell.

## Standardization opportunities (recommendations, not current state)

- Model repeated buttons, field feedback, empty/error states, sheet headers, progress, and session controls as Figma components with shared variants.
- Keep route-specific feature cards and data modules separate while reusing the shell, surface, typography and state components.
- Some surfaces are platform-adapted separately (`ios-focus-settings`, `android-focus-settings`, `macos-focus`); use one shared Figma component family with platform variants rather than identical copies.
- Do not assert WCAG contrast compliance from token values alone. No automated contrast report or fresh screen capture was available in this audit.
