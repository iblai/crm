---
description: "Task list for 001-bootstrap-crm: port the first CRM, then apply the spec's changes story by story"
---

# Tasks: Bootstrap the CRM from the first CRM

**Input**: design documents in `specs/001-bootstrap-crm/`: plan.md, spec.md, research.md,
data-model.md, contracts/, quickstart.md, first-crm-reference.md

**Tests**: required. FR-120 gates every change on unit tests with ≥ 95 % line coverage on each
touched file (R5), and FR-122 makes every checkpoint one Playwright test in its journey. Each story
phase writes its new or changed checkpoints and its unit tests before the code.

**Organization**: one phase per user story, in plan.md's delivery order (six slices that each end
green), not strictly by priority: the plan puts US18's every-route checks in slice 1 and the record
stories US11–US13 beside US3 and US4. Each phase header gives the story's priority and slice.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story from spec.md (US1–US18)

## Conventions for every task

- **Port, then change.** T001 copies the first CRM (iblai/crm at 76078ab) whole, so most paths
  below already exist. A task changes only what it names.
- **Unit tests** mirror the source path under `__tests__/` (`components/crm/tag-picker.tsx` →
  `__tests__/components/crm/tag-picker.test.tsx`); `.tsx` tests run in jsdom through
  `__tests__/utils/render.tsx` (T012). "Unit tests first" means new or extended tests, written
  before the change, that leave each listed file at ≥ 95 % lines once the change lands.
- **Journeys**: one test per checkpoint, titled `<id>: <actor> …`, in `e2e/journeys/NN-*.spec.ts`;
  `e2e/coverage.json` and `e2e/COVERAGE.md` change in the same commit ("register"). Records a
  journey creates are `E2E`-named. A platform state the throwaway platform can't produce is stubbed
  at the network boundary (R14).
- **Pending**: a checkpoint that waits on a DM or SDK release is `test.fixme` with a `// fixme:`
  reason and `"status": "pending"` until that release reaches the throwaway platform.
- **Waits for T027**: a task marked so reads a field the DM adds; it merges only once T027's
  release is in production (constitution, Development Workflow), through T138.
- **Done**: a phase is done when the gates of quickstart §2 pass and the pull request's journey run
  (T019) is green and named (Principle VI).
- **Paired checkouts**: DM tasks run in an iblai-dm-pro checkout for this feature, branched from
  `origin/v2`, with paths under `web/ibl-dm-core-apps/ibl-dm-crm-app/`. SDK tasks run in an
  iblai-web-frontend checkout for this feature.
- **(maintainer)**: the task needs rei: a decision, a credential, a Mac or a device.

---

## Phase 1: Setup (port the first CRM and prove the baseline)

**Purpose**: the first CRM, file for file, passing its own checks, on the SDK it will ship with.

- [ ] T001 Copy the first CRM into the repository root: from a clone of iblai/crm, `git archive 76078ab | tar -x -C <repository root>`; the result adds exactly 76078ab's 378 files and changes nothing under `.claude/`, `.specify/` or `specs/` (R1, R14)
- [ ] T002 Prove the copy unchanged: `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm i18n:check`, `pnpm e2e:coverage`, `pnpm test:coverage` and `pnpm build` pass with no edit; keep their output for the pull request (R14)
- [ ] T003 Settle R12 (a new major line of iblai/crm, or a new repository), create the GitHub repository with Actions and a Vercel project with `ENABLE_EXPERIMENTAL_COREPACK=1`, and set the base `v*` tag the release line starts from, since `.github/workflows/release.yml` refuses to run without one (FR-125) (maintainer)
- [ ] T004 Create the throwaway platform's `iblai.env` by running `/iblai-vibe-connect --origin http://localhost:3000` from an empty directory, and move it into the repository root without printing it; the platform must accept `http://localhost:3000` as a return origin (quickstart, Prerequisites)
- [ ] T005 Create the journey accounts with `pnpm e2e:accounts` (`e2e/create-accounts.mjs`): an admin, and a member holding the CRM User role; put the four `PLAYWRIGHT_*` values in the repository's Actions secrets (R4, FR-123) (maintainer)
- [ ] T006 Run the carried journeys on the baseline (`pnpm build && pnpm start`, then `pnpm test:e2e`) and mark each failing checkpoint pending in its `e2e/journeys/*.spec.ts`, `e2e/coverage.json` and `e2e/COVERAGE.md`, with the reason; expected: the five sample and house checkpoints that look for "Upgrade for free" (spec Changes; fixed in T122)
- [ ] T007 Move `@iblai/iblai-js` from 3.1.0 to exactly 3.2.0 in `package.json` and `pnpm-lock.yaml` as a change of its own, re-run every journey, and get T006's pass and pending set back (R2, Principle VI)
- [ ] T008 Remove `@tauri-apps/api`, `@tauri-apps/plugin-opener` and `@tauri-apps/plugin-os` from `package.json` and `pnpm-lock.yaml`; no app code imports them, and `isTauri()` is `lib/iblai/auth-utils.ts`'s own (plan, Primary Dependencies)
- [ ] T009 [P] Delete what the rebuild doesn't carry: `docs/` (folded into spec.md and first-crm-reference.md, and contradicting the code in ten places), and the first CRM's agent setup `CLAUDE.md`, `AGENTS.md` and `.mcp.json`, which describe four languages and the old gates

---

## Phase 2: Foundational (gates, test infrastructure, paired changes)

**Purpose**: Principle VI's gates exist before the first change they judge.

**⚠️ CRITICAL**: T010–T021 block every story. T022–T029 run in other repositories, start now
because a release takes time, and block only the checkpoints and tasks that name them.

### Gates and test infrastructure

- [ ] T010 Add the unit-test environment the OS uses (os@804efb8a) as exact devDependencies in `package.json`: `jsdom` 26.1.0, `@testing-library/react` 16.3.0, `@testing-library/dom` 10.4.0 and `@testing-library/user-event` 14.6.1; the gate covers `.tsx`, and the first CRM tested no component (R5)
- [ ] T011 Rewrite `vitest.config.ts`: tests in `__tests__/**/*.test.{ts,tsx}`, jsdom for `.tsx`, v8 coverage over all app code (`app/`, `components/`, `lib/`, `hooks/`, `providers/`, `store/`, `i18n/`, `proxy.ts`) minus tests, `.d.ts` and `components/ui/`, with a `json` reporter for T013; drop the 13-file list and its 85/70 thresholds (R5)
- [ ] T012 [P] Add `__tests__/utils/render.tsx`: renders with `messages/en.json` through next-intl, a fresh store from `store/iblai-store.ts`, `next/navigation` stubs, and a `fetch` stub that fails the test on any request it wasn't given
- [ ] T013 [P] Adapt the OS's coverage gate (os@804efb8a) into `scripts/check-test-coverage.sh`: the v8 provider, an empty skip list with only the generic exclusions (tests, `.d.ts`, `e2e/`, `scripts/`, `public/`, `components/ui/`, `vitest.config.ts`), `MIN_COVERAGE=95` on every touched `.ts`/`.tsx`, and exit 1 when `BASE_BRANCH` can't be resolved instead of falling back to `HEAD~1` (R5)
- [ ] T014 Turn the i18n check into the copy check: move `scripts/validate-i18n.mjs` to `scripts/check-copy.mjs`, checking `messages/en.json` only, for a literal key used but missing, an empty value, "tenant", "company" or "companies", and an ASCII apostrophe; rename the script `copy:check` in `package.json` and update `.github/workflows/ci.yml` and `CONTRIBUTING.md` (R15, FR-110)
- [ ] T015 [P] Extend the registry checker `e2e/scripts/check-journey-coverage.mjs` per contracts/journey-registry.md: every route of the inventory in some journey's `routes` (derived from each `page.tsx`, `route.ts` and `manifest.ts` under `app/`, with `not-found.tsx` as "any unknown path", plus "every response"); every page and route file in some journey's `sourceFiles`, with only layouts exempt; ≥ 6 checkpoints per 1,000 app lines and ≥ 95 % import reach from the visited pages, their layouts and `proxy.ts`, both ported from base's `skills/start/iblai-vibe-scaffold/assets/shared/e2e/coverage.mjs`; keep the two-way ids, the registered specs and `--no-regress` (R13)
- [ ] T016 Register the routes: add `routes` to every journey in `e2e/coverage.json` and map `app/not-found.tsx`, `app/sso-login-complete/page.tsx` and `app/api/auth-redirect/route.ts` into `sourceFiles` (`/manifest.webmanifest` and "every response" go to journey 2, whose nav-12 and nav-13 arrive in T036); regenerate `e2e/COVERAGE.md`; make `pnpm test` in `package.json` run the checker with `--all` after Vitest
- [ ] T017 Add the pre-push hook: `husky` 9.1.7 as an exact devDependency with `"prepare": "husky"` in `package.json`, and `.husky/pre-push` running `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm copy:check`, `pnpm test`, `bash scripts/check-test-coverage.sh`, the registry check with `--no-regress`, `pnpm build`, and `cargo test` in `src-tauri/` when shell files changed (R5)
- [ ] T018 Update `.github/workflows/ci.yml`: `fetch-depth: 0`; `pnpm copy:check`; `pnpm test` (Vitest and the registry check) plus the registry check with `--no-regress`; on pull requests, `bash scripts/check-test-coverage.sh` with `BASE_BRANCH=origin/${{ github.base_ref }}`; `pnpm build`; drop the `e2e:coverage` and `test:coverage` steps these replace (R5, FR-120)
- [ ] T019 Add `.github/workflows/e2e.yml` on every pull request: a frozen install; a production build with the throwaway platform's public settings (`APP_HOST=http://localhost:3000`, its `NEXT_PUBLIC_*` addresses, `NEXT_PUBLIC_MAIN_TENANT_KEY=main`); `pnpm start` on :3000; Playwright's Chromium; `pnpm test:e2e`; the HTML report and traces uploaded; one `concurrency` group without cancel-in-progress; a missing `PLAYWRIGHT_*` secret fails the job, and no credential is printed; actions pinned to commit SHAs like `ci.yml`; the maintainer makes it a required check (R4, FR-121, FR-123)
- [ ] T020 [P] Remove the configuration nothing reads from `lib/iblai/config.ts` (the `window.__ENV__` override, the `axdUrl` getter, `NEXT_PUBLIC_BASE_WS_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_OS_URL`, `NEXT_PUBLIC_ENABLE_RBAC`), `.env.example` and `iblai.env.example`, with unit tests first in `__tests__/config.test.ts` (spec Changes, "Not carried")
- [ ] T021 [P] Delete `components/crm/deals/owner-filter.tsx`, and remove its keys and the other unreachable keys from `messages/en.json`; keys built at runtime (`enums.*` and the typed unions) stay (spec Changes, "Not carried")

### Paired platform and SDK changes

- [ ] T022 DM change 1 (contracts/platform-api.md): `owner_name` (`owner.name or owner.username`) on `crm/serializers/persons.py`, `organizations.py`, `deals.py` and `activities.py`, with `owner` joined in the person and organization querysets (`crm/views/persons.py`, `crm/views/organizations.py`); tests in `crm/tests/test_endpoints_persons.py`, `test_endpoints_organizations.py`, `test_endpoints_deals.py` and `test_endpoints_activities.py`
- [ ] T023 DM change 2: `stage_name` and `source_name` on `crm/serializers/deals.py`; tests in `crm/tests/test_endpoints_deals.py`
- [ ] T024 DM change 3: `schedule_from__isnull` on `crm/filters/activities.py`; tests in `crm/tests/test_endpoints_activities.py`
- [ ] T025 [P] DM change 4: `name__icontains`, `primary_email__icontains` and `job_title__icontains` on `crm/filters/persons.py`, and `title__icontains` on `crm/filters/deals.py`; tests in `crm/tests/test_list_search_ordering.py`
- [ ] T026 DM change 5: set `done_at` whenever `is_done` becomes true, on create or update, and clear it when false (`crm/serializers/activities.py`, `crm/services/activity.py`); tests in `crm/tests/test_endpoints_activities.py`
- [ ] T027 Open one DM pull request to `v2` with T022–T026 and a towncrier fragment `web/ibl-dm-core-apps/ibl-dm-crm-app/changelog.d/<issue>.<type>.md` (the DM's `CLAUDE.md` names the types); no edit to a `CHANGELOG.md`, an app version or `web/dl_manager/version.txt`
- [ ] T028 [P] SDK: rename the profile menu's "Organizations" chooser and the account dialog's "Organization settings" to platform wording in every catalog under `packages/web-containers/src/i18n/messages/` (all four languages, as the workspace requires), with ≥ 95 % coverage on touched files; open the SDK pull request (R2, gap 1)
- [ ] T029 [P] SDK: add a `checkoutUrl` prop to `CreditBalance` in `packages/web-containers/src/components/credit-balance.tsx`, passed to its plan picker, with tests; the SIS rebuild plans the same change, so open it once for both (R2, gap 2)

**Checkpoint**: the gates run locally, in pre-push and in CI, and the PR's journey run is green
with T006's pending set.

---

## Phase 3: User Story 1 - Sign in and land on your platform's CRM (Priority: P1, slice 1)

**Goal**: sign-in lands every user on a platform they belong to; a broken link ends on a notice.

**Independent Test**: spec US1. Open the root signed out, sign in and land home; then `/join`, the
notices, the sign-in hop with a foreign target, and the landings with broken payloads (journey 1).

### Tests for User Story 1

- [ ] T030 [US1] Write auth-13 (a sign-in return whose saved path is malformed reaches home) and auth-14 (a remembered platform the user has left, stubbed, lands on one they belong to) in `e2e/journeys/01-authentication.spec.ts`, and register them
- [ ] T031 [P] [US1] Unit tests first for `lib/iblai/sso-redirect.ts`, `lib/iblai/tenant.ts`, `lib/iblai/house-journeys.ts`, `components/tenant-redirect.tsx` and `providers/iblai-providers.tsx`

### Implementation for User Story 1

- [ ] T032 [P] [US1] Guard the saved-path decode in `lib/iblai/sso-redirect.ts`: a malformed `%` sequence, or a path naming another platform than data-model.md Platform.key of the session, falls back to `/` (FR-012, auth-13)
- [ ] T033 [P] [US1] Make `components/tenant-redirect.tsx` follow FR-013: the remembered data-model.md Platform.key only while the user still belongs to it and it isn't the community platform, else their first other platform, else the community one, reusing `ownOrg` from `lib/iblai/house-journeys.ts`; drop its stray branch (auth-14)
- [ ] T034 [P] [US1] Remove the dead `/version` public path from `providers/iblai-providers.tsx` (spec Changes, "Not carried")
- [ ] T035 [P] [US1] Cover the entry gate of `lib/crm/permissions.ts` in `__tests__/permissions.test.ts`: entry by data-model.md CRM permissions (`can_view_crm_*`), and data-model.md Device state's switch-back markers (one bounce per trip); change the module only where a test shows it departs from FR-015

**Checkpoint**: journey 1 green on the PR run, auth-13 and auth-14 included.

---

## Phase 4: User Story 2 - Find your way around the shell (Priority: P1, slice 1)

**Goal**: the OS's shell, English everywhere, "platform" for the platform, and a reason on every
bounce.

**Independent Test**: spec US2. Click every sidebar row, check breadcrumbs and tab titles, collapse
the sidebar, set a Spanish profile language and see English stay, switch to User mode and reload,
open the footer items and the chooser (journey 2).

### Tests for User Story 2

- [ ] T036 [US2] In `e2e/journeys/02-shell-navigation.spec.ts`: rewrite nav-05 (a Spanish profile language leaves every screen and the SDK's parts in English; restore the language; serial), extend nav-06 to assert the reason shown on the bounce from `/settings`, and write nav-12 (the manifest), nav-13 (security headers and an enforced content policy under `pnpm start`), nav-14 (`<html lang="en">`) and nav-15 (an unnamed platform, stubbed, reads "Platform {short key}" in the breadcrumb, the profile and the switch-back message); register them
- [ ] T037 [P] [US2] Unit tests first for `i18n/config.ts`, `i18n/request.ts`, `components/web-containers-locale-provider.tsx`, `app/layout.tsx`, `app/platform/[tenantKey]/layout.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `components/crm/admin-mode.tsx`, `components/crm/admin-mode-switch.tsx`, `lib/iblai/tenant.ts`, `lib/crm/format.ts`, `proxy.ts`, `app/manifest.ts` and `next.config.ts`

### Implementation for User Story 2

- [ ] T038 [US2] English only (R15, FR-110): delete `messages/es.json`, `messages/fr.json`, `messages/zh.json`, `lib/locale-cookie.ts`, `components/language-preference-sync.tsx` and `__tests__/locale.test.ts`; `i18n/config.ts` and `i18n/request.ts` serve the single locale `en` with no cookie or profile read; `app/platform/[tenantKey]/layout.tsx` drops the sync; `components/web-containers-locale-provider.tsx` passes the fixed locale `en` to `WebContainersI18nProvider`; `app/layout.tsx` declares `<html lang="en">` and reads no locale cookie (FR-026)
- [ ] T039 [P] [US2] Format in English: every `Intl` call in `lib/crm/format.ts` passes `en`, so the browser's locale never reaches a date, number or amount (FR-112)
- [ ] T040 [US2] Say "platform" for the platform in `messages/en.json`: "Create your organization", "No access to this organization", "Organization key", "This organization", "community org", the unnamed and breadcrumb labels, and the help texts that use the word that way; update every journey assertion that quotes the old text (FR-111, spec Changes)
- [ ] T041 [P] [US2] Label an unnamed or hash-like platform "Platform {short key}" through `lib/iblai/tenant.ts`, in the breadcrumb, the profile and the switch-back message (data-model.md Platform.name; FR-022, nav-15)
- [ ] T042 [US2] Say why on every bounce from Settings: a member, or an admin in User mode, is sent home from `app/platform/[tenantKey]/settings/page.tsx` with a catalog message, also when switching to User mode there; `components/crm/admin-mode.tsx` keeps Admin mode for data-model.md Platform.is_admin per platform under data-model.md Device state `crm:user-mode:<platform>` (FR-023, FR-080, nav-06)
- [ ] T043 [P] [US2] Drop the unused `x-pathname` request header from `proxy.ts`, keeping `applyCsp`, enforced outside `next dev`, with `frameAncestors: 'none'` (FR-126; spec Changes, "Not carried")
- [ ] T044 [P] [US2] Hold `app/manifest.ts` to FR-026 (name, short name, start, display, `public/icon-256.png` and `public/icon-1024.png`, one theme colour) and the headers in `next.config.ts` to FR-126; change only what differs

**Checkpoint**: journey 2 green, nav-05 and nav-12 to nav-15 included.

---

## Phase 5: User Story 18 - Every page is clean and accessible (Priority: P2, slice 1)

**Goal**: every route free of console errors and serious accessibility violations, contrast
included, with the spinner as the only loading screen.

**Independent Test**: spec US18. Visit every route as the admin and as the member with the console
watched and axe run on each (journeys 16 and 17).

### Tests for User Story 18

- [ ] T045 [US18] Write con-03 in `e2e/journeys/16-ui-render-console-errors.spec.ts` (every record page, onboarding, `/join`, the error notices and not-found: no console errors), and a11y-05 (every route of the inventory: serious and critical violations fail, colour contrast included) and a11y-06 (each loading screen, held open by a stalled request, is the spinner alone with an accessible name) in `e2e/journeys/17-accessibility-wcag.spec.ts`; make a11y-01 fail on contrast too; register them
- [ ] T046 [P] [US18] Unit tests first for the record pages `app/platform/[tenantKey]/people/[id]/page.tsx`, `app/platform/[tenantKey]/organizations/[id]/page.tsx` and `app/platform/[tenantKey]/deals/[id]/page.tsx`
- [ ] T047 [P] [US18] Unit tests first for `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `components/crm/people/people-table.tsx`, `components/crm/organizations/organizations-table.tsx`, `components/crm/deals/deals-table.tsx`, `components/crm/deals/deal-board.tsx`, `components/crm/settings/pipelines-tab.tsx` and `components/crm/settings/lead-sources-tab.tsx`
- [ ] T048 [P] [US18] Unit tests first for `app/platform/[tenantKey]/page.tsx`, `components/crm/activity-timeline.tsx`, `components/crm/history-tab.tsx`, `components/crm/people/deals-mini-table.tsx`, `components/crm/people/person-merge-dialog.tsx`, `app/sso-login-complete/page.tsx`, `app/mobile-sso-login/page.tsx` and `components/loading-screen.tsx`

### Implementation for User Story 18

- [ ] T049 [P] [US18] Darken the light theme's `--muted-foreground` in `app/iblai-styles.css` (#717985, 4.39:1 on white) to the nearest grey with ≥ 4.5:1 on #ffffff and on #f5f7fb (FR-116)
- [ ] T050 [P] [US18] Spinner alone in T046's record pages: the skeletons give way to the SDK `Spinner`, captionless and named for screen readers, full height until the main query resolves (R9, FR-114)
- [ ] T051 [P] [US18] Spinner alone in T047's lists and Settings tabs, the same way (R9, FR-114)
- [ ] T052 [P] [US18] Spinner alone in the regions that load on their own, Home's panels and T048's record tabs and merge dialog: each shows it inside its own fixed-height frame, and a refetch keeps the old content marked `aria-busy` (R9, FR-114)
- [ ] T053 [P] [US18] The sign-in landings `app/sso-login-complete/page.tsx` and `app/mobile-sso-login/page.tsx` show the spinner alone, "Completing sign-in…" becoming its accessible name; drop the caption and the unused overlay from `components/loading-screen.tsx` (spec Changes)
- [ ] T054 [P] [US18] Take the dialog's screen-reader "Close" in `components/ui/dialog.tsx` from `messages/en.json` (FR-110)
- [ ] T055 [US18] Run journeys 16 and 17 and fix each console error and violation at its root, in the file it names, with unit tests first for every file touched (FR-116, FR-117)

**Checkpoint**: journeys 16 and 17 green on every route; slice 1 ends here.

---

## Phase 6: User Story 3 - Keep the people you work with (Priority: P1, slice 2) 🎯 MVP

**Goal**: people found, paged and named by the platform, never through a capped list.

**Independent Test**: spec US3. On the throwaway platform, create a person, find, edit, tag and
star them, log a note, merge a duplicate and delete them, seeing each step in the list, on the
record and in History (journey 4).

### Tests for User Story 3

- [ ] T056 [US3] Write ppl-23 (over a hundred tags: the tag picker and the Tags filter find one beyond the first hundred through the platform's search), ppl-24 (Enter twice in the timeline composer logs one activity) and ppl-25 (more deals, activities or members than one page holds: the Deals tab and the timeline page through every record, and every owner is named) in `e2e/journeys/04-people.spec.ts`; register them; ppl-25 stays pending until T027's release
- [ ] T057 [P] [US3] Unit tests first for `lib/crm/api.ts`, `lib/crm/sample/respond.ts`, `lib/crm/sample/data.ts`, `hooks/use-members.ts`, `components/crm/owner-select.tsx`, `components/crm/people/person-link-user-dialog.tsx`, `components/crm/tag-picker.tsx`, `components/crm/view-bar.tsx`, `components/crm/favorites-section.tsx` and `components/crm/people/person-dialog.tsx`, extending T046–T048's tests for the person page, the people table, the timeline, History and the Deals tab

### Implementation for User Story 3

- [ ] T058 [P] [US3] Name fields in `lib/crm/types.ts`: `owner_name` on Person, Organization, Deal and Activity, and `stage_name` and `source_name` on Deal (contracts/platform-api.md #1, #2); an absent name reads "User #id" or "Stage #id", and an empty owner "Unassigned" (FR-043)
- [ ] T059 [US3] Page the lookups in `lib/crm/api.ts`: members by `query` with paging (no 200 cap), tags by `search`, favorites with `page_size=8`, a record's deals, and its timeline's Open and History sections as separate paged queries (FR-043–FR-045, FR-064, FR-094)
- [ ] T060 [P] [US3] Answer T059's reads and the name fields in the sample, in `lib/crm/sample/respond.ts` and `lib/crm/sample/data.ts` (contracts/platform-api.md, "Sample answers"; FR-100)
- [ ] T061 [P] [US3] Pick members by search: `hooks/use-members.ts` searches `members/?query=`, and `components/crm/owner-select.tsx` and `components/crm/people/person-link-user-dialog.tsx` use it, for data-model.md Person.owner and Person.platform_user (FR-038, FR-043); the first-200 dictionary stays only until T090 moves the deal callers
- [ ] T062 [P] [US3] Name owners from `owner_name` in `components/crm/people/people-table.tsx` and `app/platform/[tenantKey]/people/[id]/page.tsx`; History in `components/crm/history-tab.tsx` names an owner value only where the platform does, else "User #id", over data-model.md History entry (FR-043, FR-044, mem-07) (waits for T027)
- [ ] T063 [P] [US3] Tags by search: `components/crm/tag-picker.tsx` searches `tags/?search=` as the user types and offers "Create “name”" when no tag has that exact name, its field stopping at data-model.md Tag.name's limit; the Tags filter chip in `components/crm/view-bar.tsx` searches the same way (FR-045, ppl-23)
- [ ] T064 [P] [US3] Page the record tabs: `components/crm/people/deals-mini-table.tsx` pages the record's deals with the platform's count, showing data-model.md Deal.status, Deal.lead_value in Deal.currency, `stage_name` and Deal.expected_close_date, with no pipeline list; `components/crm/activity-timeline.tsx` shows Open and History as two paged platform queries (FR-044, FR-064) (waits for T027)
- [ ] T065 [US3] One activity per composer submission in `components/crm/activity-timeline.tsx`: Enter does nothing while a create is in flight, and a note is logged done (data-model.md Activity.type, Activity.is_done; FR-064, ppl-24)
- [ ] T066 [US3] Other emails and phones on `app/platform/[tenantKey]/people/[id]/page.tsx`: an entry another tool wrote as a label and a value shows as "label: value", and edits write plain values, comma-separated (data-model.md Person.emails, Person.contact_numbers; R7)
- [ ] T067 [P] [US3] Favorites: `components/crm/favorites-section.tsx` lists the newest eight from `favorites/?page_size=8`, hides when there are none and shows one star flyout on the rail, each favorite holding one of data-model.md Favorite's person, organization or deal (FR-094)
- [ ] T068 [US3] Keep the person rules the port carries in `components/crm/people/person-dialog.tsx` and the record's inline editors: data-model.md Person.name, Person.primary_email, Person.job_title, Person.unique_id, Person.lifecycle_stage, Person.organization, Person.owner and Person.tags; Person.active and Person.platform_user drive the Linked and Inactive badges; Person.created_at and Person.updated_at stay read-only (FR-034–FR-036)

**Checkpoint**: journey 4 green (ppl-25 pending until T138); with Phases 3–5 this is the MVP.

---

## Phase 7: User Story 4 - Keep the organizations your people belong to (Priority: P2, slice 2)

**Goal**: organizations get People's Columns, and a People tab that pages.

**Independent Test**: spec US4. Create an organization, add a contact from it, log a note, edit
the street, open a deal for its contact, star it and delete it (journey 5).

### Tests for User Story 4

- [ ] T069 [US4] Write org-09 (hide Location in Columns) and org-10 (the People tab shows no count until it arrives, then pages through every person) in `e2e/journeys/05-organizations.spec.ts`; register them
- [ ] T070 [P] [US4] Unit tests first for `app/platform/[tenantKey]/organizations/page.tsx` and `components/crm/organizations/organization-dialog.tsx`, extending T046–T047's tests for the organization page and table

### Implementation for User Story 4

- [ ] T071 [US4] Columns for Organizations: pass the list's columns to the Columns control of `components/crm/view-bar.tsx` from `app/platform/[tenantKey]/organizations/page.tsx` and honour them in `components/crm/organizations/organizations-table.tsx`, every column but Name hideable (FR-040, Principle VII)
- [ ] T072 [P] [US4] Page the People tab in `app/platform/[tenantKey]/organizations/[id]/page.tsx` with the platform's count, showing no count until it arrives (FR-042, org-10)
- [ ] T073 [US4] Name owners from `owner_name` in `components/crm/organizations/organizations-table.tsx` and `app/platform/[tenantKey]/organizations/[id]/page.tsx` (data-model.md Organization.owner; FR-043) (waits for T027)
- [ ] T074 [US4] Keep the organization rules the port carries in `components/crm/organizations/organization-dialog.tsx` and the record's inline editors: data-model.md Organization.name (a clash reads "Already in use on this platform"), Organization.address (a blank removes the key), Organization.tags, and Organization.created_at and Organization.updated_at read-only (FR-041, FR-042)

**Checkpoint**: journey 5 green, org-09 and org-10 included.

---

## Phase 8: User Story 11 - Label records with shared tags (Priority: P3, slice 2)

**Goal**: New tag creates exactly one tag, in the colour shown.

**Independent Test**: spec US11. Create, find, recolour and filter by a tag, then delete it
(journey 8).

- [ ] T075 [US11] Write tag-06 (Enter twice in New tag creates one tag; an invalid custom hex keeps Create disabled) in `e2e/journeys/08-tags.spec.ts`; register it
- [ ] T076 [P] [US11] Unit tests first for `components/crm/tags/tag-dialog.tsx` and `components/crm/tags/tag-color-picker.tsx`, extending T047's tests for `app/platform/[tenantKey]/tags/page.tsx`
- [ ] T077 [US11] New tag in `components/crm/tags/tag-dialog.tsx` and `components/crm/tags/tag-color-picker.tsx` sends one request per submission, and never the last valid colour while the hex shown is invalid; cards keep data-model.md Tag.name, Tag.color and Tag.created_at (FR-090, FR-091, tag-06)

**Checkpoint**: journey 8 green.

---

## Phase 9: User Story 12 - Save the way you look at a list (Priority: P3, slice 2)

**Goal**: views on every list, paged from the platform; chips that match the field they name.

**Independent Test**: spec US12. On People, sort, filter by lifecycle, hide a column, save a view,
switch to All and back, then delete it (journey 9).

- [ ] T078 [US12] Write view-08 (on Organizations and on Deals, a view saved with a filter and a sort restores both) and view-09 (a text chip sends one request after a 300 ms pause, and its results match only its field) in `e2e/journeys/09-saved-views.spec.ts`; register them; view-09 stays pending until T027's release
- [ ] T079 [P] [US12] Unit tests first for `lib/crm/views.ts` in `__tests__/views.test.ts`, extending T057's tests for `components/crm/view-bar.tsx` and `lib/crm/sample/respond.ts`
- [ ] T080 [US12] Text chips: `components/crm/view-bar.tsx` applies a text chip 300 ms after typing stops, and `lib/crm/views.ts` sends people's Name, Email and Job title as `name__icontains`, `primary_email__icontains` and `job_title__icontains`, and deals' Title as `title__icontains`; organizations keep `name` (FR-093, contracts/platform-api.md #4) (waits for T027)
- [ ] T081 [US12] The owner chip's empty choice reads "Any owner" and sends no filter, in `components/crm/view-bar.tsx` and `messages/en.json` (FR-093)
- [ ] T082 [US12] Page the views picker in `components/crm/view-bar.tsx` from `views/` instead of the first hundred, keeping data-model.md Saved view.object_type, Saved view.name, Saved view.type, Saved view.columns, Saved view.filters, Saved view.sorts and Saved view.group_by; a stored filter the list no longer supports is dropped on load (FR-092)
- [ ] T083 [P] [US12] Answer the `__icontains` filters and the paged views list in `lib/crm/sample/respond.ts` (FR-100)

**Checkpoint**: journey 9 green (view-09 pending until T138).

---

## Phase 10: User Story 13 - Jump anywhere with ⌘K (Priority: P3, slice 2)

**Goal**: the palette offers only what the user may open.

**Independent Test**: spec US13. Open the palette, go to People, create and find a person, see a
nonsense query list nothing, and close back to Search (journey 3).

- [ ] T084 [P] [US13] Unit tests first for `components/crm/command-palette.tsx`
- [ ] T085 [US13] Offer Settings under Go to only to those who may open it, the sidebar row's rule (an admin in Admin mode, or a CRM Manager by data-model.md CRM permissions `can_write_crm_pipelines`), in `components/crm/command-palette.tsx` (FR-080, FR-095)

**Checkpoint**: journey 3 green; slice 2 ends here.

---

## Phase 11: User Story 5 - Move deals through pipeline stages (Priority: P2, slice 3)

**Goal**: one move rule everywhere, refusals rolled back, names and totals from the platform.

**Independent Test**: spec US5. Create a deal, move it, switch to the table, then win, lose,
reopen and delete it from its page, with History recording every stage (journey 6).

### Tests for User Story 5

- [ ] T086 [US5] Write deal-21 (a move the platform refuses, stubbed: the card returns to its stage and the reason shows) in `e2e/journeys/06-deals.spec.ts`; register it
- [ ] T087 [P] [US5] Unit tests first for `lib/crm/deals.ts` in `__tests__/deals.test.ts`, `components/crm/deals/deal-card.tsx`, `deal-dialog.tsx`, `lost-dialog.tsx`, `owner-avatar.tsx`, `stage-stepper.tsx`, `use-lookups.ts` and `app/platform/[tenantKey]/deals/page.tsx`, extending T046–T047's tests for the board, the table and the deal page

### Implementation for User Story 5

- [ ] T088 [P] [US5] One move rule for drag, Move to… and the stage pills in `lib/crm/deals.ts`, following data-model.md Deal's state transitions, which set Deal.status, Deal.closed_at and Deal.lost_reason (FR-053)
- [ ] T089 [US5] Refused moves roll back: `components/crm/deals/deal-board.tsx` returns the card to its stage and shows why, and the Won, Lost (`components/crm/deals/lost-dialog.tsx`) and reopen questions stay open when the platform refuses, on the board and on `app/platform/[tenantKey]/deals/[id]/page.tsx` (FR-053, deal-21)
- [ ] T090 [US5] Names from the deal rows: `components/crm/deals/deal-card.tsx`, `deals-table.tsx`, `owner-avatar.tsx`, `deal-dialog.tsx` and `app/platform/[tenantKey]/deals/[id]/page.tsx` show `owner_name`, `stage_name` and `source_name`; then remove the stage-name lookup from `components/crm/deals/use-lookups.ts` and the member dictionary from `hooks/use-members.ts`, which nothing uses any more (FR-043, FR-052) (waits for T027)
- [ ] T091 [US5] Board totals in one currency: each column's total in the overview's `deals.currency`, else `NEXT_PUBLIC_DEFAULT_CURRENCY`, as an unconverted sum, in `components/crm/deals/deal-board.tsx` (R8, FR-051)
- [ ] T092 [P] [US5] The Pipeline select on `app/platform/[tenantKey]/deals/page.tsx` starts on data-model.md Pipeline.is_default, drops a stage filter from another pipeline on change, and never shows another pipeline's deals while loading; the layout is kept under data-model.md Device state's deals layout while no view is selected (FR-050)
- [ ] T093 [P] [US5] The stage pills in `components/crm/deals/stage-stepper.tsx` stop marking Won as done for a deal in a Lost stage placed after it (data-model.md Stage.is_won, Stage.is_lost; FR-056)
- [ ] T094 [US5] New deal in `components/crm/deals/deal-dialog.tsx` refuses a negative value (data-model.md Deal.lead_value), and keeps Deal.title, Deal.person (bringing its organization), Deal.organization, Deal.pipeline, Deal.stage (no open stage: Create stays disabled, saying why), Deal.currency, Deal.source, Deal.expected_close_date, Deal.owner, Deal.description and Deal.tags (FR-055, deal-18)
- [ ] T095 [US5] Correct the deal copy in `messages/en.json`: search covers the title and the description; staleness follows any change (data-model.md Deal.is_stale); reopening clears the closed date; a new deal can start in any open stage (spec Changes)

**Checkpoint**: journey 6 green, deal-21 included.

---

## Phase 12: User Story 6 - Keep track of calls, meetings, tasks and notes (Priority: P2, slice 3)

**Goal**: each Activities section is the platform's own query, most urgent first.

**Independent Test**: spec US6. Schedule a task for tomorrow and find it under Upcoming, switch
scope, filter by status and range, see it on Home's Up next, edit it, mark it done and delete it
(journey 7).

- [ ] T096 [US6] Write act-13 (more activities than one page holds: each section shows the platform's most urgent first, with its own count and paging) in `e2e/journeys/07-activities.spec.ts`; register it; it stays pending until T027's release
- [ ] T097 [P] [US6] Unit tests first for `lib/crm/activities.ts` in `__tests__/activities.test.ts` and `components/crm/activities/activity-dialog.tsx`, extending T047's and T057's tests for `app/platform/[tenantKey]/activities/page.tsx`, `lib/crm/api.ts` and `lib/crm/sample/respond.ts`
- [ ] T098 [US6] The section queries in `lib/crm/activities.ts` and `lib/crm/api.ts`, as contracts/platform-api.md "How the app asks" gives them: Overdue, Today, Upcoming, Unscheduled and Done, the user's local day sent in UTC, each with its own count and paging (data-model.md Activity.schedule_from, Activity.is_done, Activity.done_at; FR-060, R6) (waits for T027)
- [ ] T099 [US6] `app/platform/[tenantKey]/activities/page.tsx` renders one paged section per query, hides empty ones, keeps Done collapsed until opened or chosen, returns to the first page on every filter change, and names owners from `owner_name` (FR-043, FR-060–FR-062)
- [ ] T100 [P] [US6] The activity dialog in `components/crm/activities/activity-dialog.tsx`: a note is logged done, Ends can't come before Starts, deals are found by search and refused when they belong to another person, and each submission sends one request, over data-model.md Activity.type, Activity.title, Activity.comment, Activity.person, Activity.deal, Activity.organization, Activity.schedule_from, Activity.schedule_to, Activity.location, Activity.owner and Activity.reminder_at (FR-063)
- [ ] T101 [P] [US6] Answer the per-section queries in `lib/crm/sample/respond.ts` (contracts/platform-api.md, "Sample answers")

**Checkpoint**: journey 7 green (act-13 pending until T138).

---

## Phase 13: User Story 7 - See the state of the business at a glance (Priority: P2, slice 3)

**Goal**: Home counts "today" and "overdue" exactly as the Activities page does.

**Independent Test**: spec US7. Check the six cards, change the period, open the three header
actions and follow the panel links; an empty platform shows the getting-started card (journey 11).

- [ ] T102 [P] [US7] Unit tests first for `components/crm/dashboard/use-dashboard-data.ts`, `components/crm/stat-card.tsx`, `components/crm/dashboard/deals-by-stage-chart.tsx`, `onboarding-card.tsx`, `panel.tsx`, `recent-lists.tsx`, `up-next-list.tsx` and `won-lost-chart.tsx`, extending T048's tests for `app/platform/[tenantKey]/page.tsx`
- [ ] T103 [US7] "Due today" and its overdue hint count T098's Today and Overdue queries with `page_size=1`, not the overview's `due_today` and `overdue`, in `components/crm/dashboard/use-dashboard-data.ts` (R6, FR-071)
- [ ] T104 [US7] Keep the six figures and the panels on data-model.md Overview, a part the user may not read showing "—", each panel with its own loading, empty and failure states (FR-071, FR-072)

**Checkpoint**: journey 11 green.

---

## Phase 14: User Story 8 - Shape pipelines, stages and lead sources (Priority: P2, slice 3)

**Goal**: Settings refuses a bad value where it was typed, and its copy says who can act.

**Independent Test**: spec US8. Create a pipeline with two stages, make it the default and restore
the original, delete a stage and the pipeline, create and delete a lead source, read About
(journey 10).

- [ ] T105 [US8] Write set-11 (Rotten after, or a stage probability, out of range is refused in place with a message and nothing changes) in `e2e/journeys/10-settings.spec.ts`; register it
- [ ] T106 [P] [US8] Unit tests first for `components/crm/settings/about-tab.tsx` and `components/crm/settings/utils.ts`, extending T047's tests for `pipelines-tab.tsx` and `lead-sources-tab.tsx`
- [ ] T107 [US8] Refuse bad values in place in `components/crm/settings/pipelines-tab.tsx` and `utils.ts`: a Rotten after or a probability outside data-model.md Pipeline.rotten_days or Stage.probability shows a message and saves nothing, and a blank no longer saves as 0; New pipeline names a missing Pipeline.name or Pipeline.code in words (FR-081–FR-083, set-11)
- [ ] T108 [US8] Keep the pipeline, stage and lead-source rules the port carries in `components/crm/settings/pipelines-tab.tsx` and `lead-sources-tab.tsx`: data-model.md Pipeline.code, Pipeline.is_default, Pipeline.stages, Stage.name, Stage.code, Stage.sort_order, Stage.is_won, Stage.is_lost, Lead source.name, Lead source.code and Lead source.created_at (FR-081–FR-084)
- [ ] T109 [P] [US8] About in `components/crm/settings/about-tab.tsx`: the four roles' names and mandates from `messages/en.json`, and Manage roles only for an admin in Admin mode (FR-085)
- [ ] T110 [US8] Correct the Settings copy in `messages/en.json`: "an admin can…" names CRM Managers too, and the revenue-by-source breakdown that doesn't exist goes (spec Changes)

**Checkpoint**: journey 10 green.

---

## Phase 15: User Story 14 - Read notifications (Priority: P3, slice 3)

**Goal**: the bell follows User mode, as the Notifications page does.

**Independent Test**: spec US14. Open Notifications from the footer and the bell; as an admin,
open and close the builder; in User mode only the Inbox remains (journey 12).

- [ ] T111 [US14] Write notif-06 (in User mode the bell shows what a member sees) in `e2e/journeys/12-notifications.spec.ts`; register it
- [ ] T112 [P] [US14] Unit tests first for `components/crm/top-bar.tsx`
- [ ] T113 [US14] The bell follows Admin mode: `components/crm/top-bar.tsx` gives the SDK `NotificationDropdown` the Notifications page's rule for Alerts and sending, so User mode shows a member's bell (FR-096)

**Checkpoint**: journey 12 green; slice 3 ends here.

---

## Phase 16: User Story 9 - Work as a member, not an admin (Priority: P2, slice 4)

**Goal**: the member's view holds with the earlier changes in place.

**Independent Test**: spec US9. Sign in as the member: land home, find no admin controls, get sent
home from `/settings` with the reason, create and delete a person, see owners by name (journey 13).

- [ ] T114 [US9] Extend mem-03 in `e2e/journeys/13-member-view.spec.ts` to assert the reason shown on the bounce from `/settings`
- [ ] T115 [US9] Run journey 13 as the member over T042 (the bounce), T061–T062 (owner names) and T085 (⌘K), and fix each failure at its root, with unit tests first for every file touched (mem-03, mem-06, mem-07)

**Checkpoint**: journey 13 green.

---

## Phase 17: User Story 10 - Recover from errors and lost connections (Priority: P2, slice 4)

**Goal**: one permission message, and a not-found state for every unknown record.

**Independent Test**: spec US10. Open unknown person, organization and deal ids and an unknown
page, make a list fail and a write be refused, save offline and reconnect (journey 15).

- [ ] T116 [P] [US10] Unit tests first for `lib/crm/errors.ts` in `__tests__/errors.test.ts`, `components/crm/error-view.tsx`, `components/crm/load-error.tsx` and `components/crm/people/crm-error.ts`
- [ ] T117 [US10] One permission message: every 403 reads "You don’t have permission to do that" through `lib/crm/errors.ts`, and the other two wordings leave `messages/en.json` and the components that built them, with unit tests first for each (FR-004, FR-113)
- [ ] T118 [P] [US10] Cover the not-found states in T046's record-page tests: an unknown data-model.md Person.id or Organization.id, and a non-numeric or unknown Deal.id, show their not-found state with a way back (contracts/routes.md; err-01 to err-03); change a page only where a test shows it departs

**Checkpoint**: journey 15 green.

---

## Phase 18: User Story 15 - Use the CRM on a phone (Priority: P3, slice 4)

**Goal**: every page fits a phone, the ones the first CRM never measured included.

**Independent Test**: spec US15. In a phone-sized browser, visit every route, use the sheet, open
a dialog on a short screen and tap an About button (journey 14).

- [ ] T119 [US15] Write mob-09 (every record page, onboarding, `/join`, the error notices and not-found fit a phone) in `e2e/journeys/14-mobile-view.spec.ts`; register it
- [ ] T120 [US15] Fix each sideways overflow mob-09 finds at its root, in the file it names, with unit tests first for every file touched (FR-020)

**Checkpoint**: journey 14 green; slice 4 ends here.

---

## Phase 19: User Story 16 - Try the CRM on the community platform, and join or start a platform (Priority: P3, slice 5)

**Goal**: the SDK's plan picker, onboarding outside the shell, and a sample write that fails once.

**Independent Test**: spec US16. As a community visitor, see the notice and sample rows and try a
write; open the upgrade dialog and its checkout; open another platform's preview and follow its
three actions; walk first-run onboarding as an admin and as a member (journeys 18 and 19).

### Tests for User Story 16

- [ ] T121 [P] [US16] Unit tests first for `components/house/onboarding-page.tsx`, `components/house/upgrade-modal.tsx`, `components/house/organization-preview.tsx`, `components/house/first-run-gate.tsx` and `lib/iblai/house-journeys.ts`, extending earlier tests for `app/platform/[tenantKey]/layout.tsx`, `lib/crm/errors.ts` and `lib/crm/sample/*.ts`
- [ ] T122 [US16] In `e2e/journeys/18-sample-data.spec.ts` and `e2e/journeys/19-house.spec.ts`: point the checkpoints pending since T006 at the SDK's plan picker ("Choose Your Plan", "Choose Free") and un-pend them; assert in house-05 and house-07 that `/onboarding` shows no sidebar and no top bar; assert in smp-04 that a sample write shows the upgrade dialog and no failure toast; register the changes

### Implementation for User Story 16

- [ ] T123 [US16] Onboarding outside the shell: `app/platform/[tenantKey]/layout.tsx` renders no sidebar and no top bar on `/onboarding`, and `components/house/onboarding-page.tsx` puts the SDK `OnboardingWizard` in the SDK `OnboardingShell`, full screen, for admins and members (R10, FR-103)
- [ ] T124 [P] [US16] A sample write opens the upgrade dialog alone: the "SAMPLE" result of `lib/crm/sample/respond.ts` raises no failure toast through `lib/crm/errors.ts` (FR-100)
- [ ] T125 [P] [US16] Keep the sample on data-model.md Sample in `lib/crm/sample/data.ts`, including its 404 for an unknown id (FR-100)
- [ ] T126 [P] [US16] The preview in `components/house/organization-preview.tsx` shows the key at once when the platform's name hasn't loaded (FR-102)
- [ ] T127 [P] [US16] First run in `components/house/first-run-gate.tsx` keeps data-model.md Platform.onboarding and Device state's first-run marker, so the admin's home holds after onboarding (FR-103)

**Checkpoint**: journeys 18 and 19 green with nothing pending; slice 5 ends here.

---

## Phase 20: User Story 17 - Use the CRM as a desktop or mobile app (Priority: P3, slice 6)

**Goal**: the shell sends outside links to the system browser and signs in on any platform's own
sign-in host.

**Independent Test**: spec US17. Run the shell smoke test, then each system's touch checklist
against the throwaway platform.

- [ ] T128 [US17] Cargo tests first in `src-tauri/src/lib.rs`: the navigation guard (allowed hosts, a self-hosted domain, look-alikes such as `notiblai.app`, host-less URLs), the sign-in returns (only the two landing paths, path and query kept) and the sign-in host taken from the build (contracts/native-links.md)
- [ ] T129 [US17] A refused navigation opens in the system browser through the opener plugin instead of only logging, in `src-tauri/src/lib.rs` (FR-131)
- [ ] T130 [US17] The Windows and Linux sign-in window completes on the configured sign-in host, read at build time from `NEXT_PUBLIC_AUTH_URL` (default `https://login.iblai.app`), and `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN` joins the allowed hosts, in `src-tauri/src/lib.rs` and `src-tauri/build.rs` (FR-131, FR-133)
- [ ] T131 [US17] Remove `get_locked_tenant`, `allow_in_app_purchase` and their `IBL_TENANT` and `IBL_ALLOW_IN_APP_PURCHASE` build flags from `src-tauri/src/lib.rs` and `src-tauri/build.rs` (R11)
- [ ] T132 [P] [US17] The Windows Store package: add `src-tauri/icons/Wide310x150Logo.png`, and make `src-tauri/build-msix.ps1` write the version from `src-tauri/tauri.conf.json` into `src-tauri/AppxManifest.xml` (FR-135)
- [ ] T133 [P] [US17] Build the Android target in `.github/workflows/tauri-check.yml` too (R11, FR-136)
- [ ] T134 [P] [US17] Generate `src-tauri/gen/apple` on a Mac with `scripts/mobile-init.sh` and commit it (FR-135) (maintainer)
- [ ] T135 [US17] `pnpm shell:smoke` passes its seven checks with T129 in place: `scripts/shell-test.sh` and `scripts/shell-test-server.mjs` count the final foreign redirect as blocked in the window and handed to the opener, without launching a browser (contracts/native-links.md, "Smoke contract")
- [ ] T136 [US17] Run each touch checklist of quickstart §7 against the throwaway platform (`scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh`, `scripts/shell-test-android.sh`): desktop in a macOS VM, Windows and Linux, iOS on "iPhone 16 Pro", Android, and a self-hosted sign-in on desktop (US17 scenarios 2–8) (maintainer)

**Checkpoint**: smoke green in CI, and every touch checklist passed; slice 6 ends here.

---

## Phase 21: Polish & Cross-Cutting Concerns

**Purpose**: take the paired releases, then prove the whole feature.

- [ ] T137 [P] Rewrite `README.md` for the rebuild: English only, the gates with `pnpm copy:check`, the pull-request journey run, the staging host, shells that load staging, no native release pipeline, and none of the ten claims first-crm-reference.md lists as contradicting the code
- [ ] T138 Take the DM release: once T027's release is in production and on the throwaway platform, merge the tasks marked "waits for T027", un-pend ppl-25, view-09 and act-13 in their specs and `e2e/coverage.json`, and re-run every journey (Principle II)
- [ ] T139 Take each SDK release carrying T028 or T029 as its own change: the exact pin in `package.json`, and every journey re-run (R2, Principle VI); with T029's release, pass `checkoutUrl` to `CreditBalance` in `components/house/credit-badge.tsx`, with unit tests first (data-model.md Platform.show_paywall, Platform.enable_monetization; FR-104)
- [ ] T140 [P] Lower the lint budget in `package.json` (`oxlint --max-warnings 22`) to the warnings left (FR-120)
- [ ] T141 Run quickstart.md §1–§5 end to end: the registry reports 19 journeys and 199 checkpoints with none pending, every route mapped, density ≥ 6 per 1,000 lines and reach ≥ 95 %; name the green pull-request run (SC-001 to SC-005, SC-008, SC-010)
- [ ] T142 Touch-test the whole app (quickstart §6) on the staging host the maintainer names, since replacing the first CRM on `crm.iblai.me` is R12's release decision: every route live through `npx @playwright/cli@latest`, headless Chrome, one command at a time, as the admin and the member, at desktop and phone width; time a first create-person, open-deal, log-call run (SC-006), and Home's and each list's first page (SC-007) (maintainer)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none. T002 before any edit; T007 after T006.
- **Foundational (Phase 2)**: T010–T021 after Setup, and before every story.
- **Paired changes (T022–T029)**: start in Phase 2 and run beside the stories. A checkpoint that
  needs one stays pending, and a task marked "waits for T027" merges, only once its release is out
  (T138, T139).
- **Stories (Phases 3–20)**: plan.md's slices in order; each slice ends green before the next.
- **Polish (Phase 21)**: T138 and T139 when their releases land; T141–T142 last.

### Story dependencies (beyond Foundational)

| Story | Needs                                                                              |
| ----- | ---------------------------------------------------------------------------------- |
| US1   | none                                                                               |
| US2   | none                                                                               |
| US18  | none; it touches the record and list pages first, so later phases extend its tests |
| US3   | T022–T023 for ppl-25 and the owner and stage names                                 |
| US4   | T058–T061 (US3's types, API and member search)                                     |
| US11  | none                                                                               |
| US12  | T063 (US3's Tags chip in `view-bar.tsx`); T025 for view-09                         |
| US13  | none                                                                               |
| US5   | T058–T061; T022–T023 for the names                                                 |
| US6   | T058–T059; T022, T024 and T026 for act-13                                          |
| US7   | T098 (US6's section queries)                                                       |
| US8   | none                                                                               |
| US14  | none                                                                               |
| US9   | T042 (US2), T061–T062 (US3), T085 (US13)                                           |
| US10  | none                                                                               |
| US15  | the pages of every earlier phase, since mob-09 measures them                       |
| US16  | T040 (US2's vocabulary), T117 (US10's `errors.ts`)                                 |
| US17  | none in the web app; it loads the hosted staging app                               |

### Within each story

Checkpoints and unit tests first (new checkpoints fail before the code), then types and API, then
components and pages, then sample answers; register checkpoints in the same commit as their tests.

### Parallel opportunities

- **Setup**: T009 beside T002–T008.
- **Foundational**: T012, T013 and T015 together after T011; T020 and T021 together; the DM
  (T022–T027) and SDK (T028, T029) tracks beside everything.
- **Stories**: the `[P]` tasks of a phase run together once its tests are written. Stories with no
  dependency in the table can run as parallel slices if staffed, but each slice merges green on its
  own.

---

## Parallel Example: per story

| Story | Run together                                                     |
| ----- | ---------------------------------------------------------------- |
| US1   | T031; then T032, T033, T034, T035                                |
| US2   | T037; then T039, T041, T043, T044 beside T038                    |
| US18  | T046, T047, T048; then T049, T050, T051, T052, T053, T054        |
| US3   | T057 with T058; then T060 with T061; then T062, T063, T064, T067 |
| US4   | T070; then T072 beside T071                                      |
| US11  | T076                                                             |
| US12  | T079; then T083 beside T080–T082                                 |
| US13  | T084                                                             |
| US5   | T087 with T088; then T092, T093 beside T089–T091                 |
| US6   | T097; then T100, T101 beside T098–T099                           |
| US7   | T102                                                             |
| US8   | T106; then T109 beside T107–T108                                 |
| US14  | T112                                                             |
| US10  | T116; then T118 beside T117                                      |
| US16  | T121; then T124, T125, T126, T127 beside T123                    |
| US17  | T132, T133, T134 beside T128–T131                                |

```bash
# US18, after T045: write the three unit-test groups at once
Task: "Unit tests first for the record pages (T046)"
Task: "Unit tests first for the lists and Settings tabs (T047)"
Task: "Unit tests first for Home, the record tabs and the sign-in landings (T048)"
# then swap the skeletons in four disjoint sets of files
Task: "Spinner alone in the record pages (T050)"
Task: "Spinner alone in the lists (T051)"
Task: "Spinner alone in the regions that load on their own (T052)"
Task: "Spinner alone on the sign-in landings (T053)"
```

---

## Implementation Strategy

### MVP first (Phases 1–6)

1. Phase 1: the copy, proved unchanged, on SDK 3.2.0.
2. Phase 2: the gates, the PR journey run, and the paired DM and SDK pull requests opened.
3. Slice 1 (US1, US2, US18): sign-in, the shell in English, every route clean and accessible.
4. US3: the spec's smallest usable CRM, people on sign-in and the shell.
5. **Stop and validate**: journeys 1, 2, 4, 16 and 17 green on the PR run, ppl-25 pending only on
   T027's release.

### Incremental delivery (plan.md's slices, each ending green)

| Slice | Phases | Stories                    |
| ----- | ------ | -------------------------- |
| 1     | 3–5    | US1, US2, US18             |
| 2     | 6–10   | US3, US4, US11, US12, US13 |
| 3     | 11–15  | US5, US6, US7, US8, US14   |
| 4     | 16–18  | US9, US10, US15            |
| 5     | 19     | US16                       |
| 6     | 20     | US17                       |

Then Phase 21: take the DM and SDK releases, and prove the whole on the PR run and on staging.

### Parallel team strategy

After Phase 2, one person can own the DM and SDK pull requests while others take slices; US17
(the shell) is independent of slices 2–5 and can run beside them.

---

## Notes

- `[P]` tasks touch different files and wait on no unfinished task.
- Every phase ends with the gates and a green, named PR journey run; nothing is called done before.
- A retired checkpoint is marked deprecated, never deleted; the count never drops (`--no-regress`).
- Never `--no-verify`; a failing gate is fixed at its root (Principle VI).
