# Research: Bootstrap the CRM

Phase 0 decisions for [plan.md](plan.md). Every unknown in the Technical Context is resolved
here.

## R1. Port the first CRM, or rebuild on the starter

- **Decision**: port the first CRM (iblai/crm 76078ab) module by module into this repository,
  applying the spec's changes as each module lands. Its directory layout, journeys (renumbered
  only where the spec adds checkpoints), page objects and fixtures come along.
- **Rationale**: the request is to "refactor every single thing from the existing CRM". The
  first CRM's 177 checkpoints, its registry and its native shell are already the target behavior,
  and a port keeps the evidence trail (first-crm-reference.md maps 1:1 onto it).
- **Alternatives considered**: base's vibe-starter first, then rebuild every feature (base's
  2026-12-01 recommendation for new apps). Rejected for this feature: the target is an existing
  app, and a rebuild would rewrite about 20k lines to arrive where the port starts. The starter's
  newer tooling is adopted piece by piece where it is better (R4, R5).

## R2. The SDK pin

- **Decision**: the port starts on the first CRM's exact pin, `@iblai/iblai-js` 3.1.0, so the
  copied app's checks start from a known baseline. Its first change after the copy, before any
  feature refactor, moves the pin to 3.6.0, the latest release (published 2026-12-01 16:23 UTC:
  web-containers 2.6.0, web-utils 3.2.0, data-layer 2.4.0; the maintainer chose it over 3.2.0 on
  2026-12-02). That change re-runs every journey, like any SDK upgrade (Principle VI). The pin is
  always exact. Six SDK gaps were listed, rechecked on 3.6.0, and none goes through a paired SDK
  checkout: the maintainer decided on 2026-12-01 that this rebuild changes no SDK (constitution
  2.4.0). Chinese in the Profile dialog, once a gap too, no longer matters now that the CRM is
  English only (R15):
  1. **"Organizations" and "Organization settings".** These are the profile menu's chooser and
     the account dialog. No prop renames them. The only lever is the `messages` override of
     `WebContainersI18nProvider`, which would make the CRM differ from the OS. The fix is a
     catalog change in the SDK, which renames them in the OS too. Without it, the two
     SDK-rendered labels read as they do in the OS, and every string the CRM owns says
     "platform"; the spec lists the gap (constitution V).
  2. **`checkoutUrl` on `CreditBalance`.** The badge's own plan picker passes none in 3.1.0. The
     SIS rebuild plans this same change. The app's own `UpgradePackageModal` already takes
     `checkoutUrl` (smp-06, house-14).
  3. **The prompt-gallery dialog's teardown** leaves `pointer-events: none`, `inert` and
     `aria-hidden` behind; the port's `components/radix-pointer-events-guard.tsx` recovers. The
     fix belongs in web-containers (the dialog opened from `chat-input-form.tsx` at SDK
     4accc69b0).
  4. **The voice input under React Strict Mode** wedged on the dev double-mount, so the port
     turned `reactStrictMode` off. Fixed for the CRM on 3.6.0: web-containers 2.6.0's chat input
     uses its own `chat/hooks/use-voice-chat.js`, which sets `mounted.current = true` again, and
     no SDK component the CRM renders imports web-utils' `useVoiceChat` (still unfixed), so Strict
     Mode is back on (T035).
  5. **Session tokens in the console**: web-utils logs them (`providers/auth-provider.tsx`); on
     3.6.0 (web-utils 3.2.0) its `[auth-redirect]` lines print the whole of `localStorage` and the
     DM token on every protected-route check. The port drops any console line carrying a stored
     token, in every environment (spec FR-018).
  6. **The muted grey**: `--muted-foreground` #717985 measures 4.39:1 on white, below AA, in the
     SDK's `base.css` and in base's `iblai-styles.css`, which `app/iblai-styles.css` copies. The
     port darkens its own copy (T057) (spec FR-116).

  Gaps 3, 5 and 6 are local workarounds, which stay while the SDK doesn't change (constitution I,
  2.4.0); the spec lists each, and each goes if a release fixes it after all, as gap 4's did.

  Settled (T034): the server `localStorage` polyfill in `next.config.ts` and the dev script's
  `--no-experimental-webstorage` are not SDK workarounds. Both come from base's vibe-starter
  scaffold, were in the first CRM's first commit (5078716), and guard against Node 25 and later,
  where `localStorage` became a global. The CRM runs Node 22 (`.tool-versions`, CI, the
  `node:22-alpine` image), which has no such global, so both are inert; and neither the SDK
  (iblai-js 3.1.0, web-utils 3.0.2, web-containers 2.1.0, data-layer 2.1.0) nor the app reads
  `localStorage` behind a `typeof localStorage` guard.

- **Rationale**: the CRM's components (sidebar, spinner, notifications, profile dropdown,
  onboarding, upgrade modal, credit balance, `applyCsp`) are untouched in the diff from the
  `iblai-js-v3.1.0` tag (332a7da2c) to SDK main on 2026-11-30 (4d0e98976f, 183 files). So the
  bump should be quiet, and the journeys prove it.

  Caught in planning: the research agent read the registry before 3.2.0 was published and
  reported 3.1.0 as latest. `npm view @iblai/iblai-js version` → 3.2.0, and 3.6.0 by T007
  (2026-12-02), so the pin moved there.

- **Alternatives considered**:
  - a caret range like the starter's `^3.1.0` (the constitution requires an exact pin)
  - stopping at 3.2.0, the plan's first pick (four releases behind by T007, so a second upgrade
    and journey run would follow)
  - starting directly on 3.6.0 (that folds an SDK upgrade into the copy, so a journey failure
    could come from either)
  - building from SDK main (not a release)
  - a local `messages` override for the two labels (breaks parity with the OS, Principle I)

## R3. Platform gaps

- **Decision** (revised 2026-12-01): six changes to existing DM routes would close the gaps
  ([contracts/platform-api.md](contracts/platform-api.md)), and none is made: the maintainer decided
  that this rebuild changes no DM route. Each feature that needs one stays out with FR-043's
  fallbacks, listed in the spec:
  1. `owner_name` on person, organization, deal and activity rows
  2. `stage_name` and `source_name` on deal rows
  3. `schedule_from__isnull` on activities
  4. `__icontains` text filters on persons (name, email, job title) and deals (title)
  5. `done_at` recorded on every transition to done
  6. names beside the raw ids in record history

  No new route.

- **Rationale**: the audit of DM `origin/v2` at 13d993af1 (2026-11-28, CRM app 1.4.1) found every
  route the first CRM calls in production. It found five gaps, and planning a sixth, each a serializer or filter
  field on an existing route (Principle II allows that). Without 1 and 2, names would come from
  capped member and pipeline lists, which the constitution forbids. Without 3, the Unscheduled
  section would need browser grouping. Without 4, a chip saying "Email contains" would search
  every field. Without 5, notes logged as done sort and count wrong. Without 6, History names
  values from the same capped lists.
- **Alternatives considered**: making the six changes in a paired DM checkout (the plan until
  2026-12-01; the maintainer chose no DM change); keeping the first CRM's capped lookups
  (forbidden by Principle II); a board currency field and validators for other emails and phones
  (not needed; R7, R8).

## R4. The journey run

- **Decision** (rei, 2026-12-02; constitution 2.6.0): the journeys run locally, never in CI
  (FR-121):
  1. a production build with `NEXT_PUBLIC_MAIN_TENANT_KEY=main` and `NEXT_PUBLIC_APP_URL` set to
     a port the throwaway platform accepts as a return origin (`:3000` or `:3200`), the same
     value exported to Playwright
  2. `pnpm start` on that port (it serves the standalone build), once the CRM's own manifest
     answers there: another app's server can hold the port
  3. `pnpm test:e2e` (desktop Chrome, and journey 14 on the phone project) as the admin and the
     member in the gitignored `e2e/.env.development`, made once by `pnpm e2e:accounts`
  4. the run named where the feature is announced: its date, build and result

  The end-of-run sweep deletes every `E2E`-named record on the shared throwaway platform, so two
  runs never overlap.

- **Reversed**: the first decision, a required pull-request job (`.github/workflows/e2e.yml`,
  T019) with the accounts in Actions secrets. The workflow is deleted, and Actions holds no
  journey credentials.
- **Rationale**: the maintainer's decision.
- **Alternatives considered**: the pull-request job (reversed); the OS's central pipeline
  (`iblai/pr-e2e-action` → iblai-deploy-ops `pr-e2e.yml`), which also runs in CI and needs
  platform-team work.
- **Also**: the hosted-staging touch test stays the agent-driven `npx @playwright/cli@latest`
  pass, headless Chrome, one command at a time (constitution VI). base's `touch.mjs` is being
  withdrawn, and is a crawler the constitution forbids.

## R5. The coverage gate

- **Decision**: adapt the OS's `scripts/check-test-coverage.sh` (os@804efb8a):
  - the v8 provider, which this repo uses, in place of istanbul
  - an empty skip list, keeping only the generic exclusions: tests, `.d.ts`, `e2e/`, `scripts/`,
    `public/`, generated `components/ui/`, and `vitest.config.ts`
  - `MIN_COVERAGE=95` on every touched `.ts`/`.tsx` file
  - a **failure, not a pass**, when the base ref is unset, cannot be resolved or shares no history
    with `HEAD`; there is no default: CI passes the pull request's base, and the pre-push hook
    `<remote>/main`
  - `pnpm test:coverage` runs it, so the constitution's named gate is this check
  - jsdom and Testing Library, at the OS's versions, give `.tsx` tests a DOM; the first CRM tested
    no component

  It runs in CI with `fetch-depth: 0` and `BASE_BRANCH=origin/${{ github.base_ref }}`, and in a
  husky `pre-push`. `vitest.config.ts` includes all app code in coverage (no hand-picked list), so
  a touched file is never "0 %" by omission.

- **Pre-push gates** (husky, the OS's minus its OS-only steps):
  - `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm copy:check`
  - `pnpm test`, then `pnpm test:coverage`
  - the registry check with `--no-regress`
  - `pnpm build`
  - `cargo test` when shell code changed

  Never bypassed with `--no-verify`.

- **Rationale**: Principle VI's ≥ 95 % per touched file. The first CRM gated 13 named files at 85 %
  in total. The OS script passes silently on an uncommitted tree or a shallow checkout, which
  Principle III forbids.
- **Alternatives considered**: the SDK's monorepo variant (it walks workspaces this repo does not
  have); Vitest thresholds alone (they measure totals, not each touched file).

## R6. "Overdue", "today", and Home's counts

- **Decision**: every "overdue" and "today" in the app uses the user's local day:
  - Overdue: open, scheduled before the start of today
  - Today: open, scheduled today
  - the Activities range filter "Overdue" uses the same window

  Each Activities section is its own platform query (contracts/platform-api.md). Home's "Due
  today" and its overdue hint are counts of the same Today and Overdue queries, not the overview's
  `due_today` / `overdue`.

- **Rationale**: the overview counts overdue as "before now" on the UTC day, so an item earlier
  today counts as both overdue and due today, and the platform ignores the platform's time zone.
  The first CRM's Activities page used the local day, with the range filter on "before now".
  Asking the activity list with explicit UTC bounds gives one definition everywhere with no DM
  change, at the cost of two small count requests on Home.
- **Alternatives considered**: changing the overview to "before the start of today" (it cannot
  know the user's time zone; the platform's own time zone setting is unused); keeping the first
  CRM's mismatch (violates FR-071).

## R7. Other emails and phones

- **Decision**: keep writing plain value lists. Display any `{label, email|number}` entry as
  "label: value".
- **Rationale**: every writer stores plain values, including the first CRM, recruit and the DM's
  own web forms. The label-and-value shape exists only in a model docstring, and the serializer
  accepts any JSON. Writing objects would break recruit.
- **Alternatives considered**: label-and-value objects (the spec's first draft; reversed after
  the audit); DM validators (deferred until a writer needs them).

## R8. Board totals' currency

- **Decision**: show every stage total in the overview's `deals.currency` (the most common
  currency among open deals), else the configured default, as Home does.
- **Rationale**: one currency per screen pair, with no DM change. The first CRM used the first
  card's currency, which changed with the cards.
- **Alternatives considered**: a per-stage `currency` on the board payload (a DM change; it adds
  little while totals stay unconverted sums).

## R9. Loading without skeletons

- **Decision**: replace the first CRM's skeleton placeholders with the SDK `Spinner`, captionless
  and labelled for assistive technology. A page shows it full-height until its main query
  resolves. A panel or tab that loads on its own (Home's charts and lists, record tabs) shows it
  inside its own fixed-height frame, so nothing around it moves. A refetch keeps the old content
  and marks the region `aria-busy`.
- **Rationale**: Principle I ("the SDK Spinner alone … never a half-built screen that rearranges
  as data arrives") and the workspace's standing note on loading.
- **Alternatives considered**: keeping skeletons (not the SDK spinner); one spinner for all of
  Home (hides figures that are already there behind the slowest panel).

## R10. Onboarding outside the shell

- **Decision**: the platform layout skips the sidebar and top bar on `/onboarding`, rendering the
  SDK `OnboardingWizard` inside the SDK's `OnboardingShell` full-screen, like the platform preview.
- **Rationale**: Principle I requires admin-only setup outside the app shell. Members get the same
  frame for consistency.
- **Alternatives considered**: the first CRM's in-shell wizard (violates Principle I).

## R11. The native shell

- **Decision**: port `src-tauri/` as is (Tauri 2.12, identifier `ai.ibl.crm`, scheme
  `iblai-crm`, the live staging host for both dev and build), with these fixes:
  - refused navigations open in the system browser through the opener plugin
  - the Windows and Linux sign-in window completes on the configured sign-in host (from the web
    app's auth URL, passed at build time), not a fixed `login.iblai.app`
  - the MSIX gets its missing wide logo and the shell's version
  - `gen/apple` is generated on a Mac and committed
  - the unused `get_locked_tenant` and `allow_in_app_purchase` commands and their build flags are
    removed
  - the CI shell check also builds the Android target
- **Rationale**: FR-130 to FR-136 and the reference's defect list. The shell holds no app logic
  (stack constraints).
- **Alternatives considered**: keeping the inert commands "for later" (YAGNI; the web app has
  never read them); signed release pipelines (out of scope until the production host is live,
  per the spec's assumptions).

## R12. Repository and identity

- **Decision**: this directory becomes the repository, with the first CRM's identity: the name
  "ibl.ai/crm" (the native app "CRM"), the Auth SPA app `crm`, the scheme `iblai-crm`, and the
  identifier `ai.ibl.crm`. It lives in iblai/crm on `main`, which the maintainer force-pushed
  from the `revamp` branch on 2026-12-04 (decided then over the planned
  `git merge -s ours --allow-unrelated-histories`): the first CRM's `v1.0.0` to `v1.9.2` remain as
  tags only, outside `main`'s history, and the first release, `v1.10.0`, is one step above them.
  The plan needs the CI secrets of R4 and a Vercel project for staging.
- **Rationale**: the spec's assumption, and it keeps sign-in, deep links and stores unchanged.
- **Alternatives considered**: a new identity (needs an Auth SPA app entry, a new scheme and new
  store listings for no user benefit).

## R13. The journey registry check

- **Decision**: keep the first CRM's checker: `coverage.json` v2, `prefix-NN:` titles, ids both
  ways, every spec registered, and `--no-regress`, measured against the pull request's base rather
  than the default branch, which holds the first CRM. Add to it:
  - a `routes` list per journey, checked against the route inventory
  - base's density floor of six checkpoints per 1,000 app lines, which rei set on 2026-10-28 for
    every app
  - approximate line reach of at least 95 % from the visited pages

  It runs in `pnpm test`, CI and pre-push ([contracts/journey-registry.md](contracts/journey-registry.md)).

- **Rationale**: the spec carries the first CRM's 177 ids, so its id format stays. The first CRM
  already measures 10.0 checkpoints per 1,000 lines and 99.9 % reach under base's script (read-only
  run at crm@76078ab).
- **Alternatives considered**: base's `e2e/coverage.mjs` as is, which the SIS rebuild took (it uses
  `ID · …` titles and cuts every `/platform/[tenantKey]/…` route to `/platform`); the first CRM's
  checker unchanged (it lacks the route list and the density floor).

## R14. Matching the SIS rebuild

- **Decision**: match the SIS rebuild where its decisions are the same questions:
  - porting by `git archive` at a pinned commit, proving the static checks unchanged before
    refactoring
  - platform states stubbed at the network boundary in journeys
  - accounts made by script
  - gaps listed in the spec, under "Waiting on the Platform and the SDK" (constitution I, II and V)

  Depart from it in two places:
  - it runs journeys on every PR (R4)
  - it keeps the first CRM's own tool versions (Node 22, Vitest 4, Playwright 1.59) rather than
    the SIS's newer set, since upgrades are separate changes

- **Rationale**: the two constitutions differ on Principles II and VI. Copying the SIS's text
  would break the CRM's.

## R15. English only

- **Decision** (rei, 2026-12-01; constitution 2.0.0): one catalog, `messages/en.json`, carried
  from the first CRM's English file, with next-intl configured for the single locale `en`. The
  ported components keep their key lookups and ICU plurals. Dropped from the port:
  - the Spanish, French and Chinese catalogs
  - request-time locale resolution and the two language cookies
  - `LanguagePreferenceSync` and the profile-language read
  - the four-way parity rule of the copy check

  The SDK's `WebContainersI18nProvider` gets the fixed locale `en`, so the SDK's parts stay
  English whatever the user's profile says. Format helpers pass `en` explicitly, so the browser's
  locale never leaks into dates or numbers.

- **The copy check** (`pnpm copy:check`, renamed from the first CRM's `i18n:check`) fails on:
  - a literal key used with the translation helpers but missing from `en.json`
  - an empty value
  - "tenant" or "company"
  - an ASCII apostrophe or `...`
  - copy hard-coded in a component: letters in JSX text, in an `aria-label`, `title`,
    `placeholder` or `alt` string, or in a `toast(…)` message, past a baseline of the port's
    current offenders that only shrinks and is empty by the end

  Runtime-built keys stay typed with literal unions, so typecheck catches the rest.

- **Rationale**: the maintainer chose English only and chose to keep one catalog. That is the
  smallest change to the port: delete three files and the sync, and keep every lookup. Languages
  can return by adding catalogs.
- **Not covered**: the SDK's Profile dialog keeps its language field, because no prop seen in
  3.x hides it. Changing it updates the user's ibl.ai-wide preference, which other apps follow and
  this one ignores (spec edge cases).
- **Alternatives considered**: inlining every string (rei chose a catalog); letting the SDK's
  parts follow the profile language (rei chose one language per page).

## R16. A session the platform has ended

- **Decision** (rei, 2026-12-10): a 403 from the DM first asks whether the session holds, as the
  SIS does (its D-157). The DM answers an expired or revoked token 403 `{"detail":"Invalid
token."}` on its default-class views, where session authentication comes first and sends no
  challenge: every CRM view and the platform reads. Only views that challenge first answer 401.
  `lib/iblai/session-check.ts` asks one of those,
  `GET <dm>/api/ai-mentor/orgs/<platform>/users/<username>/recently-accessed-mentors/`, with the
  session's token, no cookies and a ten-second limit:
  - a 401 signs in again, once per page load, with logout, and forced past the SDK's skip for a
    sign-in newer than the last sign-out, which a revoked token's stored dates would trip;
  - any other answer, or none, leaves the refusal standing;
  - refusals that arrive together share one ask.

  The CRM's base query, the data layer's `403` handler and `TenantProvider`'s `onAuthFailure`,
  before the 403 notice, ask it.

- **Rationale**: FR-018. Before this, a token that died mid-use left every read on "You don’t
  have permission to do that", and a second dead session in a tab reached `/error/403`, because
  the SDK never clears its failed-join mark (`tenant_access_attempt_<platform>`) after a sign-in.
  Live on 2026-12-10: a valid token gets 200, a junk one 401 with `WWW-Authenticate: Token`.
- **Cost**: one request per refusal; a genuine refusal shows as before, one round trip later.
- **Proof**: auth-16 (a 403 "Invalid token." and the check's 401 send the page to the sign-in
  hand-off, with `redirect-to` naming it); err-04 is the control (a live session's refused write
  keeps its message).
- **Alternatives considered**: treating every 403 as an ended session (a real refusal would sign
  the user out); waiting for the DM to answer 401 (iblai-platform#3111, Waiting on the Platform
  and the SDK).
