# The first CRM, carried for planning

Implementation facts and operational knowledge from the first CRM (iblai/crm at 76078ab, tag
v1.9.2, 2026-11-30), folded here so planning needs neither its repository nor its docs. The
behavior the rebuild owes is in [spec.md](spec.md); where this file and the spec disagree, the
spec wins. Paths below are inside the first CRM's repository and name where a fact came from.
The rebuild is English only (spec Clarifications; research R15), so the four-language facts
below describe the first CRM only.

## Stack and tooling

- Next.js 16.4.6 (App Router), React 19.3.0, TypeScript 7 (`tsc --noEmit`), `@iblai/iblai-js`
  3.1.0 pinned exactly, next-intl 4, pnpm 12.8.1 (`packageManager`; `.tool-versions`: pnpm 12,
  nodejs 22), Node ≥ 22. The `dev` script sets `NODE_OPTIONS=--no-experimental-webstorage` so
  Node 25's `localStorage` does not collide with the SDK's storage guards.
- pnpm workspace settings: `publicHoistPattern: @iblai/*` and `dedupePeerDependents: true` (one
  copy of the SDK's React contexts); `allowBuilds: false` for @parcel/watcher, @swc/core,
  canvas, core-js, msw, sharp, unrs-resolver; `minimumReleaseAgeExclude` for `@iblai/*` and the
  next-intl family.
- Lint: oxlint with plugins typescript, unicorn, oxc, react, nextjs, jsx-a11y, vitest; ignores
  `components/ui/**`; `jsx-a11y/no-autofocus` off; react/no-danger, jsx-no-target-blank,
  jsx-no-script-url, no-eval, no-new-func, no-script-url are errors; run under a warning budget
  (`--max-warnings 22`) that is lowered as warnings are fixed, never raised.
- Format: oxfmt, printWidth 100, trailingComma all, sortTailwindcss; ignores `components/ui/**`,
  the lockfile, `src-tauri/gen/**`, `src-tauri/target/**`, `.next/**`, `CHANGELOG.md`.
- UI kit: shadcn/ui on Base UI under `components/ui` (the `render` prop, not `asChild`; a
  `DropdownMenuLabel` sits inside a `DropdownMenuGroup`; `CommandDialog` needs its own
  `<Command>` root; popover search inputs get `autoFocus`); Lucide icons at `strokeWidth={1.75}`;
  toasts through sonner.
- Unit tests: Vitest 4 with v8 coverage, `__tests__/**/*.test.ts` in the node environment.
- E2E: Playwright 1.59 with `@axe-core/playwright` 4.14.

## Web app configuration

- `next.config.ts`: `output: "standalone"` unless `VERCEL` is set; `reactStrictMode: false` (a
  workaround for the SDK's `useVoiceChat` bug); `poweredByHeader: false`; `images.remotePatterns`
  for the API host (default `api.iblai.app`) and `*.<NEXT_PUBLIC_PLATFORM_BASE_DOMAIN>`; a
  `localStorage` polyfill for server rendering on Node ≥ 22; the next-intl plugin with
  `i18n/request.ts`; no redirects or rewrites.
- Response headers on every path: `Referrer-Policy: strict-origin-when-cross-origin`,
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Permissions-Policy: camera=(), geolocation=(), payment=()` (the microphone stays open for
  voice chat).
- `proxy.ts` (Next 16's middleware): sets an `x-pathname` request header; applies the SDK's
  `applyCsp` for a per-request nonce CSP, report-only under `next dev` and enforced otherwise
  (`CSP_MODE=report-only` overrides at runtime), with `frameAncestors: 'none'`; the matcher skips
  `_next/static`, `_next/image` and `favicon.ico`.

## Deployment

- Hosted: a Vercel project (`vercel.json` is `{ "framework": "nextjs" }`) that needs only
  `ENABLE_EXPERIMENTAL_COREPACK=1` in its settings. Deploys are CLI uploads from a linked checkout
  (`vercel --prod`; no Git integration). `.vercelignore` keeps out `.env*` except `.env.example`,
  `e2e/.env*`, `iblai.env*`, `playwright/`, `playwright-report/`, `test-results/`, `coverage/`,
  `src-tauri/`, `.claude/`, `CLAUDE.local.md`. Staging host `crm.iblai.me`; the production host
  `crm.ibl.ai` is "coming soon" in the README and docs.
- Container: `node:22-alpine` with corepack pnpm 12.8.1; a deps stage (frozen lockfile,
  `--ignore-scripts`); a build stage with ARGs `NEXT_PUBLIC_MAIN_TENANT_KEY=main`,
  `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_AUTH_URL`, `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN`,
  `NEXT_PUBLIC_APP_URL` and `NEXT_TELEMETRY_DISABLED=1`; a runner as non-root `nextjs` on port
  3000 running `node server.js` from the standalone output. Public settings are inlined at build
  time, so a self-hosted platform passes its URLs as build arguments. The compose file passes only
  the main-platform key, and its `env_file` reaches runtime, never the inlined values.
- Every origin the app runs on (localhost, the hosted domain, the native scheme) must be an
  allowed redirect origin of the platforms that sign in, or the Auth SPA never returns.

## Native shell (Tauri 2)

- Identity: productName "CRM", identifier `ai.ibl.crm`, shell version 0.2.0 (its own `app-v*`
  line, independent of the web app's), Cargo package `ibl-crm` (library `app_lib`), publisher
  "IBL.ai", category Business. Tauri 2.12.5 with the `devtools` feature; plugins deep-link, opener
  and os only (no single-instance, no updater).
- `build.devUrl` and `build.frontendDist` are both the live staging host, with no
  `beforeDevCommand` (rei's decision, 2026-11-05). Working on the web app inside the shell is the
  override `pnpm tauri dev -c '{"build":{"devUrl":"http://localhost:3000","beforeDevCommand":"pnpm dev"}}'`.
- Windows are created in code: the desktop main window "CRM" 1200×800 centered; a mobile main
  window with an injected init script; on Windows and Linux a "Sign In" popup 500×700, reused if
  open.
- Bundles: dmg, app, nsis, msi, appimage. macOS minimum 10.15, hardened runtime, entitlements
  allow-jit, allow-unsigned-executable-memory, network client. Windows unsigned by default
  (sha256, DigiCert timestamp URL, WebView2 bootstrapper, per-user NSIS install). iOS minimum
  15.0, development team `L4FWRM8W5Z`; privacy manifest declares no tracking and no collected
  data. Android minSdk 24, compile and target SDK 37, `singleTask`, edge-to-edge, cleartext only
  in debug, an intent filter for the app scheme.
- Capabilities: the `main` window only; local true; remote URLs `https://*.iblai.app/*`,
  `http://127.0.0.1:*/*`, `http://localhost:*/*` (the app's own origin counts as local).
- Desktop navigation guard: `tauri:` and `asset:` always pass; host-less URLs (about:, data:,
  blob:) are refused; otherwise allowed when the host is the app host or equals or ends with one of
  `iblai.app`, `iblai.org`, `stripe.com`, `localhost`, `127.0.0.1`. A refused navigation is
  cancelled with a log line naming only its origin. It is not opened anywhere else. Mobile has no
  host guard.
- Sign-in return: schemes `iblai-crm` (system-browser return; registered on mobile only) and
  `iblai-mentor` (the auth app's own scheme, handled when the webview navigates to it). The path
  must start with `/sso-login` or `/mobile-sso-login`, and the return keeps that path and query
  on the app host. Cold-start and warm deep links are handled on mobile, with a pending URL loaded
  once the window exists.
- Provider (Google, Apple) sign-in, matched by URL patterns: iOS sends every URL to an ephemeral
  ASWebAuthenticationSession with callback scheme `iblai-crm`; macOS sends provider URLs to an
  ephemeral ASWebAuthenticationSession and other URLs to the system browser; Android sends
  everything to the system browser; Windows and Linux open provider URLs in the popup and other
  URLs in the system browser. The popup completes on a sign-in return, on a callback at the
  hard-coded host `login.iblai.app`, or on a return to the app host.
- Mobile init script: `viewport-fit=cover`, safe-area insets, no overscroll bounce outside
  scrollable elements, and provider-URL interception (location setters, `window.open`, link
  clicks) through the `open_external_url` command.
- Commands: `open_external_url`, plus `allow_in_app_purchase` and `get_locked_tenant` (from the
  compile-time `IBL_ALLOW_IN_APP_PURCHASE` and `IBL_TENANT`). The web app calls neither of the
  last two. Its only Tauri touch is `isTauri()` passing `isNativeApp` and the scheme to the SDK's
  redirect.
- Windows Store packaging: an MSIX script and a self-signed test-certificate script. The manifest
  references a missing `Wide310x150Logo.png`, and its version 0.1.0.0 does not match 0.2.0.
- Generated mobile projects: only `src-tauri/gen/android` is committed. `gen/apple` is not, so the
  iOS touch script fails before it starts. First-time generation is `scripts/mobile-init.sh`:
  macOS needs Xcode and makes `gen/apple`, adding the privacy manifest and running `xcodegen`;
  Linux needs a JDK 17 and the Android SDK and NDK and makes `gen/android`. One `tauri ios dev` or
  `tauri android build --debug --apk` then writes the URL scheme into the project.
- Build per surface: macOS `pnpm tauri build --target universal-apple-darwin --bundles app,dmg`;
  Windows `pnpm tauri build` (NSIS and MSI for the host arch); Linux
  `pnpm tauri build --bundles appimage`; iOS `pnpm tauri:build:ios --export-method
app-store-connect`; Android `pnpm tauri:build:android --aab` or `--apk`. Signing inputs, by name
  only: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_PASSWORD`,
  `APPLE_SIGNING_IDENTITY`, `APPLE_TEAM_ID`; App Store Connect `APPLE_API_KEY_BASE64`,
  `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. The Android upload keystore is applied by hand before
  the first Play Console upload.

## Shell tests

- `pnpm shell:smoke` (Linux under xvfb, macOS; `shell:smoke:windows`) builds the shell against a
  local stand-in site on `127.0.0.1:8765`. The stand-in serves an allowed iframe, a foreign iframe,
  an `iblai-mentor:` return, an `iblai-crm:` return and a final foreign redirect. It passes only
  when all seven hold:
  1. the page was requested
  2. the allowed iframe was served
  3. the foreign iframe was blocked
  4. the `iblai-mentor` return landed
  5. the app-scheme return landed
  6. the final redirect was blocked
  7. nothing of the app's own origin was blocked
- Desktop touch test (`pnpm shell:touch`, `shell:touch:windows`) on a throwaway platform:
  1. the window shows the app, not white
  2. password sign-in lands on the platform's home
  3. Log Out reaches the auth app, and Google sign-in opens the popup (Linux, Windows) or the
     sheet (macOS), closes and signs in
  4. new-tab links (help, the learning platform, downloads): note where they open
  5. a download saves a file
  6. the upgrade dialog's checkout loads, and cancelling returns
  7. a phone-width window keeps the layout
  8. the console shows no errors and no "not allowed", and the auth URL carries the app scheme

  After the window closes, it fails if any blocked origin is null, the app host, or a host under
  the allowlist.

- iOS touch test (`pnpm shell:touch:ios "<device>"`, needs `gen/apple`): installs on a simulator,
  checks the URL type and the launch, then opens `iblai-crm:///x`. Checklist:
  1. password sign-in
  2. Google sign-in in the sheet returns signed in
  3. nothing sits under the notch or home indicator, with no overscroll bounce
  4. the keyboard does not cover the focused input
  5. new-tab links: note where they open
  6. on a device: a sign-in finished in Safari after the app was swiped away opens the app signed in

  The log must show no panic and no "not allowed".

- Android touch test (`pnpm shell:touch:android`): the scheme resolves to the main activity, cold
  and warm launches succeed, and the PID is the same after a warm link (singleTask). Checklist:
  1. password sign-in
  2. Google sign-in through Chrome returns signed in
  3. nothing sits under the status or gesture bar
  4. the keyboard does not cover the focused input
  5. the back key goes back, not out of the app
  6. new-tab links: note where they open
  7. a sign-in finished in Chrome after the app was swiped away opens the app signed in

  Logcat must show no crash and no "not allowed".

- `pnpm shell:clear [android|ios]` (`shell:clear:windows`) forgets the shell's cookies, storage
  and caches so the next run starts signed out.

## CI, security and release

- CI on every pull request and push to main: frozen install, typecheck, lint, format check, i18n
  check, the journey-registry check (`--all`), unit coverage, build. No job runs the journeys.
- Security on push, pull request and weekly: `pnpm audit` fails at critical (high is reported
  only), a verified-secrets scan over the full history (trufflehog), a workflow audit (zizmor).
- Shell check on changes under the shell or its smoke scripts: Rust format on Linux; check and
  test with warnings denied on Linux, macOS and Windows; an iOS target check on macOS; the Linux
  smoke test. No job builds Android or runs the macOS or Windows smoke.
- Dependency updates weekly for npm, cargo and actions, with a 7-day cooldown and minor and patch
  grouped. Actions are pinned to commit SHAs.
- Release on every push to main: release-it with the conventional-commits changelog (sections
  Features, Bug Fixes, Performance, Reverts, Refactors, Chores, Documentation, Styles, Tests,
  Build, CI). It commits `chore(release): v<version>` and tags `v<version>` as the Actions bot, so
  the release commit triggers nothing, and refuses to run with no `v*` tag. `fix` bumps the patch,
  `feat` the minor and a breaking change the major, and any push with commits cuts at least a
  patch.
- The native build and release workflows (desktop, macOS DMG, Windows installers and MSIX, iOS,
  Android) were deleted in v1.9.1 as unused. No pipeline produces native artifacts.

## Unit-test gate

The first CRM gated 13 named pure modules at 85 % lines, statements and functions and 70 %
branches (`lib/crm/{activities,deals,errors,format,permissions,views}.ts`,
`lib/crm/sample/{data,respond}.ts`, `lib/iblai/{sso-redirect,tenant,house-journeys}.ts`,
`lib/locale-cookie.ts`, `i18n/config.ts`). The rebuild's gate is the constitution's: ≥ 95 % lines
on every file a change touches.

## E2E infrastructure

- Projects: `setup-chromium|firefox|webkit` (sign-in), `chromium|firefox|webkit` (every journey
  except the phone one), and `mobile` (a Pixel 7 running only the phone journey). `pnpm test:e2e`
  runs chromium and mobile. No webServer, so the app must be running. The per-test timeout is 90 s
  because the home waits for the overview reads. On CI: 2 retries and 2 workers. Traces are kept
  on failure.
- Safety net on every context: abort the checkout (`**/api/service/stripe/**`) and every POST that
  sends an invitation. Journeys never click Log Out, Sign out, Sign in again or "Create your
  organization", and never mock a 401 (the API client logs out).
- Names: `E2E <Kind> <stamp>`. At teardown the sweeper deletes every `E2E`-prefixed view,
  activity, deal, person, organization, tag, lead source and pipeline, in that order, with the
  admin's token. It fails loudly on a refused read or delete, and `E2E_SKIP_SWEEP=1` skips it.
- Accounts (`pnpm e2e:accounts`): an admin and a member in the throwaway platform `iblai.env`
  names, created through SCIM, with platform membership and the CRM User role granted by an "E2E
  CRM User" policy. The pair is saved only after the grant, with mode 0600, and only usernames are
  printed. The script refuses `main`, empty values, `your-*` placeholders and a token that is not a
  Platform API Token for that platform. `iblai.env` comes from `/iblai-vibe-connect` run from an
  empty directory with `--origin http://localhost:3000`.
- Sign-in setup finds the Auth SPA's form by structure (password field, reveal button, email
  field, submit button), saves each account's storage state, then walks whatever first-run steps
  show (platform name "E2E CRM", sector "Higher Education", team step, finish).
- Writing rules: one numbered spec per journey; one test per checkpoint, the id first and the actor
  first in the title; the registry and its checklist change in the same commit; locators through
  page objects and roles first. A known defect is `test.fixme` with status pending. A retired
  surface is deprecated, never deleted. A test that changes shared state (language, Admin mode,
  default pipeline, sidebar, deals layout) restores it and runs serially.
- Registry checker rules:
  - every registered spec exists
  - ids match both ways between the registry and test titles (`prefix-NN:`)
  - every spec file is registered
  - with `--all`, every page is in some journey's source files
  - with `--no-regress`, checkpoint and journey counts never drop against `origin/main`
  - layouts, `not-found`, `app/api`, `sso-login-complete` and `components/ui` are exempt from page
    mapping

  CI ran only `--all`.

## Copy checks

The i18n validator checks four catalogs, en, es, fr and zh (836 keys each in the first CRM). It
fails on:

- a key missing from any catalog
- an empty value
- an ASCII apostrophe
- banned words:
  - en: `tenant`, `company`/`companies`
  - es: `tenant`, `inquilin*`, `empresa(s)`
  - fr: `tenant`, `locataire`, `entreprise(s)`
  - zh: `租户`, `公司`

A non-English value identical to English only warns. Acronyms on an allowlist are exempt from that
warning.

## Screenshots

`pnpm screenshots --org <demo platform>` captures home, the deals board, people, settings and a
person record at 1440×900 and 2× scale into `docs/images/`, from the admin's saved session.

## The first CRM's docs that disagree with its code

Do not copy these:

- The README and docs still describe the deleted native release workflows, and say the shells load
  `crm.ibl.ai`. The shells load the staging host.
- The docs say both generated mobile projects are committed. Only Android's is.
- The deployment doc says `IBL_TENANT` locks a build to one platform and hides the switcher.
  Nothing reads it.
- The development doc says sign-in returns are rewritten onto `/sso-login-complete`. They keep
  their own path.
- The docs say the shell is formatted on all three OSes. Only Linux runs the format check.
- The docs describe the coverage gate as "85 % lines on lib/". It is 13 named files with four
  thresholds.
- The README says `next start` does not serve the standalone build. Other docs offer `pnpm start`
  for it.
- The README says mobile sign-in uses the system browser. iOS uses an ephemeral authentication
  sheet.
- The deployment doc says the host allowlist is all a self-hosted platform needs. The desktop
  sign-in popup hard-codes `login.iblai.app`.
- The docs describe only fix, feat and breaking bumps. Every push with commits releases at least a
  patch.

## Sign-in, entry and storage

- Public routes (no sign-in): `/sso-login*`, `/mobile-sso-login*`, `/error/*`, `/join`. `/version` was
  listed public with no page (dead). `/` is not public.
- The SDK's `redirectToAuthSpa` is called with the auth URL, `app=crm`, the query names `app`,
  `redirect-to` and `tenant`, the storage key `redirect-to`, the proxy hop `/api/auth-redirect`,
  `isNativeApp` (Tauri present) and the scheme. A valid session means `axd_token` is present and
  `axd_token_expires` is absent or in the future.
- `SsoLogin` stores `current_tenant`, `userData`, `tenants`, `axd_token`, `axd_token_expires`,
  `dm_token`, `dm_token_expires` and `edx_jwt_token`. `/mobile-sso-login` stores every payload key
  verbatim, then follows `redirect-to`.
- The landing path is chosen in this order:
  1. an explicit `?redirect-path=`, if plain (starts with one `/`, no control characters)
  2. the stored `redirect-to`, if plain
  3. `/`

  A `/platform/<key>` landing whose key differs from the payload's `tenant` resets to `/`. The
  decode was unguarded, so a malformed `%` sequence threw.

- `/` (TenantRedirect): the stored key if it is not `main`, else the first non-main platform, else
  `main` if the user has platforms, else the Auth SPA. It did not check membership of the stored
  key. The house helper `ownOrg` does.
- House entry (`lib/iblai/house-journeys.ts#decideEntry`): with no platforms stored, the route is
  trusted. A route platform outside the user's list is a preview, and the app runs on the user's
  own platform underneath.
- CRM gate (`lib/crm/permissions.ts#decideEntry`), evaluated in this order:
  1. On `main` the result is "sample" for everyone, admins included (since v1.7.0).
  2. "enter" when the user has no platforms, the permissions are not loaded yet, the user is an
     admin, or the user holds any `can_view_crm_*` flag. Write or invite flags alone never count.
  3. Otherwise `{switchTo}`: the platform the user came from (`sessionStorage crm_switch_from`,
     ignored after one bounce via `crm_switched_back_from`) if they belong to it, else the first
     other platform they administer.
  4. With neither, "register": the free-plan checkout whose success returns through
     `<auth>/login?app=crm&redirect-to=<appUrl>` and whose cancel returns through the same with
     `/join`.
- A bounce toasts `shell.switchedBack` once it lands. A failed auth with no route platform and the
  `main` request re-enters the Auth SPA without a platform once per tab
  (`crm_reauth_without_org`), clearing `tenant`, `current_tenant` and the current-tenant cookie.
  Any other auth failure goes to `/error/403`.
- Tenant mismatch: the SDK's `onTenantMismatch` sends the user to `/` unless a switch is in
  progress. The CRM slice's own guard also sends the user to `/` without sending the stale token.
- The Organizations chooser sets `crm_switch_from` and opens
  `<auth>/me?action=switch-tenant&popup=1&tenant=<org>&redirect-to=<origin>` in a new tab. Logout
  goes through the SDK's `handleLogout` with `tenantStorageKey: "tenant"`.
- A 401 from the SDK or the CRM slice calls `redirectToAuthSpa(undefined, undefined, true)`, which
  saves the current path.
- Storage sync (`ibl_*` cookies on the parent domain) is off on localhost and `*.iblai.me`. On load
  the app deletes `ibl_tenant_switching` and refreshes the SDK's tenant-switch lock, and
  `useTenantSwitchSync` follows switches from other tabs.
- `console.log`, `info` and `debug` are silenced in production browsers because the SDK logs
  tokens.
- Other keys:
  - localStorage: `tenant`, `visiting_tenant`, `crm:user-mode:<platform>` (`"1"` = User mode),
    `user_metadata`, the deals layout key
  - sessionStorage: `house_setup_sent`
  - cookies: `NEXT_LOCALE` (host-only), `openedx-language-preference` (parent domain, one year,
    lax, secure on https), `sidebar_state` (written by the SDK)

## Configuration

Resolved at build time: each value is the first non-empty of the build-time env and the default.
A `window.__ENV__` runtime override existed with no loader, so it is dead.

| Variable                                     | Default                  | Effect                                                                                                                                                    |
| -------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN`           | `iblai.app`              | every derived default, the cookie parent domain, image hosts                                                                                              |
| `NEXT_PUBLIC_API_BASE_URL`                   | none                     | unset on `iblai.app` → `https://api.iblai.app` with `/dm`, `/lms`, `/axd`; unset elsewhere → `https://base.manager.<domain>` and `https://learn.<domain>` |
| `NEXT_PUBLIC_AUTH_URL`                       | `https://login.<domain>` | the Auth SPA and the redirect-hop allowlist                                                                                                               |
| `NEXT_PUBLIC_LEGACY_LMS_URL`                 | `https://learn.<domain>` | the SDK data layer                                                                                                                                        |
| `NEXT_PUBLIC_MAIN_TENANT_KEY`                | `main`                   | the community platform                                                                                                                                    |
| `NEXT_PUBLIC_IBL_PLATFORM`                   | `crm`                    | `app=` for the Auth SPA and login returns                                                                                                                 |
| `NEXT_PUBLIC_TAURI_CUSTOM_SCHEME`            | `iblai-crm`              | the native sign-in return scheme                                                                                                                          |
| `NEXT_PUBLIC_APP_NAME`                       | `ibl.ai/crm`             | the onboarding brand name, Settings › About                                                                                                               |
| `NEXT_PUBLIC_APP_URL`                        | `https://crm.iblai.me`   | checkout and sign-in return targets                                                                                                                       |
| `NEXT_PUBLIC_HELP_CENTER_URL`                | `https://ibl.ai/support` | profile Help, About › Support                                                                                                                             |
| `NEXT_PUBLIC_DOCUMENTATION_URL`              | `https://ibl.ai/docs`    | the sidebar footer Support, About › docs                                                                                                                  |
| `NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC` | on                       | the profile avatar                                                                                                                                        |
| `NEXT_PUBLIC_DEFAULT_CURRENCY`               | `USD`                    | the new-deal default and money fallbacks                                                                                                                  |

These are unused and not carried: `NEXT_PUBLIC_BASE_WS_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
`NEXT_PUBLIC_OS_URL` and `NEXT_PUBLIC_ENABLE_RBAC` (the footer hard-codes RBAC off). Also unused:
the `axdUrl` getter, the `x-pathname` header, the LoadingScreen overlay, and TenantRedirect's
stray branch.

## House pieces (SDK-built)

- First-run gate: skipped on `/onboarding`, on `main`, and for an admin whose
  `house_setup_sent` equals the platform.
  - An admin whose platform metadata lacks `onboarding.completed` goes to
    `/onboarding?flow=admin`.
  - A member whose platform has an enabled onboarding form with content, and no submission of
    theirs, goes to `/onboarding`.
  - A read error lets the user through.
- `/onboarding/[[...agentId]]` renders the SDK `OnboardingWizard` inside the shell. It keys on
  `<flow>:<agentId>` and uses brandName = app name. The flow is "user" for members. For admins it
  is `?flow=` first, then an agent id, then a ready form.
  - Admin steps: the name step only for a generated 32-character key, then sector, then "Invite
    your team" (Continue or Skip for now), then All Set → Complete. This writes the sector and
    `onboarding {completed, sector, version: 1}`.
  - With a sector already set, only the team step and the finish run ("Step 1 of 2").
  - The member's final step is "Meet {agent}", or "You’re All Set".
  - Management › Onboarding agent links are based on `<origin>/platform/<org>/onboarding/<agentId>`.
- Preview (SDK `OnboardingShell`, no shell): the platform logo from
  `<dm>/api/core/orgs/<org>/logo/`, the public `platformName` or the key, and three actions:
  - Join → the SDK's `redirectToAuthSpaJoinTenant`
  - Create Your Own Platform → the free-plan checkout, whose success and cancel both return
    through the login URL
  - Back to My Platform → `/`
- Upgrade: the SDK `UpgradePackageModal` with
  `checkoutUrl = <dm>/api/service/stripe/checkout/redirect/credits-free-plan/?redirect_url=…&cancel_url=…&email=…`.
  Openers: a sample write, the sample notice, and any footer action for a trial user. On iblai-js
  3.1.0 it shows a plan picker ("Choose Your Plan … Choose Free"), not the "Upgrade for free" the
  first CRM's journeys expect.
- Credit badge: the SDK `CreditBalance`, desktop only. It shows for a live admin of a paywalled
  platform, or for a trial user on `main`. Change Plan opens the plan picker through
  `…/stripe/pricing-page-session/`.

## The sample's data

- Who and what:
  - Everyone on `main` gets it (the URL's platform, or the session's off platform routes).
  - Only the CRM data is sample-answered. The SDK's own calls go to the real platform.
- Visitor: `userData.user_id` (else 9001), `user_nicename` (else "you"), and the name from
  fullname or display name. Owners: the visitor, Daniel Okafor (9002), Sofía Marín (9003) and Liam
  Walsh (9004), all `@example.com`.
- Records:

  | Kind          | Count and contents                                                                                                    |
  | ------------- | --------------------------------------------------------------------------------------------------------------------- |
  | Tags          | 6: Enterprise, Priority, Partner, Renewal, Inbound, Event                                                             |
  | Lead sources  | 4: Website, Referral, Event, Outbound                                                                                 |
  | Pipeline      | 1, "Sales": default, rotten after 30 days, stages Lead 10, Qualified 25, Proposal 50, Negotiation 75, Won 100, Lost 0 |
  | Organizations | 8                                                                                                                     |
  | People        | 24: 6 lead, 6 qualified, 6 opportunity, 4 customer, 2 churned; two without an organization                            |
  | Deals         | 16: 11 open, 3 won, 2 lost (with reasons)                                                                             |
  | Activities    | 30: 15 done                                                                                                           |
  | Favorites     | 3                                                                                                                     |
  | Saved views   | 4, one per list kind                                                                                                  |
  | History       | entries for every person, organization and deal                                                                       |

  The visitor owns about a quarter of each.

- Answering:
  - Every GET the CRM makes is answered: lists with page size 20, filters, ranges, tags, search,
    ordering, date windows; the board; overview; history; search; members. An unknown route or id
    returns 404.
  - Dates are relative to UTC midnight. The data is rebuilt once per UTC day per visitor.
  - Any other method opens the upgrade dialog and returns status "SAMPLE". The caller's
    failure toast still showed beside the dialog.

## Shell details

- Sidebar:
  - The logo is the platform's, from the DM logo route; its alt is the platform's name.
  - Then Search (opens ⌘K) and the rows Home, People, Organizations, Deals, Activities, Tags.
    The icons are Home, Users, Building2, Handshake, CalendarCheck2 and Tag.
  - Favorites: the first 8. The section is hidden when empty, and the rail shows one star
    flyout.
  - Settings, when the user can manage the CRM. On mobile the Admin switch also sits here.
  - The SDK footer cluster.
- Footer: Notifications → the inbox page; Invites → the SDK `InviteUserDialog`; any other item
  opens the SDK `PlatformAccountSheet` on that tab. Support links to the documentation URL. A
  trial user's clicks open the upgrade dialog.
- Top bar: 64 px, white, bottom hairline `#D0E0FF`. Left: the sidebar toggle (⌘B), then the
  breadcrumbs. Right, in this order: the Admin mode switch (md and up), the credit badge (md and
  up), the bell (SDK `NotificationDropdown`), the profile (SDK `UserProfileDropdown`: Profile,
  Account for admins, Organizations when there is more than one platform, Log Out; Help opens
  only http(s) URLs).
- Breadcrumbs: the root is the platform's name (or a short-key label), then crumbs from the page
  or URL sections. The last crumb has `aria-current=page`. The document title is
  `<last crumb> · ibl.ai/crm`, held against Next's default.
- Admin mode: the session admin of the URL platform, or anyone on `main`. The switch is labelled
  User | Admin with the tooltip "Admin mode shows Settings and Management; User mode is what
  members see". User mode hides:
  - Settings and `/settings`
  - the footer admin cluster
  - the credit badge's admin branch
  - the notifications Alerts and builder
  - Settings › About › Manage roles
  - Invite as admin
- Settings opens for admins in Admin mode, and for non-admins holding `can_write_crm_pipelines`.
  Others are sent home.
- Page header: a white bar with a bottom border and an optional 32 px icon chip (`#eef6fc` with
  `#0058cc`). The h1 has an optional count pill, then an optional description, the actions, and an
  optional second toolbar row.
- A pointer-events guard recovers from a stuck `pointer-events: none` left by an SDK dialog.

## Errors and copy plumbing

- A DM error body becomes one line, taken from the first of:
  - `detail` (string or array)
  - `message`
  - `error`
  - the first DRF field error

  Known DRF messages map to translated copy: invalid email, invalid URL, already in use on this
  platform, too long, required, number, stage of another pipeline. The line is shown as
  "<field label>: <message>".

- Toasts:
  - 403 "You don’t have permission to do that"
  - network "No connection to the server."
  - a 409 with `protected_by` "N deal(s) still reference this record."
  - otherwise the DM's detail, the caller's fallback, or "Something went wrong"

  Failed loads show "Couldn’t load this" with the same lines.

- Offline: a failed save toasts, and the record stays. Queries refetch on reconnect. Unused data
  is kept for 60 s.
- Languages: the order is en, fr, es, zh. Locales resolve by exact tag, then base subtag, then
  en. The server reads `openedx-language-preference`, then `NEXT_LOCALE`. The profile's
  `public_metadata.language` is the record: a sync inside the shell writes both cookies and
  refreshes. The SDK Profile dialog lists English, Spanish and French only.
- Formatting:
  - Currency: whole numbers show 0 decimals, else up to 2.
  - Compact currency: 1 fraction digit.
  - Dates use dateStyle medium. Relative time uses "now" under a minute.
  - Audit stamps are read as UTC.
  - Avatars use an 8-colour palette, and truncation is at 60 characters.
