# Implementation Plan: Bootstrap the CRM from the first CRM

**Branch**: `001-bootstrap-crm` (nominal: the work lives on iblai/crm's `revamp` branch, R12) |
**Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-bootstrap-crm/spec.md`

## Summary

Rebuild the CRM by porting the first CRM (iblai/crm at 76078ab, release 1.9.2) into this
repository, module by module, and applying the spec's "Changes from the first CRM" as each module
lands. It keeps:

- the same routes and the same platform routes
- the same native shell
- the same journeys: the 177 checkpoints keep their ids, and 25 are added

Constitution v2.3.0 governs the port:

- the copy is proven by the first CRM's own checks and journeys, and every change after it by
  Principle VI's gates
- the app is English only, from one catalog, with the SDK pinned to English

- loading is the spinner alone
- the vocabulary says "platform"
- lists and names come from the platform
- failures are loud
- onboarding runs outside the shell
- every route is journey-tested on every pull request
- every touched file has ≥ 95 % line coverage
- every wait on the DM or the SDK is listed in the spec, and a feature waiting on the DM stays out
  until then

[research.md](research.md) settles:

- the SDK pin
- the platform gaps, closed as changes to existing DM routes only
- the pull-request journey run
- the coverage gate
- how the native fixes land

Work proceeds in slices that each end green (FR-120, FR-121):

1. The scaffold, the gates and the shell with sign-in (US1, US2, US18)
2. The records (US3, US4, US11–US13)
3. Deals, activities, Home, Settings and notifications (US5–US8, US14)
4. Members, errors and phones (US9, US10, US15)
5. The community platform and house flows (US16)
6. The native apps (US17)

DM route changes run beside them in a paired DM checkout, and they block only the feature that
needs them.

## Technical Context

**Language/Version**: TypeScript 7 on Node ≥ 22 with pnpm 12; Rust (stable) for the native shell.

**Primary Dependencies**:

- Carried from the first CRM:
  - Next.js 16 (App Router) and React 19
  - `@iblai/iblai-js` pinned exactly: 3.1.0 for the copy, then 3.2.0 (the latest release) as
    the first change ([research.md](research.md) R2)
  - next-intl 4
  - Redux Toolkit / RTK Query (the SDK's store)
  - Base UI with shadcn/ui, and Tailwind 4
  - dnd-kit (the board and stage reordering)
  - recharts (Home)
  - cmdk (⌘K)
  - date-fns, sonner and lucide-react
  - Tauri 2 with the deep-link, opener and os plugins
- Dropped: the three `@tauri-apps/*` JavaScript packages, which the first CRM imported nowhere.
- Added, dev-only, at the OS's versions (R5): jsdom and Testing Library (`@testing-library/react`,
  `dom` and `user-event`) for the per-file coverage gate on `.tsx`, and husky for the pre-push hook.

**Storage**: none of its own (Principle II). Records live in the platform's CRM. The device
keeps only the SDK's session, Admin or User mode per platform, the deals layout, the sidebar
state, and the session's switch-back and first-run markers ([data-model.md](data-model.md)).

**Testing**:

- Vitest 4 with v8 coverage, gated at ≥ 95 % lines on every touched file (R5).
- Playwright with axe-core: 19 journeys and 202 checkpoints on desktop Chrome, and journey 14 on
  a phone, running on every pull request against a throwaway platform (R4).
- For the shell: `cargo test`, the headless smoke test, and a touch test per OS.

**Target Platform**:

- Web: evergreen desktop and mobile browsers. Hosted on staging `crm.iblai.me` (production
  `crm.ibl.ai` later), or self-hosted as a container image.
- Native shells: macOS ≥ 10.15, Windows 10+, Linux (AppImage), iOS ≥ 15, Android ≥ 7 (API 24).

**Project Type**: a web application that is a front end only (no backend), plus the native
shell project.

**Performance Goals**: Home's figures and every list's first page in ≤ 3 s, measured unthrottled in the staging touch test
(SC-007). Lists page fifty at a time (tags a hundred), and the board shows at most a hundred cards
per stage.

**Constraints**:

- Production platform routes only (Principle II); a gap is a change to an existing route
  (R3).
- English only: one catalog, the SDK pinned to English, and the copy check (R15).
- WCAG 2.1 AA on every route, contrast included.
- Spinner-only loading.
- No records in device storage, and no tokens in logs.
- A per-request content policy, enforced outside development.
- Every wait on the DM or the SDK is listed in the spec, and a feature waiting on the DM stays out
  until the wait ends (constitution 2.3.0); SDK waits follow Principles I and V.

**Scale/Scope**:

- 18 user stories, 21 routes, 19 journeys and 202 checkpoints.
- To port from the first CRM: about 20k lines of app code, 5.6k lines of journeys, 1.9k lines of
  unit tests, 1k lines of shell, and 836 English message keys.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._ (Constitution v2.3.0)

| Principle                         | What this plan does                                                                                                                                                                                                                                                                                                                                                                                                                             | Before research         | After design                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| I. Looks and behaves like the OS  | the SDK shell; spinner-only loading (skeletons dropped); onboarding moved outside the shell; WCAG AA with contrast gating on every route; alignment measured on every page (nav-16, FR-027); each local SDK workaround listed with its paired SDK fix (R2)                                                                                                                                                                                      | PASS                    | PASS                                                                             |
| II. Existing endpoints only       | every call is to a production DM route (contracts/platform-api.md); each gap is a change to an existing route in a paired DM checkout, and nothing new is written; the sample answers every read (FR-100); the deal page reads its pipeline by id and every list pages; a feature waiting on a pending change stays out (FR-043's fallback; Unscheduled and the per-field chips hidden) until its release, and every wait is listed in the spec | PASS, pending the audit | PASS (R3: audited at DM 13d993af1; six changes to existing routes, no new route) |
| III. Fail loudly, never fake      | the spec's fixes for silent bounces, silent non-saves, double submits and misleading copy; refused moves roll back; the sample opens the upgrade dialog only; a platform without a default pipeline is told so (FR-057), and seeded roles and a default pipeline are probed before slice 3                                                                                                                                                      | PASS                    | PASS                                                                             |
| IV. Customer records stay private | the SDK and Auth SPA own credentials; no record in device storage, logs or third parties; synthetic fixtures; `E2E` records swept; admin surfaces need admin AND Admin mode except on `main`; the SDK's token log lines muted in every environment                                                                                                                                                                                              | PASS                    | PASS                                                                             |
| V. One vocabulary, in English     | one English catalog; the SDK pinned to English; no language choice, detection or sync; `pnpm copy:check` (keys used, empties, banned words, apostrophes); "platform" replaces "organization" for the platform; a wrong SDK word is fixed in the SDK and listed in the spec until released                                                                                                                                                       | PASS                    | PASS                                                                             |
| VI. Done means proven end to end  | the copy and Phase 1 proven by the first CRM's own checks and journeys (the port rule), then the gates on every change; journeys on every pull request (R4); ≥ 95 % per touched file (R5); shell smoke in CI; desktop proven in a macOS VM; `pnpm test:coverage` is the per-file gate                                                                                                                                                           | PASS, pending R4 and R5 | PASS                                                                             |
| VII. One pattern for every record | Organizations gains Columns; People, Organizations and Deals keep views, favorites, timeline and history                                                                                                                                                                                                                                                                                                                                        | PASS                    | PASS                                                                             |
| Stack constraints                 | Next.js App Router, TypeScript, exact SDK pin, next-intl, Vitest, Playwright, pnpm; only dev-only test and hook tools added (jsdom, Testing Library, husky), which no SDK, platform or browser feature covers; no `?app=`; the shell loads the deployed host with no dev hook                                                                                                                                                                   | PASS                    | PASS                                                                             |
| Development workflow              | Spec Kit end to end; this plan names its platform routes and sample answers (contracts/platform-api.md); paired checkouts for DM and SDK changes; gaps listed under the spec's "Waiting on the Platform and the SDK"; the copy's carried behaviour stays only until its slice (the port rule)                                                                                                                                                   | PASS                    | PASS                                                                             |

No violation, re-checked against 2.3.0 on 2026-12-01. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-bootstrap-crm/
├── spec.md                  # what the CRM does (18 stories, 202 checkpoints)
├── first-crm-reference.md   # the first CRM's implementation facts and docs, folded in
├── plan.md                  # this file
├── research.md              # Phase 0 decisions
├── data-model.md            # records, rules, device state, the sample
├── quickstart.md            # how to prove it end to end
├── contracts/
│   ├── routes.md            # every route, parameter and hand-off
│   ├── platform-api.md      # the DM routes used, and the changes needed
│   ├── native-links.md      # schemes, sign-in returns, navigation guard
│   └── journey-registry.md  # the registry format and its checks
├── checklists/requirements.md
└── tasks.md                 # /speckit-tasks, not this command
```

### Source Code (repository root)

```text
app/                              # routes (contracts/routes.md)
├── layout.tsx · manifest.ts · page.tsx · not-found.tsx
├── join/ · error/[code]/ · sso-login-complete/ · mobile-sso-login/ · api/auth-redirect/
└── platform/[tenantKey]/
    ├── layout.tsx                # gates, Admin mode, shell (onboarding renders outside it)
    ├── page.tsx                  # Home
    ├── people/ · organizations/ · deals/      # each a list plus [id]/
    ├── activities/ · tags/ · settings/
    ├── notifications/[[...id]]/
    └── onboarding/[[...agentId]]/
components/
├── crm/                          # shell pieces and record widgets; one folder per module
├── house/                        # first run, preview, sample notice, upgrade, credits
└── ui/                           # shadcn/ui on Base UI (generated)
lib/
├── crm/                          # API slice, types, views, deal and activity rules, format, errors, permissions, sample/
└── iblai/                        # config, platform resolution, sign-in helpers, house journeys
hooks/ · providers/ · store/ · i18n/
messages/en.json                  # the one catalog (R15)
proxy.ts                          # per-request content policy (FR-126)
__tests__/                        # unit tests; utils/ holds the render helper
e2e/                              # journeys/, page-objects/, fixtures/, utils/, coverage.json, COVERAGE.md, scripts/
scripts/                          # copy check, coverage gate, shell smoke and touch tests, screenshots
src-tauri/                        # native shell; gen/android and gen/apple committed
.github/workflows/                # CI gates, PR journeys, security, shell check, release
.husky/                           # pre-push gates (R5)
```

**Structure Decision**: a single Next.js front end with no backend of its own (Principle II),
plus the Tauri shell project. It keeps the first CRM's layout, directory for directory, so the
carried checkpoints, the registry's source mapping and [first-crm-reference.md](first-crm-reference.md)
map one-to-one onto the port.

## Complexity Tracking

No constitution violations to justify.
