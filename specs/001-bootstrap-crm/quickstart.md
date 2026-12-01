# Quickstart: prove the bootstrap end to end

How to show that the rebuilt CRM does everything [spec.md](spec.md) asks. "Done" means step 5
passed on the pull request and the run is named (Principle VI). Everything before that is a
prerequisite.

## Prerequisites

- Node ≥ 22 and pnpm 12 (`corepack enable`). For the shell, Rust stable. A Mac for the iOS and
  macOS touch tests. JDK 17 and the Android SDK and NDK for Android.
- A throwaway platform, never `main`, that accepts `http://localhost:3000` as a return origin.
  Get its `iblai.env` from `/iblai-vibe-connect`, run from an empty directory with
  `--origin http://localhost:3000`, and move it into the repository root. Never print it.
- The platform changes in [contracts/platform-api.md](contracts/platform-api.md) released to that
  platform. Until one ships, the checkpoints that depend on it stay `pending` with the reason
  ([contracts/journey-registry.md](contracts/journey-registry.md)).

## 1. Run it

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev                      # http://localhost:3000
```

Expected: `/` sends you to the platform's sign-in app, and you come back to
`/platform/<your platform>` on Home ([contracts/routes.md](contracts/routes.md)).

## 2. Static gates (every change, and pre-push)

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm copy:check \
  && pnpm test && pnpm test:coverage && pnpm build
```

Expected:

- every gate passes, and every touched file has ≥ 95 % line coverage
- the copy check passes: no missing key, empty value, banned word, ASCII apostrophe or `...` in
  the English catalog, and no copy hard-coded in a component
- the registry check inside `pnpm test` reports 19 journeys and 202 checkpoints, every route
  mapped, density ≥ 6 per 1,000 lines and reach ≥ 95 %

## 3. Test accounts (once per throwaway platform)

```bash
pnpm e2e:accounts
```

Expected: an admin and a member holding the CRM User role exist, and the script refuses `main`
and placeholders. Copy the four `PLAYWRIGHT_*` values into the repository's Actions secrets for
step 5.

## 4. Journeys, locally

```bash
pnpm build && pnpm start &    # serve the production build on :3000
pnpm test:e2e                 # desktop Chrome, and journey 14 on the phone
```

Expected:

- all 202 checkpoints pass, or are `pending` with a written reason
- no console errors and no serious or critical accessibility violation on any route
- the sweep reports the `E2E` records it deleted

## 5. The pull-request run

Open a pull request. The required journeys job builds the app, serves it on `:3000` and runs the
same journeys against the throwaway platform. Runs queue one at a time. Its report is attached to
the run.

Expected: the job is green, and the pull request names that run before anything is called done.

## 6. Touch test on staging

Deploy to staging (`vercel --prod` from the linked checkout), then drive every route live with
`npx @playwright/cli@latest`, headless Chrome, one command at a time, as the admin and as the
member, at desktop and phone width. Never use a crawler script.

Expected: every route renders and every control on it responds, with no console errors.

## 7. Native apps

```bash
pnpm shell:smoke                    # Linux (xvfb) or macOS; shell:smoke:windows on Windows
(cd src-tauri && cargo test)
pnpm shell:touch                    # desktop: Linux or macOS; shell:touch:windows on Windows
pnpm shell:touch:ios "iPhone 16 Pro"
pnpm shell:touch:android
pnpm shell:clear [ios|android]      # start the next run signed out
```

Expected:

- the smoke test passes its seven checks ([contracts/native-links.md](contracts/native-links.md))
- each touch checklist passes on its system (spec US17), with no blocked trusted origin and no
  panic in the log
- the desktop app is proven in a macOS VM

## Where each change from the first CRM is proven

| Change (spec "Changes from the first CRM")                      | Proof                                            |
| --------------------------------------------------------------- | ------------------------------------------------ |
| Lists, pickers and names come from the platform                 | ppl-23, ppl-25, org-10, act-13, mem-07           |
| Spinner-only loading                                            | a11y-06                                          |
| Onboarding outside the shell                                    | house-05, house-07 (no sidebar on `/onboarding`) |
| Contrast and accessibility on every route                       | a11y-05, con-03, mob-09                          |
| Loud bounces, and ⌘K without Settings for members               | nav-06, mem-03, mem-06                           |
| The bell follows User mode                                      | notif-06                                         |
| Broken sign-in paths and remembered platforms the user has left | auth-13, auth-14                                 |
| Refused moves roll back; settings refuse bad values             | deal-21, set-11                                  |
| Double submits fixed                                            | ppl-15, ppl-24, tag-06                           |
| Organizations columns; views on Organizations and Deals         | org-09, view-08                                  |
| Chips match their field                                         | view-09                                          |
| Manifest, headers and declared language                         | nav-12, nav-13, nav-14                           |
| "Platform" vocabulary                                           | nav-15 and the copy check                        |
| Native links and sign-in on self-hosted platforms               | shell smoke, desktop touch 3–4                   |
| A platform without a default pipeline is told so                | deal-22                                          |
| Views found beyond the first page                               | view-10                                          |
| Every page's edges line up                                      | nav-16                                           |
| No session token in the console                                 | the staging touch test (§6)                      |
