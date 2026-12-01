<!--
Sync Impact Report
Version change: 2.3.0 → 2.4.0 (MINOR: Principles I and V let an SDK gap, a local workaround or a
wrong SDK word stay when the maintainer decides the SDK won't change)
Modified principles: I. Looks and Behaves Like the OS (SDK gaps and workarounds) and V. One
Vocabulary, in English (SDK words); titles unchanged
Added sections: none
Removed sections: none
Deferred placeholders: none
Follow-up: specs/001-bootstrap-crm drops its DM and SDK changes (rei, 2026-12-01), and its plan
re-checks its Constitution Check against 2.4.0.
-->

# CRM Constitution

CRM is a full-featured customer relationship management app built on the ibl.ai SDK. It runs on
the ibl.ai platform, keeps every record in the DM's CRM app, and writes no backend of its own.

## Core Principles

### I. Looks and Behaves Like the OS

- The shell MUST be the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`. SDK
  components MUST be used as shipped, never copied, forked or rebuilt; an SDK gap is fixed in
  the SDK, in a paired SDK checkout, unless the maintainer decides the SDK won't change: then the
  gap is lived with and listed under "Waiting on the Platform and the SDK" in the feature's spec.
- A local workaround for an SDK defect is allowed only while its paired SDK fix is open, or
  while the maintainer has decided the SDK won't change. Either way it is listed under "Waiting on
  the Platform and the SDK" in the feature's spec, and it MUST be removed when a fix ships.
- SDK components MUST sit in a full-width `flex-1 min-h-0` wrapper with no card or border;
  analytics run full-bleed on `#f5f7fb`; the main content area owns the scrollbar at its right
  edge.
- Loading MUST be the SDK `Spinner` alone: no caption (the text stays its accessible name), and
  never a half-built screen that rearranges as data arrives.
- The UI MUST recede: neutral before accent, and nothing new that competes for attention
  without the maintainer's approval. Everything that starts a row in a column MUST start on one
  vertical line, checked with `getBoundingClientRect`, not by eye.
- Admin-only setup MUST be an SDK `OnboardingShell` screen outside the app shell, not a tab.
- Pages MUST meet WCAG 2.1 AA: every control has an accessible name and is reachable by
  keyboard, and the e2e journeys run axe on every page they visit.

Rationale: the workspace's standing requirement for apps on the SDK
(`smooth notes workspace apps-built-on-the-sdk`, corrected by `smooth show b75be6bf`).

### II. Existing Endpoints Only

- Every record MUST live on the ibl.ai platform, in the DM's CRM app, and MUST be read and
  written through endpoints that are in production. The CRM MUST NOT add a database, an
  endpoint of its own, or a new DM route.
- Changing an existing route's behaviour, permissions, filters, columns or settings is allowed,
  in a paired checkout of the repo that owns it; a compat column or a new configuration key
  counts as a change. A new route is never written: it is proposed under "Waiting on the
  Platform and the SDK" in the feature's spec.
- A feature that waits on a platform change MUST stay out of the app. It is listed under
  "Waiting on the Platform and the SDK" in the feature's spec, with what the app does today,
  what it needs, and the pull request when one carries it.
- Lists MUST use the DM's search, ordering, filters and pagination; the browser never emulates
  them, and a capped list is never a lookup table.
- Every page and request MUST be scoped to the platform in the URL (`/platform/[tenantKey]`); a
  user with a platform of their own never defaults to `main`.
- The one exception is the community platform (`main`): everyone there, its admins included,
  browses a sample CRM answered in the browser from synthetic data with the DM's list
  parameters, and main's real CRM data is never shown in this app. Everyone there also gets
  Admin mode and the Settings row over the sample. Every read the CRM adds MUST have a sample
  answer, and a sample write never reaches the DM: it opens the upgrade path.

Rationale: the SIS's rule, chosen for the CRM on 2026-12-01 over new DM routes after approval
(the first CRM's path): a new endpoint is the platform's decision, so the CRM proposes it and
never writes it. The community sample is kept as the first CRM has run it since 1.7.0, for
everyone on `main` with Admin mode and Settings, so anyone can try the whole CRM there and nobody
works on main's real data here.

### III. Fail Loudly, Never Fake

- A failed or blocked operation MUST show its error where the user acted. The UI MUST NOT
  report a success the platform has not confirmed; an optimistic move (a card dragged on the
  board, a stage stepped) rolls back and says why when the DM refuses it.
- A stand-in MUST NOT imitate a missing backend: the first CRM named each deal's person from
  the newest 100 people and showed "Unknown person" past them, until the DM returned the name
  (crm 1.3.0). The community sample (Principle II) is the one stand-in allowed: its data is
  synthetic and it never takes a write.
- A capability that depends on platform setup (the seeded CRM roles, a default pipeline) MUST
  be proven on the target platform by a probe before a feature relies on it; when it is
  missing, the UI says so plainly.
- When a loud failure has a known trigger, the trigger is removed; the failure is never
  softened.

Rationale: a CRM that fakes a save loses a deal or a customer's history without anyone knowing.

### IV. Customer Records Stay Private

- Access MUST follow the signed-in user's CRM role (Viewer, User, Manager, Inviter) and admin
  status on the platform in the URL. Admin means `is_admin` there, and on every platform but
  the community one (Principle II's exception), admin surfaces need admin AND Admin mode. The
  UI gate mirrors the DM's permission check and never replaces it.
- Sign-in, sessions and tokens MUST come from the SDK and the Auth SPA. The CRM MUST NOT mint,
  refresh or store a credential of its own; a credential the platform does not hand over is a
  gap, listed under "Waiting on the Platform and the SDK" in the feature's spec.
- The CRM MUST NOT copy customer records into browser storage, logs, analytics, error reports
  or any third-party service.
- Code, fixtures, tests, screenshots and memory entries MUST NOT hold a real person's data, a
  real platform key, username or email, or any secret. Fixtures are synthetic and
  deterministic; every record a journey creates is `E2E`-prefixed and swept after the run.

Rationale: a CRM holds personal data about people who never signed up to it; the platform's
permissions are the boundary, and the app keeps no second copy to leak.

### V. One Vocabulary, in English

- The CRM is English only. Every user-visible string MUST be a key in one English message
  catalog, never copy hard-coded in a component. There are no other catalogs and no language
  detection, sync or language cookies, and the SDK's own components are pinned to English.
- Copy is short and plain, with typographic `’` and `…`.
- The house vocabulary is the CRM API's: people (the API's persons), organizations, deals,
  pipelines and stages, activities, tags and lead sources. In every string the CRM renders,
  what a user signs in to and switches between is a "platform", and nothing says "tenant" or
  "company"; SDK identifiers such as `tenantKey` keep their names. A new word is the
  maintainer's call, never a plan's.
- A word the SDK renders follows the SDK. When one is wrong, a paired SDK change fixes it, unless
  the maintainer decides the SDK won't change. Until a fix is released, or for as long as that
  decision stands, it is listed under "Waiting on the Platform and the SDK" in the feature's
  spec, and the CRM takes the release when one comes.
- `pnpm copy:check` MUST fail on a key used but missing, an empty value, a banned word or an
  ASCII apostrophe.
- Dates, numbers and amounts MUST be formatted with the English locale and the record's
  currency, never by hand.

Rationale: the maintainer's decision of 2026-12-01 to ship the CRM in English only. This departs
on purpose from the workspace rule that i18n is not optional, which names this exception. One
catalog keeps every string in one place, so languages can return by adding catalogs. The API's
names keep the UI, the docs and the DM in step; the first CRM's "Companies" relabel was reverted
on 2026-10-06. SDK words are fixed in the SDK, never overridden here, so the CRM reads like the
OS.

### VI. Done Means Proven End to End

- Before anything is called working, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm copy:check`, `pnpm test:coverage` and `pnpm build` MUST pass, and every file a change
  touches MUST have ≥ 95 % line coverage.
- A feature is done only when its Playwright journeys pass on a throwaway platform in the PR's
  e2e run, and the announcement names that run. A whole-app touch test is driven live with
  `npx @playwright/cli@latest`, headless Chrome, one command at a time, never a crawler script.
- A native shell, when there is one, MUST pass `pnpm shell:smoke`; the desktop app is proven
  in a macOS VM.
- Hooks MUST NOT be bypassed with `--no-verify`; a failing gate is fixed at its root cause.
- An SDK upgrade is a change of its own and MUST re-run every journey.

Rationale: a green build proves the code compiles, not that a rep can move a deal; only a
journey on a real platform proves that.

### VII. One Pattern for Every Record

- People, organizations and deals MUST share one information architecture, Twenty's: an entry
  in the sidebar, a list with saved views (filters, sort and columns), favorites, and a record
  page with its timeline and field history. Activities appear on those timelines.
- A new record type ships the whole pattern or none of it.

Rationale: the first CRM's product model, kept on 2026-12-01; a user who has learned people
already knows deals.

## Platform & Stack Constraints

- Next.js App Router and TypeScript on `@iblai/iblai-js` pinned to an exact version, with
  next-intl, Vitest, Playwright and pnpm. A dependency is added only when the SDK, the platform
  and the browser do not already cover the need.
- The CRM's records are the DM's default app scope: no CRM request sends `?app=`, so another
  app's records (Recruit's) never show here.
- A native shell (Tauri), when there is one, points `build.devUrl` and `build.frontendDist` at
  the deployed app's host with no `beforeDevCommand`, and holds no app logic.
- Development and e2e run on a throwaway platform with test accounts created by script; only
  the community-sample journeys visit `main`, and nothing they do writes to it.

## Development Workflow

- Every feature goes through Spec Kit: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`,
  `/speckit-tasks`, `/speckit-implement`. Each plan names the existing endpoints it uses and the
  sample answers it adds; a gap found while planning is added under "Waiting on the Platform and
  the SDK" in the feature's spec, not into the design.
- A change touches only what its task names, reuses the SDK and existing code before adding
  any, and adds no abstraction its spec does not need.
- Work that spans repos uses paired checkouts in the workspace, named for the same feature in
  each repo (the SDK, the DM); the CRM ships only on what those repos have in production.
- The rebuild starts as a copy of the first CRM. The copy, and the changes made on it before
  Principle VI's gates exist, are proven by the first CRM's own checks and journeys; the gates
  are built next, and every later change passes them. Behaviour the copy carries that these
  principles forbid may stay only until the slice that replaces it, and until then the feature's
  spec lists it under "Changes from the first CRM", or under "Waiting on the Platform and the
  SDK" when it waits on the platform or the SDK. A feature still waiting on a platform change
  after its slice stays out of the app (Principle II), and no capped list stands in for the
  platform meanwhile (Principle III).

## Governance

- This constitution governs the CRM and supersedes any conflicting practice in this repo. Where
  it restates a workspace rule (the workspace's `CLAUDE.md`, smooth standing notes), that rule
  is the source, and a change there is carried here by amendment.
- Amendments go through `/speckit-constitution` with the maintainer's approval. Versions follow
  semver: MAJOR removes or redefines a principle, MINOR adds or materially expands a principle
  or section, PATCH clarifies wording.
- Every `/speckit-plan` MUST pass the Constitution Check before Phase 0 research and again after
  Phase 1 design. A violation stands only with a Complexity Tracking entry naming the simpler
  alternative and why it was rejected.
- Every review checks compliance with this constitution and ends with a verdict: Approved or
  Changes requested.
- Runtime guidance: the workspace `CLAUDE.md` files and the knowledge base
  (`smooth find -p crm <term>`), which holds the first CRM's lessons.

**Version**: 2.4.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-01
