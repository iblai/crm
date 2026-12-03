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
- **Unit tests**: new ones mirror the source path under `__tests__/`
  (`components/crm/tag-picker.tsx` → `__tests__/components/crm/tag-picker.test.tsx`), and the first
  CRM's flat ones (`__tests__/permissions.test.ts` and the like) keep their paths; `.tsx` tests run
  in jsdom through `__tests__/utils/render.tsx` (T012). "Unit tests first" means new or extended
  tests, written before the change, that leave each listed file at ≥ 95 % lines once the change
  lands.
- **Journeys**: one test per checkpoint, titled `<id>: <actor> …`, in `e2e/journeys/NN-*.spec.ts`;
  `e2e/coverage.json` and `e2e/COVERAGE.md` change in the same commit ("register"). Records a
  journey creates are `E2E`-named. A platform state the throwaway platform can't produce is stubbed
  at the network boundary (R14).
- **Pending**: a checkpoint that waits on a DM or SDK release is `test.fixme` with a `// fixme:`
  reason and `"status": "pending"` until that release reaches the throwaway platform. A carried
  checkpoint that asserts a name a fallback replaces is rewritten to the fallback in the change
  that adds it (mem-07, in T070).
- **No DM or SDK change** (rei, 2026-12-01; constitution 2.4.0): a feature that needs one stays out
  for good: a name reads its FR-043 fallback, and there is no Unscheduled section and no per-field
  text chip for people or deals.
- **Gaps**: every wait on the DM or the SDK is listed under "Waiting on the Platform and the SDK"
  in spec.md (constitution I, II and V); T035 keeps it current.
- **Copy baseline**: a task that touches a file listed in `scripts/copy-baseline.json` (T014) moves
  that file's hard-coded copy into `messages/en.json` and drops its entry; T156 needs it empty.
- **Done**: a phase is done when the gates of quickstart §2 pass and a local journey run on a
  production build (quickstart §4) is green and named (Principle VI); CI runs no journeys.
- **(maintainer)**: the task needs rei: a decision, a credential, a Mac or a device.

---

## Phase 1: Setup (port the first CRM and prove the baseline)

**Purpose**: the first CRM, file for file, passing its own checks, on the SDK it will ship with.
Under the port rule (constitution 2.4.0), Phase 1's changes are proven by the first CRM's own
checks and journeys (T002, T006); Phase 2 builds Principle VI's gates, and every later change
passes them.

- [x] T001 Copy the first CRM into the repository root: from a clone of iblai/crm, `git archive 76078ab | tar -x -C <repository root>`; the result adds exactly 76078ab's 378 files and changes nothing under `.claude/`, `.specify/` or `specs/`. The copy carries the first CRM's behaviour under the constitution's port rule until each slice replaces it, and its pull request merges only after T034 has settled the polyfill, so that spec.md lists every SDK workaround the copy carries (R1, R14; constitution I, Development Workflow)
- [x] T002 Prove the copy unchanged: `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm i18n:check`, `pnpm e2e:coverage`, `pnpm test:coverage` and `pnpm build` pass with no edit; keep their output for the pull request (R14). The whole-tree format check also scans this repository's Spec Kit files, so `.oxfmtrc.json` ignores `.specify/**`, which Spec Kit generates, and the spec documents are formatted with oxfmt
- [x] T003 Create the staging Vercel project with `ENABLE_EXPERIMENTAL_COREPACK=1`, and set no base tag: iblai/crm already holds `v1.0.0` to `v1.9.2`, and when `revamp` (root commit b161501) replaces `main`, R12's release decision, it does so by `git merge -s ours --allow-unrelated-histories <remote>/main` on `revamp` and a fast-forward of `main`, which keeps `revamp`'s tree and makes `v1.9.2` reachable, so the first release is one step above it (R12, FR-125) (maintainer)
- [x] T004 Create the throwaway platform's `iblai.env` by running `/iblai-vibe-connect --origin http://localhost:3000` from an empty directory, and move it into the repository root without printing it; the platform must accept `http://localhost:3000` as a return origin (quickstart, Prerequisites)
- [x] T005 Create the journey accounts with `pnpm e2e:accounts` (`e2e/create-accounts.mjs`): an admin, and a member holding the CRM User role; then, before T006 runs anything on the platform, probe it: its CRM roles are seeded (the member holds CRM User) and a default pipeline exists; record both with the run (R4, FR-123; constitution III). The accounts exist: the 2026-12-02 runs signed in as both, and T095 records the probe
- [x] T006 Run the carried journeys on the baseline (`pnpm build && pnpm start`, then `pnpm test:e2e`), first proving that `pnpm start` serves the standalone build (else start `node .next/standalone/server.js`, here and in T019; R4), and mark each failing checkpoint pending in its `e2e/journeys/*.spec.ts`, `e2e/coverage.json` and `e2e/COVERAGE.md`, with the reason; expected: the five sample and house checkpoints that look for "Upgrade for free" (spec Changes; fixed in T135). Run on 2026-12-02 (on `:3200` with the build's `NEXT_PUBLIC_APP_URL` also exported to Playwright, which auth-10, smp-06 and house-04, -14 and -16 read): exactly those five failed; ppl-08 failed once on a network error and passed with all of journey 4 on the re-run
- [x] T007 Move `@iblai/iblai-js` from 3.1.0 to exactly 3.6.0 (the latest release; the maintainer chose it over 3.2.0 on 2026-12-02) in `package.json` and `pnpm-lock.yaml` as a change of its own, re-run every journey, and get T006's pass and pending set back (R2, Principle VI). Run on 2026-12-02 (production build on `:3000`): 168 passed, the same 5 pending, and tag-02, con-01 and house-03 failed on network errors (`ERR_NETWORK_CHANGED`, "No connection to the server"), leaving tag-03 to tag-05 not run; journeys 8, 16 and 19 re-run on the same build passed
- [x] T008 Remove `@tauri-apps/plugin-opener` from `package.json` and `pnpm-lock.yaml`: neither the app nor the SDK imports it. `@tauri-apps/api` and `@tauri-apps/plugin-os` stay as the SDK's optional peers: `@iblai/web-utils` 3.0.2 imports `@tauri-apps/plugin-os` at its top level, and without it `next build` fails with "Can't resolve '@tauri-apps/plugin-os'" (plan, Primary Dependencies)
- [x] T009 [P] Delete what the rebuild doesn't carry: `docs/` (folded into spec.md and first-crm-reference.md, and contradicting the code in ten places), and the first CRM's agent setup `CLAUDE.md`, `AGENTS.md` and `.mcp.json`, which describe four languages and the old gates

---

## Phase 2: Foundational (gates, test infrastructure, the gap list)

**Purpose**: Principle VI's gates exist before the first change they judge.

**⚠️ CRITICAL**: T010–T021 block every story. T034 and T035 keep the gap list.

### Gates and test infrastructure

- [x] T010 Add the unit-test environment the OS uses (os@804efb8a) as exact devDependencies in `package.json`: `jsdom` 26.1.0, `@testing-library/react` 16.3.0, `@testing-library/dom` 10.4.0 and `@testing-library/user-event` 14.6.1; the gate covers `.tsx`, and the first CRM tested no component (R5)
- [x] T011 Rewrite `vitest.config.ts`: tests in `__tests__/**/*.test.{ts,tsx}`, jsdom for `.tsx`, v8 coverage over all app code (`app/`, `components/`, `lib/`, `hooks/`, `providers/`, `store/`, `i18n/`, `proxy.ts`, `next.config.ts`) minus tests, `.d.ts` and `components/ui/`, with a `json` reporter for T013; drop the 13-file list and its 85/70 thresholds (R5). Vitest 4 has no per-glob environment, so `.ts` and `.tsx` are two projects, and the jsdom one runs `@iblai/*` through Vite: Node can't resolve the SDK's `next/navigation` import, and only Vite-loaded modules see the stubs
- [x] T012 [P] Add `__tests__/utils/render.tsx`: renders with `messages/en.json` through next-intl, a fresh store from `store/iblai-store.ts`, `next/navigation` stubs, and a `fetch` stub that fails the test on any request it wasn't given; it is the jsdom project's setup file, and `store/iblai-store.ts` gains `makeStore()`
- [x] T013 [P] Adapt the OS's coverage gate (os@804efb8a) into `scripts/check-test-coverage.sh`: the v8 provider, an empty skip list with only the generic exclusions (tests, `.d.ts`, `e2e/`, `scripts/`, `public/`, `components/ui/`, `vitest.config.ts`), `MIN_COVERAGE=95` on every touched `.ts`/`.tsx`, and no default base: exit 1 when `BASE_BRANCH` is unset, can't be resolved or shares no merge base with `HEAD` (`revamp` shares no history with `main`), instead of falling back to `HEAD~1` or reading a failed diff as no changed files; CI (T018) and the pre-push hook (T017) pass it (R5)
- [x] T014 Turn the i18n check into the copy check: move `scripts/validate-i18n.mjs` to `scripts/check-copy.mjs`, checking the one catalog, `messages/en.json`, for a literal key used but missing, an empty value, "tenant", "company" or "companies", and an ASCII apostrophe or `...`; make it also fail on copy hard-coded in a component (letters in JSX text, in an `aria-label`, `title`, `placeholder` or `alt` string, or in a `toast(…)` message, under `app/` and `components/`), except the offenders its first run records in `scripts/copy-baseline.json`; the check also fails on a baseline entry that no longer offends, so the baseline only shrinks; rename the script `copy:check` in `package.json` and update `.github/workflows/ci.yml` and `CONTRIBUTING.md` (R15, FR-110, SC-004). It reads the code through Next's own SWC parser, and its first run recorded 6 strings in 5 files; the About tab's role names sit in a data array, which the check can't see, so T121 has no baseline entry to drop
- [x] T015 [P] Extend the registry checker `e2e/scripts/check-journey-coverage.mjs` per contracts/journey-registry.md: every route of the inventory in some journey's `routes` (derived from each `page.tsx`, `route.ts` and `manifest.ts` under `app/`, with `not-found.tsx` as "any unknown path", plus "every response"); every page and route file in some journey's `sourceFiles`, with only layouts exempt; ≥ 6 checkpoints per 1,000 app lines and ≥ 95 % import reach from the visited pages, their layouts and `proxy.ts`, both ported from base's `skills/start/iblai-vibe-scaffold/assets/shared/e2e/coverage.mjs`; keep the two-way ids and the registered specs, and measure `--no-regress` against the same `BASE_BRANCH` as T013, failing the same way when it is unset, not against the default branch (R13)
- [x] T016 Register the routes: add `routes` to every journey in `e2e/coverage.json` and map `app/not-found.tsx`, `app/sso-login-complete/page.tsx` and `app/api/auth-redirect/route.ts` into `sourceFiles` (`/manifest.webmanifest` and "every response" go to journey 2, whose nav-12 and nav-13 arrive in T043); regenerate `e2e/COVERAGE.md` (the checker's `--write` now generates it and `summary` from the registry, and fails while either is stale); in `package.json`, make `pnpm test` run the checker after Vitest (it always checks every page, so `--all` is gone), and `pnpm test:coverage` run `bash scripts/check-test-coverage.sh`, the constitution's named gate
- [x] T017 Add the pre-push hook: `husky` 9.1.7 as an exact devDependency with `"prepare": "husky"` in `package.json`, and `.husky/pre-push`, which sets `BASE_BRANCH="$1/revamp"` (git passes pre-push the remote's name as `$1`; `main` once `revamp` replaces it) and runs `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm copy:check`, `pnpm test`, `pnpm test:coverage`, the registry check with `--no-regress`, `pnpm build`, and `cargo test` in `src-tauri/` when shell files changed (R5)
- [x] T018 Update `.github/workflows/ci.yml`: `fetch-depth: 0`; `pnpm copy:check`; `pnpm test` (Vitest and the registry check); on pull requests, the registry check with `--no-regress` and `pnpm test:coverage`, both with `BASE_BRANCH=origin/${{ github.base_ref }}`; `pnpm build`; drop the `e2e:coverage` step this replaces (R5, FR-120)
- [x] T019 Add `.github/workflows/e2e.yml` on every pull request: a frozen install; a production build with the throwaway platform's public settings (`APP_HOST=http://localhost:3000`, its `NEXT_PUBLIC_*` addresses, `NEXT_PUBLIC_MAIN_TENANT_KEY=main`); `pnpm start` on :3000 (or the standalone server, per T006); Playwright's Chromium; `pnpm test:e2e` (desktop Chrome, and journey 14 on the phone project); the HTML report and traces uploaded; one `concurrency` group without cancel-in-progress; a missing `PLAYWRIGHT_*` secret fails the job, and no credential is printed; actions pinned to commit SHAs like `ci.yml`; the maintainer makes it a required check (R4, FR-121, FR-123). Reversed on 2026-12-02 (rei; constitution 2.6.0): CI runs no journeys, and `e2e.yml` is deleted
- [x] T020 [P] Remove the configuration nothing reads from `lib/iblai/config.ts` (the `window.__ENV__` override, the `axdUrl` getter, `NEXT_PUBLIC_BASE_WS_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_OS_URL`, `NEXT_PUBLIC_ENABLE_RBAC`), `.env.example` and `iblai.env.example`, with unit tests first in `__tests__/config.test.ts` (spec Changes, "Not carried"). `iblai.env.example` holds none of them, and base's vibe skills read its other keys, so it is unchanged
- [x] T021 [P] Delete `components/crm/deals/owner-filter.tsx`, and remove its keys and the other unreachable keys from `messages/en.json`; keys built at runtime (`enums.*` and the typed unions) stay (spec Changes, "Not carried")

### The gap list

T022–T033 (the six DM changes, their pull request and the five SDK changes) are dropped, with
T058, T071, T082, T089, T100 and T151–T153, which made or took them: the maintainer decided on
2026-12-01 that the rebuild changes neither the DM nor the SDK (constitution 2.4.0).

- [x] T034 Settle R2's open question: if the server `localStorage` polyfill in `next.config.ts` and the dev script's `--no-experimental-webstorage` exist because of the SDK, list them in spec.md's "Waiting on the Platform and the SDK" as workarounds kept while the SDK doesn't change; otherwise record in R2 that they don't
- [x] T035 Keep spec.md's "Waiting on the Platform and the SDK" current: add each gap a task finds (T034's, if any), and remove an entry only if a DM or SDK change lands after all and the CRM has taken it (constitution I, II and V). Current on 2026-12-03: this run added the inbox list off the content line (FR-027) and the bell's menu staying open after View all (FR-096)

**Checkpoint**: the gates run locally, in pre-push and in CI, and a local journey run is green
with T006's pending set.

---

## Phase 3: User Story 1 - Sign in and land on your platform's CRM (Priority: P1, slice 1)

**Goal**: sign-in lands every user on a platform they belong to; a broken link ends on a notice.

**Independent Test**: spec US1. Open the root signed out, sign in and land home; then `/join`, the
notices, the sign-in hop with a foreign target, and the landings with broken payloads (journey 1).

### Tests for User Story 1

- [x] T036 [US1] Write auth-13 (a sign-in return whose saved path is malformed reaches home) and auth-14 (a remembered platform the user has left, stubbed, lands on one they belong to) in `e2e/journeys/01-authentication.spec.ts`, and register them
- [x] T037 [P] [US1] Unit tests first for `lib/iblai/sso-redirect.ts`, `lib/iblai/tenant.ts`, `lib/iblai/house-journeys.ts`, `components/tenant-redirect.tsx` and `providers/iblai-providers.tsx`

### Implementation for User Story 1

- [x] T038 [P] [US1] Guard the saved-path decode in `lib/iblai/sso-redirect.ts`: a malformed `%` sequence, or a path naming another platform than data-model.md Platform.key of the session, falls back to `/` (FR-012, auth-13)
- [x] T039 [P] [US1] Make `components/tenant-redirect.tsx` follow FR-013: the remembered data-model.md Platform.key only while the user still belongs to it and it isn't the community platform, else their first other platform, else the community one, reusing `ownOrg` from `lib/iblai/house-journeys.ts`; drop its stray branch (auth-14)
- [x] T040 [P] [US1] Remove the dead `/version` public path from `providers/iblai-providers.tsx` (spec Changes, "Not carried")
- [x] T041 [US1] Mute the SDK's session tokens in the console in every environment, not only production: `providers/iblai-providers.tsx` keeps its production mute and also drops any console line that contains a stored session token, whatever its prefix; the mute stays while the SDK keeps logging tokens (constitution I; FR-018)
- [x] T042 [P] [US1] Keep the entry gate in `lib/crm/permissions.ts` on data-model.md CRM permissions: `can_view_crm_*` enters, while `can_write_crm_*` or `can_crm_invite` alone never does; and on data-model.md Device state's switch-back markers (one bounce per trip); cover each branch, a Viewer's and an Inviter's flags among them, in `__tests__/permissions.test.ts` (FR-015)

**Checkpoint**: journey 1 green, auth-13 and auth-14 included.

---

## Phase 4: User Story 2 - Find your way around the shell (Priority: P1, slice 1)

**Goal**: the OS's shell, English everywhere, "platform" for the platform, and a reason on every
bounce.

**Independent Test**: spec US2. Click every sidebar row, check breadcrumbs and tab titles, collapse
the sidebar, set a Spanish profile language and see English stay, switch to User mode and reload,
open the footer items and the chooser (journey 2).

### Tests for User Story 2

- [x] T043 [US2] In `e2e/journeys/02-shell-navigation.spec.ts`: rewrite nav-05 (a Spanish profile language leaves every screen and the SDK's parts in English; restore the language; serial), extend nav-06 to assert the reason shown on the bounce from `/settings`, and write nav-12 (the manifest), nav-13 (security headers and an enforced content policy under `pnpm start`), nav-14 (`<html lang="en">`), nav-15 (an unnamed platform, stubbed, reads "Platform {short key}" in the breadcrumb, the profile and the switch-back message) and nav-16 (on every page route, the page header, toolbar and first row start on one left edge and the right cluster ends on its twin, within 1 px, measured with `getBoundingClientRect`); register them
- [x] T044 [P] [US2] Unit tests first for `i18n/config.ts`, `i18n/request.ts`, `components/web-containers-locale-provider.tsx`, `app/layout.tsx`, `app/platform/[tenantKey]/layout.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `components/crm/admin-mode.tsx`, `components/crm/admin-mode-switch.tsx`, `lib/iblai/tenant.ts`, `lib/crm/format.ts`, `proxy.ts`, `app/manifest.ts` and `next.config.ts`

### Implementation for User Story 2

- [x] T045 [US2] English only (R15, FR-110): delete `messages/es.json`, `messages/fr.json`, `messages/zh.json`, `lib/locale-cookie.ts`, `components/language-preference-sync.tsx` and `__tests__/locale.test.ts`; `i18n/config.ts` and `i18n/request.ts` serve the single locale `en` with no cookie or profile read; `app/platform/[tenantKey]/layout.tsx` drops the sync; `components/web-containers-locale-provider.tsx` passes the fixed locale `en` to `WebContainersI18nProvider`; `app/layout.tsx` declares `<html lang="en">` and reads no locale cookie (FR-026)
- [x] T046 [P] [US2] Format in English: every `Intl` call in `lib/crm/format.ts` passes `en`, so the browser's locale never reaches a date, number or amount (FR-112)
- [x] T047 [US2] Say "platform" for the platform in `messages/en.json`: "Create your organization", "No access to this organization", "Organization key", "This organization", "community org", the unnamed and breadcrumb labels, and the help texts that use the word that way; update every journey assertion that quotes the old text (FR-111, spec Changes)
- [x] T048 [P] [US2] Label an unnamed platform, or one known only by its generated key (data-model.md Platform.key), "Platform {short key}" through `lib/iblai/tenant.ts`, in the breadcrumb, the profile and the switch-back message (data-model.md Platform.name; FR-022, nav-15)
- [x] T049 [US2] Say why on every bounce from Settings: anyone FR-080 doesn't let in is sent home from `app/platform/[tenantKey]/settings/page.tsx` with a catalog message, also when switching to User mode there; `components/crm/admin-mode.tsx` keeps Admin mode for data-model.md Platform.is_admin per platform under data-model.md Device state `crm:user-mode:<platform>` (FR-023, FR-080, nav-06)
- [x] T050 [P] [US2] Drop the unused `x-pathname` request header from `proxy.ts`, keeping `applyCsp`, enforced outside `next dev`, with `frameAncestors: 'none'` (FR-126; spec Changes, "Not carried")
- [x] T051 [P] [US2] Hold `app/manifest.ts` to FR-026 (name, short name, start, display, `public/icon-256.png` and `public/icon-1024.png`, one theme colour) and the headers in `next.config.ts` to FR-126; change only what differs
- [x] T052 [US2] Fix each misaligned edge nav-16 finds at its root, in the file it names, with unit tests first for every file touched (FR-027). Passed locally on 2026-12-02 (production build on :3000). The record pages gained the h1 nav-16 measures from; its other misses were the check: a record's header card now lines up by its outer edge, a page is measured once its loading screens are gone, and the SDK inbox list starting at the main column's edge is a listed gap (FR-027)

**Checkpoint**: journey 2 green, nav-05 and nav-12 to nav-16 included.

---

## Phase 5: User Story 18 - Every page is clean and accessible (Priority: P2, slice 1)

**Goal**: every route free of console errors and serious accessibility violations, contrast
included, with the spinner as the only loading screen.

**Independent Test**: spec US18. Visit every route as the admin and as the member with the console
watched and axe run on each (journeys 16 and 17).

### Tests for User Story 18

- [x] T053 [US18] Write con-03 in `e2e/journeys/16-ui-render-console-errors.spec.ts` (every record page, onboarding, the platform preview as house-03 reaches it, the sign-in landings, `/join`, the error notices and not-found, as the admin and as the member: no console errors), and a11y-05 (every page route of the inventory, the platform preview included: serious and critical violations fail, colour contrast included) and a11y-06 (each loading screen, held open by a stalled request, is the spinner alone with an accessible name) in `e2e/journeys/17-accessibility-wcag.spec.ts`; make a11y-01 fail on contrast too; register them. Named run: 2026-12-03 00:11 (+08:00), production build of 94c60d7 plus the uncommitted tree on :3000, the throwaway platform, Chrome and the phone: 204 passed (202 checkpoints and two sign-ins), none failed or skipped, 26.0 min
- [x] T054 [P] [US18] Unit tests first for the record pages `app/platform/[tenantKey]/people/[id]/page.tsx`, `app/platform/[tenantKey]/organizations/[id]/page.tsx` and `app/platform/[tenantKey]/deals/[id]/page.tsx`
- [x] T055 [P] [US18] Unit tests first for `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `components/crm/people/people-table.tsx`, `components/crm/organizations/organizations-table.tsx`, `components/crm/deals/deals-table.tsx`, `components/crm/deals/deal-board.tsx`, `components/crm/settings/pipelines-tab.tsx` and `components/crm/settings/lead-sources-tab.tsx`
- [x] T056 [P] [US18] Unit tests first for `app/platform/[tenantKey]/page.tsx`, `components/crm/activity-timeline.tsx`, `components/crm/history-tab.tsx`, `components/crm/people/deals-mini-table.tsx`, `components/crm/people/person-merge-dialog.tsx`, `app/sso-login-complete/page.tsx`, `app/mobile-sso-login/page.tsx` and `components/loading-screen.tsx`

### Implementation for User Story 18

- [x] T057 [P] [US18] Darken the light theme's `--muted-foreground` in `app/iblai-styles.css` (#717985, 4.39:1 on white) to the nearest grey with ≥ 4.5:1 on #ffffff and on #f5f7fb; a local workaround, kept while the SDK doesn't change and listed in spec.md (constitution I; FR-116)
- [x] T059 [P] [US18] Spinner alone in T054's record pages: the skeletons give way to the SDK `Spinner`, captionless and named for screen readers, full height until the main query resolves (R9, FR-114)
- [x] T060 [P] [US18] Spinner alone in T055's lists and Settings tabs, the same way (R9, FR-114)
- [x] T061 [P] [US18] Spinner alone in the regions that load on their own, Home's panels and T056's record tabs and merge dialog: each shows it inside its own fixed-height frame, and a refetch keeps the old content marked `aria-busy` (R9, FR-114)
- [x] T062 [P] [US18] The sign-in landings `app/sso-login-complete/page.tsx` and `app/mobile-sso-login/page.tsx` show the spinner alone, "Completing sign-in…" becoming its accessible name; drop the caption and the unused overlay from `components/loading-screen.tsx` (spec Changes)
- [x] T063 [P] [US18] Take the dialog's screen-reader "Close" in `components/ui/dialog.tsx` from `messages/en.json`, dropping its copy-baseline entry (FR-110)
- [x] T064 [US18] Run journeys 16 and 17 and fix each console error and violation at its root, in the file it names, with unit tests first for every file touched (FR-116, FR-117). Fixed at the root: the tabs' inactive text and the muted grey on the selection tint (`components/ui/tabs.tsx`, `app/iblai-styles.css`), the avatar palette and the tag text (`lib/crm/format.ts`, `components/crm/tag-chip.tsx`), and the stage steps' contrast and names (`components/crm/deals/stage-stepper.tsx`). Named run: 2026-12-03 00:11 (+08:00), production build of 94c60d7 plus the uncommitted tree on :3000, the throwaway platform, Chrome and the phone: 204 passed (202 checkpoints and two sign-ins), none failed or skipped, 26.0 min

**Checkpoint**: journeys 16 and 17 green on every route; slice 1 ends here.

---

## Phase 6: User Story 3 - Keep the people you work with (Priority: P1, slice 2) 🎯 MVP

**Goal**: people found, paged and named by the platform, never through a capped list.

**Independent Test**: spec US3. On the throwaway platform, create a person, find, edit, tag and
star them, log a note, merge a duplicate and delete them, seeing each step in the list and on the
record, and the edits in History (journey 4).

### Tests for User Story 3

- [x] T065 [US3] Write ppl-23 (over a hundred tags: the tag picker and the Tags filter find one beyond the first hundred through the platform's search), ppl-24 (Enter twice in the timeline composer logs one activity) and ppl-25 (more deals, activities or members than one page holds: the Deals tab and the timeline page through every record, and every owner reads "User #id", none named from a capped list) in `e2e/journeys/04-people.spec.ts`; register them. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform); ppl-25's count now matches "51 deals" exactly, not the pager's "1–50 of 51 deals"
- [x] T066 [P] [US3] Unit tests first for `lib/crm/api.ts`, `lib/crm/sample/respond.ts`, `lib/crm/sample/data.ts`, `hooks/use-members.ts`, `components/crm/owner-select.tsx`, `components/crm/people/person-link-user-dialog.tsx`, `components/crm/tag-picker.tsx`, `components/crm/view-bar.tsx`, `components/crm/favorites-section.tsx` and `components/crm/people/person-dialog.tsx`, extending T054–T056's tests for the person page, the people table, the timeline, History and the Deals tab

### Implementation for User Story 3

- [x] T067 [P] [US3] One fallback for the names the platform doesn't supply, in `lib/crm/types.ts`: an owner, stage, source or pipeline reads "User #id", "Stage #id", "Source #id" or "Pipeline #id", and an empty owner "Unassigned" (FR-043)
- [x] T068 [US3] Page the lookups in `lib/crm/api.ts`: members by `query` with paging (no 200 cap), tags by `search`, favorites with `page_size=8`, a record's deals, and its timeline's Open and History sections as separate paged queries (FR-043–FR-045, FR-064, FR-094)
- [x] T069 [P] [US3] Answer T068's reads in the sample, and default its lists to the platform's 50 per page, in `lib/crm/sample/respond.ts` and `lib/crm/sample/data.ts` (contracts/platform-api.md, "Sample answers"; FR-100)
- [x] T070 [US3] Pick members by search and drop the capped name lists now (the port rule): `hooks/use-members.ts` searches `members/?query=` and keeps no first-200 list, `components/crm/owner-select.tsx` and `components/crm/people/person-link-user-dialog.tsx` use it, each option showing data-model.md Member.name and Member.username, and Member.email only when the platform returns it, and every other place that named owners, stages, sources or pipelines from a capped list (`components/crm/people/people-table.tsx`, `app/platform/[tenantKey]/people/[id]/page.tsx`, `components/crm/organizations/organizations-table.tsx`, `app/platform/[tenantKey]/organizations/[id]/page.tsx`, `components/crm/history-tab.tsx`, `components/crm/deals/owner-avatar.tsx`, `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/deals/[id]/page.tsx`) shows "User #id", "Stage #id", "Source #id" or "Pipeline #id" (FR-043, with no DM change); mem-07's owner assertion becomes "User #id" in the same change, with unit tests first for every file touched (data-model.md Person.owner, Person.platform_user, Member.user_id; FR-038, FR-043)
- [x] T072 [P] [US3] Tags by search: `components/crm/tag-picker.tsx` searches `tags/?search=` as the user types and offers "Create “name”" when no tag has that exact name, its field stopping at data-model.md Tag.name's limit; the Tags filter chip in `components/crm/view-bar.tsx` searches the same way (FR-045, ppl-23)
- [x] T073 [P] [US3] Page the record tabs: `components/crm/people/deals-mini-table.tsx` pages the record's deals with the platform's count, showing data-model.md Deal.status, Deal.lead_value in Deal.currency and Deal.expected_close_date, and the stage as "Stage #id" with no pipeline list (FR-043); `components/crm/activity-timeline.tsx` shows Open and History as two paged platform queries (FR-044, FR-064)
- [x] T074 [US3] One activity per composer submission in `components/crm/activity-timeline.tsx`: Enter does nothing while a create is in flight, and a note is logged done (data-model.md Activity.type, Activity.is_done; FR-064, ppl-24)
- [x] T075 [US3] Other emails and phones on `app/platform/[tenantKey]/people/[id]/page.tsx`: an entry another tool wrote as a label and a value shows as "label: value", and edits write plain values, comma-separated (data-model.md Person.emails, Person.contact_numbers; R7)
- [x] T076 [P] [US3] Favorites: `components/crm/favorites-section.tsx` lists the newest eight from `favorites/?page_size=8`, hides when there are none and shows one star flyout on the rail, each favorite holding one of data-model.md Favorite's person, organization or deal (FR-094)
- [x] T077 [US3] Keep the person rules the port carries in `components/crm/people/person-dialog.tsx` and the record's inline editors: data-model.md Person.name, Person.primary_email, Person.job_title, Person.unique_id, Person.lifecycle_stage, Person.organization, Person.owner and Person.tags; Person.active and Person.platform_user drive the Linked and Inactive badges; Person.created_at and Person.updated_at stay read-only (FR-034–FR-036)

**Checkpoint**: journey 4 green; with Phases 3–5 this is the MVP.

---

## Phase 7: User Story 4 - Keep the organizations your people belong to (Priority: P2, slice 2)

**Goal**: organizations get People's Columns, and a People tab that pages.

**Independent Test**: spec US4. Create an organization, add a contact from it, log a note, edit
the street, open a deal for its contact, star it and delete it (journey 5).

### Tests for User Story 4

- [x] T078 [US4] Write org-09 (hide Location in Columns) and org-10 (the People tab shows no count until it arrives, then pages through every person) in `e2e/journeys/05-organizations.spec.ts`; register them. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform): org-09 and org-10
- [x] T079 [P] [US4] Unit tests first for `app/platform/[tenantKey]/organizations/page.tsx` and `components/crm/organizations/organization-dialog.tsx`, extending T054–T055's tests for the organization page and table

### Implementation for User Story 4

- [x] T080 [US4] Columns for Organizations: pass the list's columns to the Columns control of `components/crm/view-bar.tsx` from `app/platform/[tenantKey]/organizations/page.tsx` and honour them in `components/crm/organizations/organizations-table.tsx`, every column but Name hideable (FR-040, Principle VII)
- [x] T081 [P] [US4] Page the People tab in `app/platform/[tenantKey]/organizations/[id]/page.tsx` with the platform's count, showing no count until it arrives (FR-042, org-10)
- [x] T083 [US4] Keep the organization rules the port carries in `components/crm/organizations/organization-dialog.tsx` and the record's inline editors: data-model.md Organization.name (a clash reads "Already in use on this platform"), Organization.address (a blank removes the key), Organization.tags, and Organization.created_at and Organization.updated_at read-only (FR-041, FR-042)

**Checkpoint**: journey 5 green, org-09 and org-10 included.

---

## Phase 8: User Story 11 - Label records with shared tags (Priority: P3, slice 2)

**Goal**: New tag creates exactly one tag, in the colour shown.

**Independent Test**: spec US11. Create, find, recolour and filter by a tag, then delete it
(journey 8).

- [x] T084 [US11] Write tag-06 (Enter twice in New tag creates one tag; an invalid custom hex keeps Create disabled) in `e2e/journeys/08-tags.spec.ts`; register it. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform)
- [x] T085 [P] [US11] Unit tests first for `components/crm/tags/tag-dialog.tsx` and `components/crm/tags/tag-color-picker.tsx`, extending T055's tests for `app/platform/[tenantKey]/tags/page.tsx`
- [x] T086 [US11] New tag in `components/crm/tags/tag-dialog.tsx` and `components/crm/tags/tag-color-picker.tsx` sends one request per submission, and never the last valid colour while the hex shown is invalid; cards keep data-model.md Tag.name, Tag.color and Tag.created_at (FR-090, FR-091, tag-06)

**Checkpoint**: journey 8 green.

---

## Phase 9: User Story 12 - Save the way you look at a list (Priority: P3, slice 2)

**Goal**: views on every list, paged from the platform; chips that match the field they name.

**Independent Test**: spec US12. On People, sort, filter by lifecycle, hide a column, save a view,
switch to All and back, then delete it (journey 9).

- [x] T087 [US12] Write view-08 (on Organizations and on Deals, a view saved with a filter and a sort restores both), view-09 (the Organizations Name chip sends one request after a 300 ms pause, and its results match names only) and view-10 (with more saved views than one page holds, typing a view's name finds it through the platform's search) in `e2e/journeys/09-saved-views.spec.ts`; register them. view-08 found the Name chip's pause dropping a sort picked during it (`components/crm/view-bar.tsx`). Named run: 2026-12-03 00:11 (+08:00), production build of 94c60d7 plus the uncommitted tree on :3000, the throwaway platform, Chrome and the phone: 204 passed (202 checkpoints and two sign-ins), none failed or skipped, 26.0 min
- [x] T088 [P] [US12] Unit tests first for `lib/crm/views.ts` in `__tests__/views.test.ts`, extending T066's tests for `components/crm/view-bar.tsx` and `lib/crm/sample/respond.ts`
- [x] T090 [US12] The owner chip's empty choice reads "Any owner" and sends no filter; the per-field text chips for people and deals (Name, Email, Job title, Title) go while search stays (FR-033, FR-054); and the Organizations Name chip applies 300 ms after typing stops; in `components/crm/view-bar.tsx`, `lib/crm/views.ts` and `messages/en.json` (FR-093, view-09)
- [x] T091 [US12] Page and search the views picker in `components/crm/view-bar.tsx` from `views/` instead of the first hundred, keeping data-model.md Saved view.object_type, Saved view.name, Saved view.type, Saved view.columns, Saved view.filters, Saved view.sorts and Saved view.group_by; a stored filter the list no longer supports is dropped on load (FR-092)
- [x] T092 [P] [US12] Answer the paged, searched views list in `lib/crm/sample/respond.ts`, and drop the sample's Activities view from `lib/crm/sample/data.ts` (FR-092, FR-100)

**Checkpoint**: journey 9 green.

---

## Phase 10: User Story 13 - Jump anywhere with ⌘K (Priority: P3, slice 2)

**Goal**: the palette offers only what the user may open.

**Independent Test**: spec US13. Open the palette, go to People, create and find a person, see a
nonsense query list nothing, and close back to Search (journey 3).

- [x] T093 [P] [US13] Unit tests first for `components/crm/command-palette.tsx`
- [x] T094 [US13] Offer Settings under Go to only to those FR-080 lets in (a non-admin CRM Manager by data-model.md CRM permissions `can_write_crm_pipelines`, or Admin mode for an admin or for anyone on the community platform), in `components/crm/command-palette.tsx` (FR-080, FR-095)

**Checkpoint**: journey 3 green; slice 2 ends here.

---

## Phase 11: User Story 5 - Move deals through pipeline stages (Priority: P2, slice 3)

**Goal**: one move rule everywhere, refusals rolled back, names and totals from the platform.

**Independent Test**: spec US5. Create a deal, move it, switch to the table, then win, lose,
reopen and delete it from its page, with History recording every stage (journey 6).

### Tests for User Story 5

- [x] T095 [US5] Before slice 3, re-run T005's probe, since a throwaway platform can be reset: its CRM roles are seeded (T005's member holds CRM User) and a default pipeline exists; record both with the run (constitution III). Probed through the 2026-12-02 run (no pull request yet): mem-01 lands the member on Home, which needs the CRM User role, and deal-01 and deal-02 create a deal from Deals onto the board's first stage, which needs a default pipeline (T107)
- [x] T096 [US5] Write deal-21 (a move the platform refuses, stubbed: the card returns to its stage and the reason shows) and deal-22 (a platform without a default pipeline, stubbed: Deals and New deal say so and pick no pipeline) in `e2e/journeys/06-deals.spec.ts`; register them. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform): deal-21 and deal-22
- [x] T097 [P] [US5] Unit tests first for `lib/crm/deals.ts` in `__tests__/deals.test.ts`, `components/crm/deals/deal-card.tsx`, `deal-dialog.tsx`, `lost-dialog.tsx`, `owner-avatar.tsx`, `stage-stepper.tsx`, `use-lookups.ts` and `app/platform/[tenantKey]/deals/page.tsx`, extending T054–T055's tests for the board, the table and the deal page

### Implementation for User Story 5

- [x] T098 [P] [US5] One move rule for drag, Move to… and the stage pills in `lib/crm/deals.ts`, following data-model.md Deal's state transitions, which set Deal.status, Deal.closed_at and Deal.lost_reason (FR-053)
- [x] T099 [US5] Refused moves roll back: `components/crm/deals/deal-board.tsx` returns the card to its stage and shows why, and the Won, Lost (`components/crm/deals/lost-dialog.tsx`) and reopen questions stay open when the platform refuses, on the board and on `app/platform/[tenantKey]/deals/[id]/page.tsx` (FR-053, deal-21)
- [x] T101 [US5] Board totals in one currency: each column's total in the overview's `deals.currency`, else `NEXT_PUBLIC_DEFAULT_CURRENCY`, as an unconverted sum, in `components/crm/deals/deal-board.tsx` (R8, FR-051)
- [x] T102 [P] [US5] The Pipeline select on `app/platform/[tenantKey]/deals/page.tsx` starts on data-model.md Pipeline.is_default, drops a stage filter from another pipeline on change, and never shows another pipeline's deals while loading; the layout is kept under data-model.md Device state's deals layout while no view is selected (FR-050)
- [x] T103 [P] [US5] The stage pills in `components/crm/deals/stage-stepper.tsx` stop marking Won as done for a deal in a Lost stage placed after it (data-model.md Stage.is_won, Stage.is_lost; FR-056)
- [x] T104 [US5] New deal in `components/crm/deals/deal-dialog.tsx` refuses a negative value (data-model.md Deal.lead_value), and keeps Deal.title, Deal.person (bringing its organization), Deal.organization, Deal.pipeline, Deal.stage (no open stage: Create stays disabled, saying why), Deal.currency, Deal.source, Deal.expected_close_date, Deal.owner, Deal.description and Deal.tags (FR-055, deal-18)
- [x] T105 [US5] Correct the deal copy in `messages/en.json`: search covers the title and the description; staleness follows any change (data-model.md Deal.is_stale); reopening clears the closed date; a new deal can start in any open stage (spec Changes)
- [x] T106 [US5] Read pipelines from the platform: the deal page fetches its pipeline by id (`pipelines/{id}/`) for its name and stage pills, the Pipeline and Source selects on `app/platform/[tenantKey]/deals/page.tsx` and in `components/crm/deals/deal-dialog.tsx` page `pipelines/` and `lead-sources/`, and `components/crm/deals/use-lookups.ts` keeps no first-100 list, so a stage outside the loaded pipeline, or a source, reads "Stage #id" or "Source #id" (FR-043); each new read gets its sample answer (constitution II; spec Changes)
- [x] T107 [US5] With no default pipeline, Deals and New deal say so and pick none: replace the fallback to the first pipeline in `components/crm/deals/use-lookups.ts` (data-model.md Pipeline.is_default; FR-057, deal-22)

**Checkpoint**: journey 6 green, deal-21 included.

---

## Phase 12: User Story 6 - Keep track of calls, meetings, tasks and notes (Priority: P2, slice 3)

**Goal**: each Activities section is the platform's own query, most urgent first.

**Independent Test**: spec US6. Schedule a task for tomorrow and find it under Upcoming, switch
scope, filter by status and range, see it on Home's Up next, edit it, mark it done and delete it
(journey 7).

- [x] T108 [US6] Write act-13 (more activities than one page holds: each section shows the platform's most urgent first, Done the last changed, with its own count and paging) in `e2e/journeys/07-activities.spec.ts`; register it. Named run: 2026-12-03 00:11 (+08:00), production build of 94c60d7 plus the uncommitted tree on :3000, the throwaway platform, Chrome and the phone: 204 passed (202 checkpoints and two sign-ins), none failed or skipped, 26.0 min
- [x] T109 [P] [US6] Unit tests first for `lib/crm/activities.ts` in `__tests__/activities.test.ts` and `components/crm/activities/activity-dialog.tsx`, extending T055's and T066's tests for `app/platform/[tenantKey]/activities/page.tsx`, `lib/crm/api.ts` and `lib/crm/sample/respond.ts`
- [x] T110 [US6] The section queries in `lib/crm/activities.ts` and `lib/crm/api.ts`, as contracts/platform-api.md "How the app asks" gives them: Overdue, Today, Upcoming and Done (by last change, `ordering=-updated_at`), the user's local day sent in UTC, each with its own count and paging, and no Unscheduled section (data-model.md Activity.schedule_from, Activity.is_done, Activity.done_at; FR-060, R6)
- [x] T111 [US6] `app/platform/[tenantKey]/activities/page.tsx` renders one paged section per query, hides empty ones, keeps Done collapsed until opened or chosen, and returns to the first page on every filter change; owners read "User #id" (FR-043, FR-060–FR-062)
- [x] T112 [P] [US6] The activity dialog in `components/crm/activities/activity-dialog.tsx`: a note is logged done, Ends can't come before Starts, deals are found by search and refused when they belong to another person, and each submission sends one request, over data-model.md Activity.type, Activity.title, Activity.comment, Activity.person, Activity.deal, Activity.organization, Activity.schedule_from, Activity.schedule_to, Activity.location, Activity.owner and Activity.reminder_at (FR-063)
- [x] T113 [P] [US6] Answer the per-section queries in `lib/crm/sample/respond.ts` (contracts/platform-api.md, "Sample answers")

**Checkpoint**: journey 7 green.

---

## Phase 13: User Story 7 - See the state of the business at a glance (Priority: P2, slice 3)

**Goal**: Home counts "today" and "overdue" exactly as the Activities page does.

**Independent Test**: spec US7. Check the six cards, change the period, open the three header
actions and follow the panel links; an empty platform shows the getting-started card (journey 11).

- [x] T114 [P] [US7] Unit tests first for `components/crm/dashboard/use-dashboard-data.ts`, `components/crm/stat-card.tsx`, `components/crm/dashboard/deals-by-stage-chart.tsx`, `onboarding-card.tsx`, `panel.tsx`, `recent-lists.tsx`, `up-next-list.tsx` and `won-lost-chart.tsx`, extending T056's tests for `app/platform/[tenantKey]/page.tsx`
- [x] T115 [US7] "Due today" and its overdue hint count T110's Today and Overdue queries with `page_size=1`, not the overview's `due_today` and `overdue`, in `components/crm/dashboard/use-dashboard-data.ts` (R6, FR-071)
- [x] T116 [US7] Keep the six figures and the panels on data-model.md Overview, a part the user may not read showing "—", each panel with its own loading, empty and failure states (FR-071, FR-072)

**Checkpoint**: journey 11 green.

---

## Phase 14: User Story 8 - Shape pipelines, stages and lead sources (Priority: P2, slice 3)

**Goal**: Settings refuses a bad value where it was typed, and its copy says who can act.

**Independent Test**: spec US8. Create a pipeline with two stages, make it the default and restore
the original, delete a stage and the pipeline, create and delete a lead source, read About
(journey 10).

- [x] T117 [US8] Write set-11 (Rotten after, or a stage probability, out of range is refused in place with a message and nothing changes) in `e2e/journeys/10-settings.spec.ts`; register it. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform)
- [x] T118 [P] [US8] Unit tests first for `components/crm/settings/about-tab.tsx` and `components/crm/settings/utils.ts`, extending T055's tests for `pipelines-tab.tsx` and `lead-sources-tab.tsx`
- [x] T119 [US8] Refuse bad values in place in `components/crm/settings/pipelines-tab.tsx` and `utils.ts`: a Rotten after or a probability outside data-model.md Pipeline.rotten_days or Stage.probability shows a message and saves nothing, and a blank no longer saves as 0; New pipeline names a missing Pipeline.name or Pipeline.code in words (FR-081–FR-083, set-11)
- [x] T120 [US8] Keep the pipeline, stage and lead-source rules the port carries in `components/crm/settings/pipelines-tab.tsx` and `lead-sources-tab.tsx`: data-model.md Pipeline.code, Pipeline.is_default, Pipeline.stages, Stage.name, Stage.code, Stage.sort_order, Stage.is_won, Stage.is_lost, Lead source.name, Lead source.code and Lead source.created_at (FR-081–FR-084)
- [x] T121 [P] [US8] About in `components/crm/settings/about-tab.tsx`: the four roles' names and mandates from `messages/en.json`, dropping the file's copy-baseline entry, and Manage roles only for an admin in Admin mode (FR-085)
- [x] T122 [US8] Correct the Settings copy in `messages/en.json`: "an admin can…" names CRM Managers too, and the revenue-by-source breakdown that doesn't exist goes (spec Changes)
- [x] T123 [US8] Page the Settings lists from the platform: `components/crm/settings/pipelines-tab.tsx` and `lead-sources-tab.tsx` page `pipelines/` and `lead-sources/` instead of reading the first 100 (constitution II)

**Checkpoint**: journey 10 green.

---

## Phase 15: User Story 14 - Read notifications (Priority: P3, slice 3)

**Goal**: the bell follows User mode, as the Notifications page does.

**Independent Test**: spec US14. Open Notifications from the footer and the bell; as an admin,
open and close the builder; in User mode only the Inbox remains (journey 12).

- [x] T124 [US14] Write notif-06 (in User mode the bell shows what a member sees) in `e2e/journeys/12-notifications.spec.ts`; register it. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform). It first found the SDK bell keeping its menu open after View all, over the page; `components/crm/top-bar.tsx` now mounts a fresh bell then, listed in spec.md
- [x] T125 [P] [US14] Unit tests first for `components/crm/top-bar.tsx`
- [x] T126 [US14] The bell follows Admin mode: `components/crm/top-bar.tsx` gives the SDK `NotificationDropdown` the Notifications page's rule for Alerts and sending, so User mode shows a member's bell (FR-096)

**Checkpoint**: journey 12 green; slice 3 ends here.

---

## Phase 16: User Story 9 - Work as a member, not an admin (Priority: P2, slice 4)

**Goal**: the member's view holds with the earlier changes in place.

**Independent Test**: spec US9. Sign in as the member: land home, find no admin controls, get sent
home from `/settings` with the reason, create and delete a person, and see owners listed without
errors (journey 13).

- [x] T127 [US9] Extend mem-03 in `e2e/journeys/13-member-view.spec.ts` to assert the reason shown on the bounce from `/settings`. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform)
- [x] T128 [US9] Run journey 13 as the member over T049 (the bounce), T070 (member search; mem-07's owners read "User #id") and T094 (⌘K), and fix each failure at its root, with unit tests first for every file touched (mem-03, mem-06, mem-07). Passed locally on 2026-12-02 (production build on :3000, the throwaway platform): all of journey 13. mem-06 still clicked a Settings item T094 took away; it now checks that Go to offers the member no Settings, as the spec says

**Checkpoint**: journey 13 green.

---

## Phase 17: User Story 10 - Recover from errors and lost connections (Priority: P2, slice 4)

**Goal**: one permission message, and a not-found state for every unknown record.

**Independent Test**: spec US10. Open unknown person, organization and deal ids and an unknown
page, make a list fail and a write be refused, save offline and reconnect (journey 15).

- [x] T129 [P] [US10] Unit tests first for `lib/crm/errors.ts` in `__tests__/errors.test.ts`, `components/crm/error-view.tsx`, `components/crm/load-error.tsx` and `components/crm/people/crm-error.ts`
- [x] T130 [US10] One permission message: every 403 reads "You don’t have permission to do that" through `lib/crm/errors.ts`, and the other two wordings leave `messages/en.json` and the components that built them, with unit tests first for each (FR-004, FR-113) The catalog already held one wording; the second was the DM's own 403 text, shown by `errorMessage`. Every toast and inline failure now goes through `failureText` in `lib/crm/errors.ts`, by `useToastApiError` or `useFailureText` (components/crm/people/crm-error.ts)
- [x] T131 [P] [US10] Keep the not-found states of `app/platform/[tenantKey]/people/[id]/page.tsx`, `organizations/[id]/page.tsx` and `deals/[id]/page.tsx`: an unknown data-model.md Person.id or Organization.id, and a non-numeric or unknown Deal.id, show their not-found state with a way back (contracts/routes.md; err-01 to err-03), covered in T054's tests

**Checkpoint**: journey 15 green.

---

## Phase 18: User Story 15 - Use the CRM on a phone (Priority: P3, slice 4)

**Goal**: every page fits a phone, the ones the first CRM never measured included.

**Independent Test**: spec US15. In a phone-sized browser, visit every route, use the sheet, open
a dialog on a short screen and tap an About button (journey 14).

- [x] T132 [US15] Write mob-09 (every record page, onboarding, the platform preview, the sign-in landings, `/join`, the error notices and not-found fit a phone) in `e2e/journeys/14-mobile-view.spec.ts`; register it. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform), on the phone project
- [x] T133 [US15] Fix each sideways overflow mob-09 finds at its root, in the file it names, with unit tests first for every file touched (FR-020). mob-09 found no sideways overflow, so nothing changed

**Checkpoint**: journey 14 green; slice 4 ends here.

---

## Phase 19: User Story 16 - Try the CRM on the community platform, and join or start a platform (Priority: P3, slice 5)

**Goal**: the SDK's plan picker, onboarding outside the shell, and a sample write that fails once.

**Independent Test**: spec US16. As a community visitor, see the notice and sample rows and try a
write; open the upgrade dialog and its checkout; open another platform's preview and follow its
three actions; walk first-run onboarding as an admin and as a member (journeys 18 and 19).

### Tests for User Story 16

- [x] T134 [P] [US16] Unit tests first for `components/house/onboarding-page.tsx`, `components/house/upgrade-modal.tsx`, `components/house/organization-preview.tsx`, `components/house/first-run-gate.tsx` and `lib/iblai/house-journeys.ts`, extending earlier tests for `app/platform/[tenantKey]/layout.tsx`, `lib/crm/errors.ts` and `lib/crm/sample/*.ts`
- [x] T135 [US16] In `e2e/journeys/18-sample-data.spec.ts` and `e2e/journeys/19-house.spec.ts`: point the checkpoints pending since T006 at the SDK's plan picker ("Choose Your Plan", "Choose Free") and un-pend them; assert in house-05 and house-07 that `/onboarding` shows no sidebar and no top bar; assert in smp-04 that a sample write shows the upgrade dialog and no failure toast; where two carried checkpoints now prove the same thing (smp-04 and house-13, smp-06 and house-14, smp-05 with house-01 and house-12), give each its own assertion: another write, entry point or element; register the changes. Passed locally on 2026-12-02 (production build on :3000, the throwaway platform): all five un-pended, house-13 on a new tag and house-14 from a write, house-12 through Settings to the sample's pipeline

### Implementation for User Story 16

- [x] T136 [US16] Onboarding outside the shell: `app/platform/[tenantKey]/layout.tsx` renders no sidebar and no top bar on `/onboarding`, and `components/house/onboarding-page.tsx` puts the SDK `OnboardingWizard` in the SDK `OnboardingShell`, full screen, for admins and members (R10, FR-103) Both SDK wizards already draw their own `OnboardingShell`, so the layout change is the whole fix; the upgrade dialog stays mounted there
- [x] T137 [P] [US16] A sample write opens the upgrade dialog alone: the "SAMPLE" result of `lib/crm/sample/respond.ts` raises no failure toast through `lib/crm/errors.ts` (FR-100)
- [x] T138 [P] [US16] Keep the sample on data-model.md Sample in `lib/crm/sample/data.ts`, including its 404 for an unknown id (FR-100)
- [x] T139 [P] [US16] The preview in `components/house/organization-preview.tsx` shows the key at once when the platform's name hasn't loaded (FR-102)
- [x] T140 [P] [US16] First run in `components/house/first-run-gate.tsx` keeps data-model.md Platform.onboarding and Device state's first-run marker, so the admin's home holds after onboarding (FR-103)

**Checkpoint**: journeys 18 and 19 green with nothing pending; slice 5 ends here.

---

## Phase 20: User Story 17 - Use the CRM as a desktop or mobile app (Priority: P3, slice 6)

**Goal**: the shell sends outside links to the system browser and signs in on any platform's own
sign-in host.

**Independent Test**: spec US17. Run the shell smoke test, then each system's touch checklist
against the throwaway platform.

- [x] T141 [US17] Cargo tests first in `src-tauri/src/lib.rs`: the navigation guard (allowed hosts, a self-hosted domain, look-alikes such as `notiblai.app`, host-less URLs), the sign-in returns (only the two landing paths, path and query kept) and the sign-in host taken from the build (contracts/native-links.md)
- [x] T142 [US17] A refused navigation opens in the system browser through the opener plugin instead of only logging, in `src-tauri/src/lib.rs` (FR-131) A host-less URL (`about:`, `data:`, `mailto:`) is still only refused
- [x] T143 [US17] The Windows and Linux sign-in window completes on the configured sign-in host, read at build time from `NEXT_PUBLIC_AUTH_URL` (default `https://login.iblai.app`), and `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN` joins the allowed hosts, in `src-tauri/src/lib.rs` and `src-tauri/build.rs` (FR-131, FR-133) The host follows the web app's rule: `NEXT_PUBLIC_AUTH_URL`, else `login.` and the platform domain, else `login.iblai.app`
- [x] T144 [US17] Remove `get_locked_tenant`, `allow_in_app_purchase` and their `IBL_TENANT` and `IBL_ALLOW_IN_APP_PURCHASE` build flags from `src-tauri/src/lib.rs` and `src-tauri/build.rs` (R11)
- [x] T145 [P] [US17] The Windows Store package: add `src-tauri/icons/Wide310x150Logo.png`, and make `src-tauri/build-msix.ps1` write the version from `src-tauri/tauri.conf.json` into `src-tauri/AppxManifest.xml` (FR-135) The logo is `Square150x150Logo.png` centred on a transparent 310×150 canvas; the script refuses a version that isn't major.minor.patch. Not run: it needs Windows
- [x] T146 [P] [US17] Build the Android target in `.github/workflows/tauri-check.yml` too (R11, FR-136) The `android` job builds the committed project's debug APK for arm64 with the runner image's JDK 17 and NDK; not run until CI does
- [ ] T147 [P] [US17] Generate `src-tauri/gen/apple` on a Mac with `scripts/mobile-init.sh` and commit it (FR-135) (maintainer)
- [x] T148 [US17] `pnpm shell:smoke` passes its seven checks with T142 in place: `scripts/shell-test.sh` and `scripts/shell-test-server.mjs` count the final foreign redirect as blocked in the window and handed to the opener, without launching a browser (contracts/native-links.md, "Smoke contract"). Passed locally on 2026-12-03 (Linux, xvfb): seven checks; the recording `xdg-open` got `https://example.org/` and the foreign iframe's `https://example.com/`, since the guard sees iframes too, and no browser opened
- [ ] T149 [US17] Run each touch checklist of quickstart §7 against the throwaway platform (`scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh`, `scripts/shell-test-android.sh`): desktop in a macOS VM, Windows and Linux, iOS on "iPhone 16 Pro", Android, and a self-hosted sign-in on desktop (US17 scenarios 2–8) (maintainer)

**Checkpoint**: smoke green in CI, and every touch checklist passed; slice 6 ends here.

---

## Phase 21: Polish & Cross-Cutting Concerns

**Purpose**: prove the whole feature.

- [x] T150 [P] Rewrite `README.md` for the rebuild: English only, the gates with `pnpm copy:check`, the local journey run, the staging host, shells that load staging, no native release pipeline, and none of the ten claims first-crm-reference.md lists as contradicting the code
- [x] T154 [P] Lower the lint budget in `package.json` (`oxlint --max-warnings 22`) to the warnings left (FR-120) 22 warnings are left, all `react(set-state-in-effect)`, so the budget stays 22
- [x] T155 [P] Build the container image from `Dockerfile` and run it: it serves the app on :3000 as the non-root `nextjs` user, with a self-hosted platform's addresses set at build time (FR-127). Built and run on 2026-12-03 with example.edu addresses: the manifest and `/` answered on the container's :3000, the server ran as `nextjs` (uid 100), the self-hosted sign-in and API hosts were in the built chunks and `login.iblai.app` in none, and the content policy and security headers came back; the container and image were removed afterwards
- [x] T156 Run quickstart.md §1–§5 end to end: the registry reports 19 journeys and 202 checkpoints with none pending, every route mapped, density ≥ 6 per 1,000 lines and reach ≥ 95 %, and an empty copy baseline; name the green local run (SC-001 to SC-005, SC-008, SC-010). The registry reports 19 journeys and 202 checkpoints with none pending, every route mapped, density 11.2 and reach 100 %, and the copy baseline is empty. Named runs: 2026-12-03 00:11 (+08:00), the whole suite, 204 passed in 26.0 min; and 00:49 on the final tree after the copy-only edits that emptied the baseline, journeys 1, 2, 8 and 15 to 17, 54 passed. Both on a production build of 94c60d7 plus the uncommitted tree, :3000, the throwaway platform
- [ ] T157 Touch-test the whole app (quickstart §6) on the staging host the maintainer names, since replacing the first CRM on `crm.iblai.me` is R12's release decision: every route live through `npx @playwright/cli@latest`, headless Chrome, one command at a time, as the admin and the member, at desktop and phone width; in two tabs, a platform switch in one is followed in the other (FR-014) and Log Out in one ends the other's session (FR-018); the console holds no stored session token (FR-018); with the stored `dm_token` replaced by an invalid one, a reload goes through sign-in and back to the same page (FR-018); time a first create-person, open-deal, log-call run (SC-006), and Home's and each list's first page, unthrottled, writing each list's count beside its time (SC-007) (maintainer)
- [ ] T158 After the production release, check FR-019 on the production host, since local and staging hosts never share sign-in: signing in or out in another ibl.ai app on the parent domain signs this app in or out too (maintainer)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none to start. T002 before any edit; T005's probe before T006; T007 after
  T006; Phase 1's pull request merges only after T034 has settled the polyfill (constitution I).
- **Foundational (Phase 2)**: T010–T021 after Setup, and before every story.
- **Gap list (T034, T035)**: T034 before Phase 1's pull request merges; T035 beside everything.
- **Stories (Phases 3–20)**: plan.md's slices in order; each slice ends green before the next.
- **Polish (Phase 21)**: T156–T157 last; T158 after the production release.

### Story dependencies (beyond Foundational)

| Story | Needs                                                                              |
| ----- | ---------------------------------------------------------------------------------- |
| US1   | none                                                                               |
| US2   | none                                                                               |
| US18  | none; it touches the record and list pages first, so later phases extend its tests |
| US3   | none                                                                               |
| US4   | T067–T070 (US3's types, API and member search)                                     |
| US11  | none                                                                               |
| US12  | T072 (US3's Tags chip in `view-bar.tsx`)                                           |
| US13  | none                                                                               |
| US5   | T067–T070; T095 before the slice                                                   |
| US6   | T067–T068                                                                          |
| US7   | T110 (US6's section queries)                                                       |
| US8   | none                                                                               |
| US14  | none                                                                               |
| US9   | T049 (US2), T070 (US3), T094 (US13)                                                |
| US10  | none                                                                               |
| US15  | the pages of every earlier phase, since mob-09 measures them                       |
| US16  | T047 (US2's vocabulary), T130 (US10's `errors.ts`)                                 |
| US17  | none in the web app; it loads the hosted staging app                               |

### Within each story

Checkpoints and unit tests first (new checkpoints fail before the code), then types and API, then
components and pages, then sample answers; register checkpoints in the same commit as their tests.

### Parallel opportunities

- **Setup**: T009 beside T002–T008.
- **Foundational**: T012, T013 and T015 together after T011; T020 and T021 together; T034 and
  T035 beside everything.
- **Stories**: the `[P]` tasks of a phase run together once its tests are written. Stories with no
  dependency in the table can run as parallel slices if staffed, but each slice merges green on its
  own.

---

## Parallel Example: per story

| Story | Run together                                               |
| ----- | ---------------------------------------------------------- |
| US1   | T037; then T038, T039, T040, T042                          |
| US2   | T044; then T046, T048, T050, T051 beside T045              |
| US18  | T054, T055, T056; then T057, T059, T060, T061, T062, T063  |
| US3   | T066 with T067; then T069 with T070; then T072, T073, T076 |
| US4   | T079; then T081 beside T080                                |
| US11  | T085                                                       |
| US12  | T088; then T092 beside T090–T091                           |
| US13  | T093                                                       |
| US5   | T097 with T098; then T102, T103 beside T099 and T101       |
| US6   | T109; then T112, T113 beside T110–T111                     |
| US7   | T114                                                       |
| US8   | T118; then T121 beside T119–T120                           |
| US14  | T125                                                       |
| US10  | T129; then T131 beside T130                                |
| US16  | T134; then T137, T138, T139, T140 beside T136              |
| US17  | T145, T146, T147 beside T141–T144                          |

```bash
# US18, after T053: write the three unit-test groups at once
Task: "Unit tests first for the record pages (T054)"
Task: "Unit tests first for the lists and Settings tabs (T055)"
Task: "Unit tests first for Home, the record tabs and the sign-in landings (T056)"
# then swap the skeletons in four disjoint sets of files
Task: "Spinner alone in the record pages (T059)"
Task: "Spinner alone in the lists (T060)"
Task: "Spinner alone in the regions that load on their own (T061)"
Task: "Spinner alone on the sign-in landings (T062)"
```

---

## Implementation Strategy

### MVP first (Phases 1–6)

1. Phase 1: the copy, proved unchanged, on SDK 3.6.0.
2. Phase 2: the gates and the gap list.
3. Slice 1 (US1, US2, US18): sign-in, the shell in English, every route clean and accessible.
4. US3: the spec's smallest usable CRM, people on sign-in and the shell.
5. **Stop and validate**: journeys 1, 2, 4, 16 and 17 green in a local run.

### Incremental delivery (plan.md's slices, each ending green)

| Slice | Phases | Stories                    |
| ----- | ------ | -------------------------- |
| 1     | 3–5    | US1, US2, US18             |
| 2     | 6–10   | US3, US4, US11, US12, US13 |
| 3     | 11–15  | US5, US6, US7, US8, US14   |
| 4     | 16–18  | US9, US10, US15            |
| 5     | 19     | US16                       |
| 6     | 20     | US17                       |

Then Phase 21: prove the whole in a local run and on staging.

### Parallel team strategy

After Phase 2, slices can be shared out; US17 (the shell) is independent of slices 2–5 and can run
beside them.

---

## Notes

- `[P]` tasks touch different files and wait on no unfinished task.
- Every phase ends with the gates and a green, named local journey run; nothing is called done before.
- A retired checkpoint is marked deprecated, never deleted; the count never drops (`--no-regress`).
- Never `--no-verify`; a failing gate is fixed at its root (Principle VI).

## Phase 22: Convergence

- [x] T159 CRITICAL: Script the CRM Viewer account: a third `ROLES` entry in `e2e/create-accounts.mjs` (`PLAYWRIGHT_VIEWER_*`, granted only "CRM Viewer" through a policy of its own), its sign-in in `e2e/auth.setup.ts`, a `viewerPage` fixture in `e2e/fixtures/crm-test.ts`, its two lines in `e2e/.env.development.example`, and `Viewer` among the actors of `contracts/journey-registry.md` per Constitution VI, FR-123 (missing)
- [x] T160 CRITICAL: Hide from a CRM Viewer every control that creates, edits, deletes, merges, links, invites, tags or moves a stage on People, a person, Deals, a deal, Activities and Tags, keeping the star and saved views: a `canWrite(resource)` beside `canManageCrm` in `lib/crm/permissions.ts`, read from the platform's write and invite flags once a probe on the throwaway platform has proven their names (Principle III), with admins passing and the community platform showing every action; unit tests first, then mem-09 as the Viewer in `e2e/journeys/13-member-view.spec.ts`, registered, per Constitution IV, FR-004, qa SHARED-1, CRM-31 (missing)
- [x] T161 CRITICAL: Prove the platform refuses a Viewer's write sent outside the screens: mem-10 creates a person and moves a deal's stage with the Viewer's session through `request` and expects 403, in `e2e/journeys/13-member-view.spec.ts`, registered, per Constitution VI, FR-123, qa SHARED-1 (missing)
- [x] T162 CRITICAL: Prove a Viewer keeps the star and saved views: mem-11 stars a person and saves a view as the Viewer, reloads, and finds both, in `e2e/journeys/13-member-view.spec.ts`, registered, per Constitution VI, FR-123, qa SHARED-1 (missing)
- [x] T163 CRITICAL: Store only the session's own keys on the native sign-in landing: `app/mobile-sso-login/page.tsx` writes just the eight keys `app/sso-login-complete/page.tsx` passes as `localStorageKeys`, from one constant both landings share; unit test first, then auth-15 in `e2e/journeys/01-authentication.spec.ts`, registered, per Constitution IV, FR-012, qa CRM-30 (contradicts)
- [x] T164 CRITICAL: Drop Account from the profile menu in User mode: `components/crm/user-menu.tsx` passes admin AND Admin mode (the sidebar's `isLiveAdmin`) as `showAccountTab` and `userIsAdmin`; unit test first, then nav-17 in `e2e/journeys/02-shell-navigation.spec.ts`, registered, per Constitution IV, FR-021, FR-023, qa SHARED-9 (contradicts)
- [x] T165 CRITICAL: Refuse a cleared or negative Value, or one of more than twelve whole digits, on the deal page where it is typed, sending nothing: the Value `InlineText` in `app/platform/[tenantKey]/deals/[id]/page.tsx` takes `required` and a `validate` sharing New deal's rule and `deals.dialog.valueInvalid` (`components/crm/deals/deal-dialog.tsx`), and its `"0"` fallback goes; unit tests first, then deal-23 in `e2e/journeys/06-deals.spec.ts`, registered, per Constitution III, FR-055, FR-056, qa CRM-24 (contradicts)
- [x] T166 CRITICAL: Refuse a malformed email or a phone without digits in the CRM's words where it is typed, sending nothing: New person's Email checked in `submit` with its message in place, not the browser's popup (`components/crm/people/person-dialog.tsx`, with ppl-14 rewritten to that message), and a `validate` on the record's Email, each Other email and Phones (`app/platform/[tenantKey]/people/[id]/page.tsx`), with new `messages/en.json` copy; unit tests first, then ppl-27 in `e2e/journeys/04-people.spec.ts`, registered, per Constitution III, FR-034, FR-035, qa CRM-26 (missing)
- [x] T167 CRITICAL: Save a tag's custom hex once, on Enter or when the field is left, never per keystroke: `components/crm/tags/tag-color-picker.tsx` keeps the typed hex local and calls `onChange` only when it is valid and changed, and swatches still save at once; unit tests first, then tag-07 in `e2e/journeys/08-tags.spec.ts`, registered, per Constitution III, FR-090, qa CRM-23 (contradicts)
- [x] T168 CRITICAL: Make `pnpm copy:check` fail on a catalog key no code uses: `scripts/check-copy.mjs` counts keys built at runtime as used (`fields.<object>.<column>`, `history.action.*`, the `sections.` and `timeline.` kinds, the view bar's field ids), with cases in `__tests__/check-copy.test.ts`, and every unused key it finds, `deals.fields.pipelineStage` among them, leaves `messages/en.json`, per Constitution V, FR-110, qa CRM-39 (missing)
- [x] T169 CRITICAL: Show nested error data as its messages, never "[object Object]": `detailFromBody` and its field helpers in `lib/crm/errors.ts` flatten index-keyed and list-of-object values down to their strings, with cases in `__tests__/errors.test.ts`, per Constitution V, FR-113, qa SHARED-2 (partial)
- [x] T170 CRITICAL: Name the place roles are granted by its label: About's `rolesFootnote` in `messages/en.json` names Management's Users tab, not a "Users & roles" screen, per Constitution V, Changes from the first CRM (copy corrections), qa CRM-34 (contradicts)
- [x] T171 Refuse in place a change of outcome on a stage that holds deals, saying how many to move first: `components/crm/settings/pipelines-tab.tsx` counts the stage's deals (`useListDealsQuery({ stage, page_size: 1 })`) before `terminalBody` is sent, with new `messages/en.json` copy; unit tests first, then set-12 in `e2e/journeys/10-settings.spec.ts`, registered, per FR-082, qa CRM-6 (missing)
- [x] T172 Reopen a closed deal to the stage it left, named in the question: in the deal's history (`useDealHistoryQuery`), the newest change into the current stage gives the stage it left, used while it is still open in the pipeline, else the first open stage, for the hint, the question and the move in `app/platform/[tenantKey]/deals/[id]/page.tsx`; unit tests first, then deal-24 in `e2e/journeys/06-deals.spec.ts`, registered, per FR-056, qa CRM-7 (contradicts)
- [x] T173 Send nothing when Link to user picks the member already linked, and say so in the dialog: `components/crm/people/person-link-user-dialog.tsx` returns before `linkUser` when the pick is `person.platform_user`, with a new `messages/en.json` line (`linkUser.alreadyLinked` means another user); unit tests first, then ppl-26 in `e2e/journeys/04-people.spec.ts`, registered, per FR-038, qa CRM-21 (contradicts)
- [x] T174 Take initials as whole characters from the first and last words that start with a letter: `initials` in `lib/crm/format.ts` with `Intl.Segmenter` and `\p{L}`, with cases in `__tests__/format.test.ts`, then ppl-30 (the list, the record and merge candidates) in `e2e/journeys/04-people.spec.ts`, registered, per FR-046, qa SHARED-12, CRM-48 (contradicts)
- [x] T175 Say the platform couldn't do it and nothing changed when a save fails with a 5xx, leaving the control ready to try again: `baseQuery` in `lib/crm/api.ts` keeps `originalStatus`, and `failureText` in `lib/crm/errors.ts` gains a 5xx case with a new `common.errorPlatform`; unit tests first, then err-08 (Mark as not done answered by a stubbed 502) in `e2e/journeys/15-error-states.spec.ts`, registered, per FR-113, qa CRM-59 (partial)
- [x] T176 Make the sidebar's rows and Favorites links to their pages: `components/crm/nav-row.tsx` (rail and full width) and `components/crm/favorites-section.tsx` render `next/link` with `href`, keeping `aria-current` and the after-navigation hook; unit tests first, then nav-20 in `e2e/journeys/02-shell-navigation.spec.ts`, registered, per FR-020, FR-116, qa CRM-55 (contradicts)
- [x] T177 Note in New person, without blocking Create, an active person who already has the typed email, linking to them: a debounced `search` in `components/crm/people/person-dialog.tsx` matched exactly on `primary_email`, with new `messages/en.json` copy; unit tests first, then ppl-28 in `e2e/journeys/04-people.spec.ts`, registered, per FR-034, FR-039, qa CRM-27 (missing)
- [x] T178 Leave the sidebar's own toggle as the only one on desktop: `components/crm/top-bar.tsx` renders its toggle only on a phone, where it opens the sheet; unit test first, then nav-18 in `e2e/journeys/02-shell-navigation.spec.ts`, registered, per FR-021, qa SHARED-11 (contradicts)
- [x] T179 Make one click on the Admin mode switch change the mode as soon as a page shows: reproduce qa CRM-50 live by clicking on first paint, fix what drops the click (`components/crm/admin-mode-switch.tsx` and what mounts it), then nav-19, clicking without waiting, in `e2e/journeys/02-shell-navigation.spec.ts`, registered, per FR-023 (missing)
- [x] T180 End Favorites in "Show N more" past eight, listing the rest: `components/crm/favorites-section.tsx` reads the list's `count`, with a new `messages/en.json` key; unit tests first, then nav-21 in `e2e/journeys/02-shell-navigation.spec.ts`, registered, per FR-094, qa CRM-14 (missing)
- [x] T181 Scan every open overlay on a page with rows, colour contrast on: the dialogs, the row and record menus, the owner, lookup, tag and search pickers, the phone sheet and the palette, fixing what the scan finds, as a11y-07 in `e2e/journeys/17-accessibility-wcag.spec.ts`, registered, per FR-116, qa CRM-51, CRM-52 (missing)
- [x] T182 Start each control's accessible name with its visible text, and show edit cues and row actions on keyboard focus: a `focus-visible` reveal for the read-mode pencil (`components/crm/inline-field.tsx`) and the card's drag grip (`components/crm/deals/deal-card.tsx`), About's two links named from their text (`components/crm/settings/about-tab.tsx`), and a sweep of the other `aria-label`s on controls that show text; unit tests first, then a11y-08 in `e2e/journeys/17-accessibility-wcag.spec.ts`, registered, per FR-116, qa CRM-56, CRM-57 (partial)
- [x] T183 Make History say when older changes aren't shown, and show a list value as its items: `components/crm/history-tab.tsx` adds a notice once a page reaches the route's 200 entries, and `lib/crm/format.ts` joins list values with ", ", with new `messages/en.json` copy and unit tests, per FR-044, qa CRM-14, CRM-19 (missing)
- [x] T184 Fit long names, emails and phones: emails break only after `@` and dots, each phone stays whole (`components/crm/inline-field.tsx`), every truncated name or label carries its full text (field labels, History, the people table, merge candidates), and `truncate` in `lib/crm/format.ts` cuts on whole characters; unit tests first, per the Edge Cases on names that fit, qa CRM-28, CRM-44, CRM-45 (contradicts)
- [x] T185 Re-check `plan.md`'s Constitution Check against constitution 2.6.0 (its heading, its closing line, and the QA pass in the Development workflow row), and bring the plan's summary, its Scale/Scope and `contracts/journey-registry.md`'s starting count to 229 checkpoints, per plan: Constitution Check (partial)
- [x] T186 Show each merge candidate's organization and created date beside its email in `components/crm/people/person-merge-dialog.tsx`; unit test first, then ppl-29 in `e2e/journeys/04-people.spec.ts`, registered, per FR-039, qa CRM-27 (partial)
- [x] T187 Offer New deal's currency list on the deal page, the configured default first and the deal's own currency included: one exported list and default-first helper shared by `components/crm/deals/deal-dialog.tsx` and `app/platform/[tenantKey]/deals/[id]/page.tsx`; unit tests first, then deal-25 in `e2e/journeys/06-deals.spec.ts`, registered, per FR-056, qa CRM-29 (partial)
- [x] T188 Open Activities for Everyone from Up next's View all: Home's link carries the scope (`app/platform/[tenantKey]/page.tsx`) and Activities starts from it (`app/platform/[tenantKey]/activities/page.tsx`); unit tests first, then dash-08 in `e2e/journeys/11-dashboard.spec.ts`, registered, per FR-072, qa CRM-16 (missing)
- [x] T189 Clear the palette's search whenever it closes (`components/crm/command-palette.tsx`); unit test first, then pal-09 in `e2e/journeys/03-command-palette.spec.ts`, registered, per FR-095, qa SHARED-3 (contradicts)
- [x] T190 Prove the Overdue range lists the Overdue section's activities: act-14, an activity scheduled earlier today absent under Overdue, in `e2e/journeys/07-activities.spec.ts`, registered (`lib/crm/activities.ts` already bounds both at the start of today), per FR-061, qa CRM-15 (missing)
- [x] T191 Prove typed dashes and underscores stay in every Code field: set-13 types `a-b_c-` in New pipeline, Add stage and New lead source, in `e2e/journeys/10-settings.spec.ts`, registered (`codeOf` in `components/crm/settings/utils.ts` already keeps them), per FR-083, qa CRM-37, CRM-38 (missing)
- [x] T192 Prove an activity row's Edit shows on a phone without a tap: mob-10 asserts its computed opacity is 1, since `toBeVisible` passes at opacity 0, in `e2e/journeys/14-mobile-view.spec.ts`, registered (`components/crm/activity-timeline.tsx` already reveals it on coarse pointers), per FR-116, qa CRM-58 (missing)
- [x] T193 Fail the registry check when a spec checkpoint id is unregistered: `e2e/scripts/check-journey-coverage.mjs` compares the ids in the spec's acceptance scenarios with `e2e/coverage.json`, with cases in `__tests__/journey-coverage.test.ts`, once every other task of this phase has registered its checkpoint, per FR-122 (partial)
