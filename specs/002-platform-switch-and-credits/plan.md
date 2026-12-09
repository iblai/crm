# Implementation Plan: Platform switch and credit exhaustion on the latest SDK

**Branch**: `002-platform-switch-and-credits` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-platform-switch-and-credits/spec.md`

## Summary

Audit the CRM's platform switch against the SDK's current chooser and close its gaps (the platform
row's settings gate, journey proof of the return), keep a busy tab in place after a switch made
elsewhere (a notice with Go, following once idle, writes refused), and add what the app shows when
credits run out: one handler for every refusal, the SDK's decision per person, and for an admin in
either mode the plan picker in change mode over the page. The CRM's existing house plan picker
stays the page's only one and records why it opened: the CRM's free checkout for trial-gated
actions, the SDK's four plans for a refusal, change mode for an admin. No SDK pin change
(research R1), no new route; three new English strings for the switched-tab notice.

## Technical Context

**Language/Version**: TypeScript 5, Next.js App Router (the repo's pinned `next`)

**Primary Dependencies**: `@iblai/iblai-js` 3.6.0 exact (web-utils 3.2.0, web-containers 2.6.0,
data-layer 2.4.0), Redux Toolkit, sonner, next-intl

**Storage**: none added; the session's keys in `localStorage` as today

**Testing**: Vitest (`pnpm test:coverage`, ≥ 95 % lines per touched file), Playwright journeys
against `pnpm build && pnpm start` on a throwaway platform

**Target Platform**: web (desktop Chrome and a 390 px phone), the Tauri desktop shell

**Project Type**: web application on the ibl.ai SDK, no backend of its own

**Performance Goals**: the switch lands within 5 s of the chooser closing (SC-002)

**Constraints**: constitution 2.6.0; English only, three new catalog keys under `shell`

**Scale/Scope**: about twenty source files touched (the busy-tab registration reaches each
editing dialog), one new journey with 16 checkpoints

### Endpoints used (all in production, Principle II)

| Endpoint                                                           | Through                             | For                      |
| ------------------------------------------------------------------ | ----------------------------------- | ------------------------ |
| `GET /dm/api/billing/account/?platform_key=`                       | `useGetAccountBillingInfoQuery`     | the admin's current plan |
| `GET /dm/api/service/platforms/{org}/stripe/pricing-page-session/` | `UpgradePackageModal` (SDK)         | the plans                |
| `POST …/stripe/plans/change/`                                      | `UpgradePackageModal` (SDK)         | a plan change            |
| `GET …/stripe/checkout/redirect/credits-free-plan/`                | the CRM's `checkoutUrl` (unchanged) | the trial's Free plan    |
| the sign-in app's `/me?action=switch-tenant` and `/login/complete` | `openTenantSwitcher` (SDK)          | the chooser              |

Sample answers added: none. On the community platform the sample never sends a request, so no
refusal for credits can come from it; trial-gated actions keep opening the picker.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                  | Check                                                                                                                                                                                     | Pre  | Post |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---- |
| I. Looks like the OS       | SDK `UpgradePackageModal`, `ContactAdminModal`, `AppleRestrictionModal`, `UserProfileDropdown` used as shipped; the handler is the base skill's asset, adapted to the CRM's single picker | Pass | Pass |
| I. Recede                  | the switched-tab notice sits in the shell's existing notice line in its quiet style; the credits screens are the SDK's, opened only on a refusal                                          | Pass | Pass |
| II. Existing endpoints     | the table above; no DM change; no CRM route                                                                                                                                               | Pass | Pass |
| II. Community sample       | sample unchanged; trial-gated writes keep opening the picker                                                                                                                              | Pass | Pass |
| III. Fail loudly           | a refusal shows the toast and one screen; the CRM's own 402 drops its generic toast (R5) so it never reads as a failed save; nothing faked                                                | Pass | Pass |
| III. One rule everywhere   | one helper and one handler for SDK and CRM refusals (R5); a held tab refuses every request in one place, `baseQuery` (R9)                                                                 | Pass | Pass |
| III. Never fake            | a held tab's write is refused where the user acted, never sent and never reported as saved (FR-007)                                                                                       | Pass | Pass |
| IV. Privacy and roles      | the platform row opens settings only for admin + Admin mode (R3); tokens untouched; no customer data in the event                                                                         | Pass | Pass |
| V. One vocabulary          | the notice's three strings are keys in `messages/en.json`, "platform" not "tenant", typographic `’`; the SDK's words listed under Waiting (FR-017)                                        | Pass | Pass |
| VI. Proven end to end      | journey 20 on a production build; gates; coverage; SDK pin unchanged (R1)                                                                                                                 | Pass | Pass |
| VII. One pattern           | no record type touched                                                                                                                                                                    | n/a  | n/a  |
| Workflow: paired checkouts | none needed: the SDK and the sign-in app already ship what is used                                                                                                                        | Pass | Pass |

No violation; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-platform-switch-and-credits/
├── spec.md
├── plan.md
├── research.md
├── quickstart.md
├── contracts/
│   └── credits-and-switch.md
├── checklists/requirements.md
└── tasks.md
```

No `data-model.md`: the feature stores nothing; the billing state is the platform's, read
through the SDK.

### Source Code (repository root)

```text
app/platform/[tenantKey]/layout.tsx             # mount CreditsConfig + handler in both branches; the switched-tab notice
components/house/credits-config.tsx             # new: SubscriptionConfigProvider (stripeEnabled, openBillingTab)
components/house/credit-exhaustion-handler.tsx  # new: notices + creditsexhausted listener; sets the picker's cause
components/house/upgrade-modal.tsx              # renders per cause (gate / credits / billing); mainPlatformKey from the SDK
components/house/credit-badge.tsx               # stripeEnabled from config, mainPlatformKey from the SDK
components/crm/user-menu.tsx                    # platform row gate
components/crm/account-sheet.tsx                # mainPlatformKey from the SDK
components/crm/switched-tab-notice.tsx          # new: "You switched to {platform} in another tab." + Go
components/crm/inline-field.tsx, create/edit dialogs  # register unsaved edits
hooks/use-follow-tenant-switch.ts               # idle → follow; busy → pending switch, follow when idle
hooks/use-tab-busy.ts                           # new: registered edits + pending CRM requests
store/plan-picker.ts                            # new: planPicker.cause slice
store/iblai-store.ts                            # appleRestriction and planPicker slices
lib/iblai/credits.ts                            # new: reportCreditsExhausted
lib/iblai/config.ts                             # stripeEnabled()
lib/crm/api.ts                                  # 402 → reportCreditsExhausted; SWITCHED refusal while a switch is pending
lib/crm/errors.ts                               # failureText: 402 → null; SWITCHED → the write refusal
providers/iblai-providers.tsx                   # the data layer's 402 handler
messages/en.json                                # shell.switchedNotice, shell.switchedGo, shell.switchedWriteRefused
__tests__/…                                     # unit tests beside each
e2e/journeys/20-platform-switch-and-credits.spec.ts, e2e/coverage.json, e2e/COVERAGE.md
specs/001-bootstrap-crm/spec.md                 # FR-014, FR-021, FR-104 cross-references (spec text only)
```

**Structure Decision**: the existing single Next.js app; the new files sit beside the house
journeys' components they extend.

## Decisions and the open question

| Item                             | Status                                                                                 | Tasks                                  |
| -------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------- |
| Organizations entry              | answered 2026-12-09: everyone (the SDK's default); spec 001 FR-021 amended             | T037, T034 (psw-01)                    |
| Add credits for an admin         | answered 2026-12-09: offered in both modes; User mode turns Admin mode on first        | T017, T020, T022, T035                 |
| Other tabs after a switch        | answered 2026-12-09: idle follows at once; busy stays with a notice, follows when idle | T013–T016, T034                        |
| Refusal for a trial user         | answered 2026-12-09: the SDK's four plans; the gate keeps the CRM's free checkout      | T017, T021, T022, T028, T036           |
| FR-018 macOS/iOS in-app purchase | open; planned default: no shell change, the notice shows                               | T032 only if "same screens as the web" |

## Complexity Tracking

None.
