# Product pillar domain notes

## Shared contract

Exercise, Study, Read and Tasks are first-class personal areas. Each has its own domain records, progress and reward eligibility, while Screen Time credits are shared. The client may collect activity input, but the server decides eligible credit outcomes. `screens.json` has all screen-level paths and variants; `flows.json` has the principal completion paths.

## Exercise

- Screens: `EXERCISE-HOME`, `EXERCISE-LIBRARY`, `EXERCISE-DETAIL`, `WORKOUT-PLAN-EDITOR`, `EXERCISE-WORKOUTS`, `WORKOUT-SESSION`.
- Verified source: `src/lib/bloom.ts`, `src/lib/exercise-records.ts`, `src/components/pillar-home-screen.tsx`, `src/app/(app)/session.tsx`, `src/app/(app)/new-plan.tsx`.
- Journey: select or create a plan → start time/repetition-based session → pause/resume or cancel → finish → show saved result and authoritative reward outcome.
- Do not model camera form checking, rep counting, wearables, or coach-generated plan mutation as shipped. The movement coach can return a proposal that remains user-reviewed.

## Study

- Screens: `STUDY-TODAY`, subject/workspace/weekly plan, practice, mock exam, tutor, documents/help, progress, learning check, active session and completion IDs in `screens.json`.
- Verified source: `src/lib/study-workspace.ts`, `src/lib/growth-ai.ts`, `src/components/independent-study-panel.tsx`, `study-tutor-workspace.tsx`, `growth-feature-panels.tsx`.
- `EXPO_PUBLIC_BLOOM_STUDY_WORKSPACE === 'true'` selects modern workspace behavior; legacy layout remains a distinct variant.
- Model consent, adult/guardian eligibility, provider wait, quota/error, source-cited document response, plan proposal review, exam answer recovery and unfinished activity as separate states. No generic AI completion state.

## Read

- Screens: `READ-TODAY`, `READ-LIBRARY`, `READ-ITEM-FORM`, `READ-ITEM-DETAIL`, `READ-DISCOVER`, `READ-PROGRESS`, `READ-NOTES`, `READ-DOCUMENT-LIBRARY`, `READ-PRIVATE-READER`, `READ-SESSION`, `READ-SESSION-COMPLETE`.
- Verified source: `src/components/read-module-screen.tsx`, `src/components/growth-document-panels.tsx`, `src/components/reading-document-view.web.tsx`, `.native.tsx`.
- Core paths: create/select reading item → log a server-timed session → save progress/notes/reflection. Public-domain discovery and private document library are distinct.
- Integrated authorized PDF/EPUB formats are explicitly listed for web in `src/lib/module-manifest.ts:62-64`. Do not promise native viewing or DRM support.

## Tasks

- Screens: `TASKS-TODAY`, `TASKS-PROJECTS`, `TASKS-FOCUS`, `TASKS-BREAKDOWN`.
- Verified source: `src/components/growth-module-screen.tsx`, `growth-feature-panels.tsx`, `src/lib/growth-modules.ts`.
- Create/edit task and project/checklist state; optional task-linked Focus; completion can be reward-eligible when server rules allow; AI breakdown remains an editable proposal until applied.
- Preserve due date, status, draft, saved and completion states. Do not imply calendar integrations or adaptive scheduling absent from current scope.

## Reward display across pillars

Each activity should resolve to one of the outcomes in `05-state-simulation.md`; Focus time supporting an activity must not create a second reward. Show balance updates only after server acceptance. Pending offline work is visible as pending and must not increase spendable credits.
