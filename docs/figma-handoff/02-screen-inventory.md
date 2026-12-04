# Complete screen inventory

`screens.json` is canonical and contains every field requested for each unique screen ID: purpose, domain, platforms, roles, source files, entry/exit points, visible information, components, actions, navigation destinations, permissions, backend dependencies, implementation status, evidence and explicit variants.

## Screen families

The inventory contains 84 unique IDs: 64 authenticated/product app views and 20 public website/route-fallback views. The public website has 19 `page.tsx` routes; the not-found view is a separate Next.js fallback. The Expo route coverage array maps all 46 route files, including layouts and shared dynamic routes, to their owning screen IDs.

| Family | Screen IDs | Main sources |
|---|---|---|
| Authentication and first run | `AUTH-SIGN-IN`, `AUTH-PASSWORD-RESET`, `LEGAL-APP`, `ONBOARDING` | `src/app/sign-in.tsx`, `reset-password.tsx`, `legal.tsx`, `(app)/onboarding.tsx` |
| Home and shared navigation | `HOME`, `APP-CATALOG`, `MODULE-FALLBACK`, `NOTIFICATIONS-POPOVER` | tab routes, `src/components/home-dashboard.tsx`, `app-shell.tsx` |
| Progress and credits | `ACTIVITY`, `PROGRESS`, `CREDIT-HISTORY` | `(tabs)/activity.tsx`, `progress.tsx`, `credit-history.tsx` |
| Exercise | `EXERCISE-HOME`, `EXERCISE-LIBRARY`, `EXERCISE-DETAIL`, `WORKOUT-PLAN-EDITOR`, `EXERCISE-WORKOUTS`, `WORKOUT-SESSION` | `pillar-home-screen.tsx`, `library.tsx`, `exercise/[id].tsx`, `new-plan.tsx`, `workouts.tsx`, `session.tsx` |
| Study | `STUDY-TODAY`, `STUDY-SUBJECTS`, `STUDY-SUBJECT-WORKSPACE`, `STUDY-WEEKLY-PLAN`, `STUDY-PRACTICE`, `STUDY-MOCK-EXAMS`, `STUDY-TUTOR`, `STUDY-DOCUMENTS`, `STUDY-DOCUMENT-HELP`, `STUDY-PROGRESS`, `STUDY-LEARNING-CHECK`, `STUDY-ACTIVE-SESSION`, `STUDY-SESSION-COMPLETE` | `growth-module-screen.tsx`, `study-*` components, `growth-feature-panels.tsx` |
| Reading | `READ-TODAY`, `READ-LIBRARY`, `READ-ITEM-FORM`, `READ-ITEM-DETAIL`, `READ-DISCOVER`, `READ-PROGRESS`, `READ-NOTES`, `READ-DOCUMENT-LIBRARY`, `READ-PRIVATE-READER`, `READ-SESSION`, `READ-SESSION-COMPLETE` | `read-module-screen.tsx`, `growth-document-panels.tsx`, native/web reader adapters |
| Tasks | `TASKS-TODAY`, `TASKS-PROJECTS`, `TASKS-FOCUS`, `TASKS-BREAKDOWN` | `growth-module-screen.tsx`, `growth-feature-panels.tsx` |
| Focus/devices | `FOCUS-HOME`, `MANUAL-FOCUS`, `FOCUS-ROUTINES`, `DEVICE-INVENTORY`, `DEVICE-DETAIL` | `focus.tsx`, platform Focus settings, `devices.tsx`, `device-detail.tsx` |
| Profile/settings/family | `SETTINGS`, `PROFILE`, `ACCOUNT`, `PRIVACY`, `PROFILE-SWITCH`, `FAMILY-OVERVIEW`, `FAMILY-CHILD`, `CHILD-COACHING`, `CHILD-COMPETITIONS` | `(tabs)/settings.tsx`, `account.tsx`, `privacy.tsx`, `profile-switch.tsx`, family routes |
| AI/social/billing | `MOVEMENT-COACH`, `COMPETITIONS`, `COMPETITION-INVITE`, `SUBSCRIPTION` | `coach.tsx`, `competitions.tsx`, `competition-invite.tsx`, `subscription.tsx` |
| Internal reference | `DESIGN-GALLERY` | `src/app/design-system.tsx`, `src/components/design-system-gallery.tsx` |
| Public website | `WEBSITE-HOME`, `WEBSITE-FEATURES`, `WEBSITE-HOW-IT-WORKS`, `WEBSITE-FAQ`, `WEBSITE-WAITLIST`, `WEBSITE-WAITLIST-VERIFY`, `WEBSITE-WAITLIST-MANAGEMENT`, `WEBSITE-DOWNLOADS`, `WEBSITE-IOS`, `WEBSITE-CONTACT`, `WEBSITE-SUPPORT`, `WEBSITE-DELETE-ACCOUNT`, `WEBSITE-PRIVACY`, `WEBSITE-TERMS`, `WEBSITE-COOKIES`, `WEBSITE-LABELS`, `WEBSITE-LEGACY-DOWNLOAD`, `WEBSITE-PRIVACY-ALIAS`, `WEBSITE-TERMS-ALIAS`, `WEBSITE-NOT-FOUND` | `website/app/**` and `website/src/components/**` |

## Dynamic routes and component states

Expo Router’s paths do not equal the view count. The route `/apps/study/[section]` renders separate views for subjects, practice, exams, tutor, plan, progress, resources, document help, learning checks, active sessions and completion. `/apps/read/[section]` contains library, discovery, item, add/edit, notes, session and completion views. `/apps/tasks/[section]` contains today, projects, Focus and breakdown. These are separate screen IDs in the JSON even though they share a route file.

Exercise home, Focus and Reading item detail also change sections or tabs in place. Those are listed as `variants` on their owning IDs. Modal/sheet states (workout filters and exercise details, confirmations, notices and guardian review) are documented as variants/interactions, not duplicated route screens unless they have an independent destination.

## Inventory rules

- An ID represents a unique visual view with a distinct purpose/navigation context.
- A `variantId` represents a materially different state/layout/role or platform branch under that screen. The exact 347 listed variants are the count used in the overview.
- Loading, empty, stale, error, validation, saving, consent, permission-denied, child-read-only, and reward-result states are included where the code renders them.
- `routeCoverage` includes layout files as `kind: layout`; layouts are not counted as visual screens.
- Website API handlers and database functions are backend dependencies, not screens. Redirect aliases and the not-found fallback are inventoried to preserve public routes.
- “Fully implemented” describes the listed UI/service slice in code. It does not claim production configuration or physical native verification.
- A screen may be partially implemented even when its core route and happy path are wired, because provider, permission, deployment or platform work is still required.

For screen-specific entry/exit points, permissions, backend dependencies and status evidence, use the JSON rather than inferring from the table above.
