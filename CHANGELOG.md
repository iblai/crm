# Changelog

## [1.10.5](https://github.com/iblai/crm/compare/v1.10.4...v1.10.5) (2026-12-09)

### Bug Fixes

* sign in again on an expired session's 403, confirmed by an ai-mentor read ([fcc748b](https://github.com/iblai/crm/commit/fcc748b5723afddace3bdb178a5aa85f651b7566))

## [1.10.4](https://github.com/iblai/crm/compare/v1.10.3...v1.10.4) (2026-12-03)

### Bug Fixes

* bump cookie to 0.18.3 for GHSA-8wcq-xq25-7fhm ([f8f598a](https://github.com/iblai/crm/commit/f8f598a6425a6e44b552d93edf1c6173efefb759))
* clear pnpm audit and re-pin rust-toolchain to its current stable commit ([aa29b70](https://github.com/iblai/crm/commit/aa29b709ce8c80a839c314049e6d301f33d3b398))

## [1.10.3](https://github.com/iblai/crm/compare/v1.10.2...v1.10.3) (2026-12-03)

### Bug Fixes

* clear pnpm audit with override floors and lockfile-only updates ([aecfa0b](https://github.com/iblai/crm/commit/aecfa0bc29c368e690f66081f656ce6465b11f6f))

## [1.10.2](https://github.com/iblai/crm/compare/v1.10.1...v1.10.2) (2026-12-03)

### Documentation

* describe crm.iblai.me as the live host in the READM ([f8b6673](https://github.com/iblai/crm/commit/f8b6673151ede70a982f12dd439e6d19868fb5d6))

## [1.10.1](https://github.com/iblai/crm/compare/v1.10.0...v1.10.1) (2026-12-03)

### Chores

* base the gates and docs on main after the force push ([773f4f9](https://github.com/iblai/crm/commit/773f4f9c5db377e4bbad20da3ddd337236738b5a))

## 1.10.0 (2026-12-03)

### Features

* build spec 001's user stories, fold in QA pass 1 and amend the constitution to 2.6.0 ([162ff28](https://github.com/iblai/crm/commit/162ff2803a9f46cb773669bd6c94039e3dc1b739))
* continue implementation ([a8d099a](https://github.com/iblai/crm/commit/a8d099aa6f5d82ea1d3932407138085e24234643))
* port the first CRM 1.9.2 and amend the constitution to 2.4.0 for no DM or SDK changes ([e35e403](https://github.com/iblai/crm/commit/e35e403b2cd401e5f1c8a9431855e821e0198451))

### Bug Fixes

* follow a platform switch made in another tab ([3b34d75](https://github.com/iblai/crm/commit/3b34d75d04da3b60c06a26518124ae1e867823ff))
* follow another tab's platform switch only once its sign-in finishes ([01e9dbd](https://github.com/iblai/crm/commit/01e9dbd89855b2d9068abac0bc7c7557d3be6ae1))
* guard every create form against a double submit ([8a12bc8](https://github.com/iblai/crm/commit/8a12bc88b1ddc2ee8e42c58080352f3ecbff4480))

### Chores

* add the Phase 2 gates (copy check, route registry, DOM tests, pre-push) and drop dead code ([ea7e3b5](https://github.com/iblai/crm/commit/ea7e3b5e78f0666513e9aa50652bc88b74dd0bce))
* mark the five Upgrade for free checkpoints pending after the baseline journey run ([94c60d7](https://github.com/iblai/crm/commit/94c60d761b53524621077f187adab58e179dc183))
* tick T157 after the staging touch test ([1800e50](https://github.com/iblai/crm/commit/1800e50f73341712f4a9a356ea9f1213542a23df))

### Documentation

* amend CRM constitution to 2.1.0 and add the 001-bootstrap-crm tasks ([d2dd68b](https://github.com/iblai/crm/commit/d2dd68be80ab5c55ef5c36def8147e07ae6a0111))
* amend CRM constitution to 2.3.0 and apply the analysis fixes to spec 001 ([2493950](https://github.com/iblai/crm/commit/249395084f85ffcb716cc3b271f7a040e48310e2))
* make the CRM English-only (constitution v2.0.0, spec and plan 001) ([b161501](https://github.com/iblai/crm/commit/b16150187508f5eed1eb5b225f4e29372018aedf))

## [1.9.2](https://github.com/iblai/crm/compare/v1.9.1...v1.9.2) (2026-11-30)

### Bug Fixes

* resolve the touch-pass findings and upgrade Next.js to 16.4.6 to clear its security advisories ([5cbd70f](https://github.com/iblai/crm/commit/5cbd70f0d7e27a4b3e9baf0fcbe7f62597542f78))

## [1.9.1](https://github.com/iblai/crm/compare/v1.9.0...v1.9.1) (2026-11-26)

### Bug Fixes

* confirm closing board moves; edit deal person and pipeline; guard bare SSO and admin invites ([fa1bd8c](https://github.com/iblai/crm/commit/fa1bd8c7749d73b94def285f261f0e09053697c5))

### CI

* remove workflows unused for two months ([0f6485a](https://github.com/iblai/crm/commit/0f6485aa8d239a11c1e6879d662a0bea98e561f2))

## [1.9.0](https://github.com/iblai/crm/compare/v1.8.5...v1.9.0) (2026-11-25)

### Features

* follow the latest OS shell on iblai-js 3.1.0 and drop the language select ([48ea280](https://github.com/iblai/crm/commit/48ea28018376b53b7fffb663764b9d83ad011ae8))

## [1.8.5](https://github.com/iblai/crm/compare/v1.8.4...v1.8.5) (2026-11-04)

### Chores

* a .vercelignore keeps secrets, test sessions and the native shell off a CLI deploy ([f4507ff](https://github.com/iblai/crm/commit/f4507ff7680209077306c825e425206dc1cf95ad))

## [1.8.4](https://github.com/iblai/crm/compare/v1.8.3...v1.8.4) (2026-11-04)

### Bug Fixes

* the app is named "<App>" on every installer and launcher, not "ibl.ai <App>" ([e00d39e](https://github.com/iblai/crm/commit/e00d39e6d9a05ea4d8ac7a6370313fadac98c4a5))

## [1.8.3](https://github.com/iblai/crm/compare/v1.8.2...v1.8.3) (2026-11-04)

### Bug Fixes

* shells load the app's iblai.me host in dev and builds; the ibl.ai icon like the OS everywhere ([b33f84c](https://github.com/iblai/crm/commit/b33f84c0aeeefacee398142c327948a92617adf1))

## [1.8.2](https://github.com/iblai/crm/compare/v1.8.1...v1.8.2) (2026-11-04)

### Bug Fixes

* mobile touch tests load the app's iblai.me host, not frontendDist ([cde9e2c](https://github.com/iblai/crm/commit/cde9e2c894d19422240e7fdfdc41a08d9728c4db))

## [1.8.1](https://github.com/iblai/crm/compare/v1.8.0...v1.8.1) (2026-11-04)

### Tests

* shell smoke, touch and clear scripts for every platform; check the shell on three OSes ([2c89e99](https://github.com/iblai/crm/commit/2c89e99cdf577099bda50256161c5f2512d5d779))

## [1.8.0](https://github.com/iblai/crm/compare/v1.7.3...v1.8.0) (2026-11-03)

### Features

* house Tauri shell (desktop, iOS, Android), mobile init, shell CI; README in the OS shape ([6fb0f34](https://github.com/iblai/crm/commit/6fb0f34198080a8be77661ef2eb0cde658210256))

## [1.7.3](https://github.com/iblai/crm/compare/v1.7.2...v1.7.3) (2026-11-03)

### Chores

* read the language from the stored user metadata instead of querying it on every load ([e08742c](https://github.com/iblai/crm/commit/e08742c06c8fcdb8793439206abe9e5ae6311e19))
* restore the blank line oxfmt wants under COVERAGE.md's title ([64c7d3a](https://github.com/iblai/crm/commit/64c7d3ab7d38b8464f96505bc90e4447066832d8))

## [1.7.2](https://github.com/iblai/crm/compare/v1.7.1...v1.7.2) (2026-11-02)

### Documentation

* touch test in Chrome via /iblai-vibe-ops-test; add chrome-devtools MCP, headers redacted ([42ff610](https://github.com/iblai/crm/commit/42ff6108c8ad9cbbfedb362182612b613c752cd5))

## [1.7.1](https://github.com/iblai/crm/compare/v1.7.0...v1.7.1) (2026-10-30)

### Chores

* merge main ([ba9d231](https://github.com/iblai/crm/commit/ba9d231a1a2063073cda410b97398c807267d115))

## [1.7.0](https://github.com/iblai/crm/compare/v1.6.1...v1.7.0) (2026-10-30)

### Features

* add the SIS's house journeys and main's sample for everyone, with crm/main's open fixes ([9488f75](https://github.com/iblai/crm/commit/9488f755c3070aad8f2969cc9871a83930069e51))

## [1.6.1](https://github.com/iblai/crm/compare/v1.6.0...v1.6.1) (2026-10-30)

### Tests

* page stubs for the checkouts and auth-11 for the checkout's return ([38cd23d](https://github.com/iblai/crm/commit/38cd23dfbae8b2c6e862abfd3621361950fd77e8))

## [1.6.0](https://github.com/iblai/crm/compare/v1.5.0...v1.6.0) (2026-10-30)

### Features

* sample data on main, checkouts to the app URL, iblai-js 2.59.0 (profile fix) ([a5db3ab](https://github.com/iblai/crm/commit/a5db3ab00ecc33ed59a50557538fa642198de5c2))

## [1.5.0](https://github.com/iblai/crm/compare/v1.4.0...v1.5.0) (2026-10-27)

### Features

* OS-shaped e2e with generated accounts and 17 journeys; User mode kept per organization ([2959dd4](https://github.com/iblai/crm/commit/2959dd4d8d557402ae790b30081dd3a6c08bf2c5))

## [1.4.0](https://github.com/iblai/crm/compare/v1.3.0...v1.4.0) (2026-10-12)

### Features

* Management in the account dialog as in the OS, and the vibe house style ([4de006d](https://github.com/iblai/crm/commit/4de006d6289bd7854f261ec7f10b2d56baded5dd))

## [1.3.0](https://github.com/iblai/crm/compare/v1.2.0...v1.3.0) (2026-10-09)

### Features

* Open Sans and the platform logo at the top left, as in the LMS ([69a0d22](https://github.com/iblai/crm/commit/69a0d22277da9b0cd40e30837e407c8bb5097bc7))

## [1.2.0](https://github.com/iblai/crm/compare/v1.1.1...v1.2.0) (2026-10-08)

### Features

* sign in via the Auth SPA crm app, no start page, vibe agent favicon, Auth SPA returns ([50880f3](https://github.com/iblai/crm/commit/50880f37fdbe5b2a9228edbe1db57fd2737bee7d))

## [1.1.1](https://github.com/iblai/crm/compare/v1.1.0...v1.1.1) (2026-10-07)

### Bug Fixes

* sign in to the Auth SPA as a custom app ([ea1b788](https://github.com/iblai/crm/commit/ea1b788dc2406b2dd07d1817e3c1a9a12e2880b0))

## [1.1.0](https://github.com/iblai/crm/compare/v1.0.6...v1.1.0) (2026-10-07)

### Features

* registration for users without an organization, sign in to the current org, phone layout fixes ([112dd02](https://github.com/iblai/crm/commit/112dd028140e75589dfa42f19330f344774471ac))
* start page with Sign up and Log in, switch back from organizations without CRM access, phones scroll as a page ([fbe6ccb](https://github.com/iblai/crm/commit/fbe6ccbbaaa13ed5ec55e9fd19950aff8d5a7f8c))

## [1.0.6](https://github.com/iblai/crm/compare/v1.0.5...v1.0.6) (2026-10-07)

### Documentation

* point the README intro video to the new walkthrough ([f01b2c8](https://github.com/iblai/crm/commit/f01b2c89d17a5d4ba7d70785a43c0474856d58cd))

## [1.0.5](https://github.com/iblai/crm/compare/v1.0.4...v1.0.5) (2026-10-06)

### Bug Fixes

* regular Next output on Vercel, framework preset pinned, standalone run steps in the README ([7e56f94](https://github.com/iblai/crm/commit/7e56f9422e084e6f6a07d28f47b63f2487a52452))

## [1.0.4](https://github.com/iblai/crm/compare/v1.0.3...v1.0.4) (2026-10-06)

### Documentation

* point the README intro video at the new five-minute walkthrough ([f8f6caa](https://github.com/iblai/crm/commit/f8f6caa2f458ff55b3830d9f149a4a0d1809a178))

## [1.0.3](https://github.com/iblai/crm/compare/v1.0.2...v1.0.3) (2026-10-06)

### Build

* **deps-dev:** bump @types/node from 22.20.4 to 26.6.3 ([7d4bdca](https://github.com/iblai/crm/commit/7d4bdca917f466ca2ea2159669549c2f11457f70))

## [1.0.2](https://github.com/iblai/crm/compare/v1.0.1...v1.0.2) (2026-10-06)

### Build

* **deps:** bump tauri-plugin-deep-link in /src-tauri ([ba6ff0a](https://github.com/iblai/crm/commit/ba6ff0aa8ebdfca6696309272c384eebba670dc0))

## [1.0.1](https://github.com/iblai/crm/compare/v1.0.0...v1.0.1) (2026-10-06)

### Build

* **deps-dev:** bump dotenv from 17.4.2 to 18.0.4 ([7927475](https://github.com/iblai/crm/commit/7927475509b155a53117d11b61f65d915a1d9a09))
* **deps:** bump tauri-plugin-opener from 2.5.5 to 2.6.0 in /src-tauri ([810df42](https://github.com/iblai/crm/commit/810df42a3f6ad637b0dd9f9f90ea4075d133fb68))

## 1.0.0 — 2026-10-07

- First public release; from here every push to main is released by release-it from the commit subjects.
- Toolchain: Next.js 16.3, TypeScript 7 (the native compiler is the `typescript` dependency; `next build` type-checks through its CLI), pnpm 12, oxlint 1.86, oxfmt 0.71 replacing prettier (Tailwind class sorting included). Node 22+.
- Shell: the SDK's `SidebarProvider → PlatformSidebar + SidebarInset` and footer cluster replace the local shadcn sidebar copy; the SDK `Spinner` everywhere; the brand tokens from `iblai-styles.css` are no longer overridden by shadcn's neutral defaults.
- i18n: every string goes through next-intl — English, Spanish, French and Chinese (`messages/{en,es,fr,zh}.json`, `pnpm i18n:check` keeps them in sync); the language of record is the profile’s (`public_metadata.language`, the OS pattern): applied on load, changed from the top bar or the Profile tab, and written to the shared `openedx-language-preference` cookie; dates and amounts format in the active locale.
- Server search on People, Organizations, Deals and Tags, and on every person / organization picker (no more first-100 lists); a server-side ⌘K across people, organizations and deals; merged people hidden by default.
- Home dashboard from `/overview/` with a period picker; the kanban from `/deals/board/` with per-stage totals and stale badges.
- Organizations get a timeline (activities attach to an organization), favorites star people / organizations / deals into the sidebar, saved views on People, Organizations and Deals (filters and sorts; columns on People and Deals; table or board on Deals), a History tab with field-level changes on people, organizations and deals, and one-call stage reordering in Settings.
- Message keys are type-checked against `messages/en.json` (`global.d.ts`), so a missing translation fails `pnpm typecheck`.
- Deal cards and tables read `person_name` / `organization_name` from the DM and the people table `organization_name` (no first-100 lookups); the star asks `/favorites/?person=` instead of scanning; Settings opens to CRM Managers by role; lists, the board, history and pickers show the DM's error instead of an empty state; the default pipeline can be changed (one default at a time); saved-view filters only offer what the DM filters; copy follows what the DM does on delete, merge and link.
- CI: `pnpm lint` under a warning budget, `pnpm test:coverage` with an 85 % line gate on the pure `lib/` modules, the i18n check refusing “tenant” / “company” wording and ASCII apostrophes, `checkout`, `setup-node` and `pnpm/action-setup` on their Node 24 majors, every action pinned to a commit; release builds run without caches.
- Requires ibl-dm-pro 4.416.0 (`ibl-dm-crm-app` 1.3.0).

## 0.1.0 — 2026-09-21

Initial release of ibl.ai/crm.

- Multi-organization ibl.ai SSO (`/platform/<org>`), organization switcher, admin mode
- People, organizations, deals (kanban + table), activities, tags
- Pipelines, stages and lead sources settings; the four seeded CRM roles via the SDK Management surface
- Home dashboard, ⌘K search, notifications
- Tauri 2 shell for macOS, Windows, Linux, iOS and Android; release workflows
