---
description: "Tasks for the platform switch and credit exhaustion on the latest SDK"
---

# Tasks: Platform switch and credit exhaustion on the latest SDK

**Input**: Design documents from `/specs/002-platform-switch-and-credits/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[contracts/credits-and-switch.md](contracts/credits-and-switch.md), [quickstart.md](quickstart.md)

**Tests**: required. The constitution (Principle VI) asks for ≥ 95 % lines on every touched file
and a journey run before "done"; each story writes its tests first and sees them fail.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 switch, US2 out of credits, US3 one picker that knows why it opened

## Conventions for every task

- Touch only the files a task names; reuse the SDK and existing code (Workflow).
- The only new strings are the three switched-tab keys (T014); any other goes into
  `messages/en.json` and passes `pnpm copy:check`.
- Format only the files you changed (`pnpm format` on those paths).

---

## Phase 1: Setup

- [ ] T001 Confirm the baseline on `main`: `pnpm typecheck`, `pnpm test:coverage` and journeys 2 and 19 pass against `pnpm build && pnpm start` before any change; record any pre-existing failure (house-02, house-13, house-14 expected "Upgrade for free" before 3.1.0) in `specs/002-platform-switch-and-credits/qa.md` instead of fixing it here

---

## Phase 2: Foundational (blocks US2 and US3)

- [ ] T002 [P] Add `stripeEnabled()` reading `NEXT_PUBLIC_STRIPE_ENABLED` (default `true`) to `lib/iblai/config.ts`, with its case in `__tests__/config.test.ts`, and the variable to `.env.example`
- [ ] T003 [P] Add `appleRestriction: appleRestrictionReducer` (from `@iblai/iblai-js/web-utils`) to `store/iblai-store.ts`; T018 proves the slice through `makeStore()` (there is no store test today)
- [ ] T004 [P] Write `__tests__/lib/iblai/credits.test.ts`: `reportCreditsExhausted` dispatches one `creditsexhausted` event with `type: "credits.exhausted"` and the body's `error`, `message`, `pricing_table`; does nothing for a body with `has_access`, `item_type` or `pricing`; handles the data layer's `{ status, body }` shape (contract 1–2)
- [ ] T005 Implement `lib/iblai/credits.ts#reportCreditsExhausted` to pass T004 (research R5)
- [ ] T006 [P] Write `__tests__/store/plan-picker.test.ts` and create `store/plan-picker.ts`: `cause` defaults to `"gate"`, `setPickerCause` sets `"credits"` or `"billing"`, `resetPickerCause` returns to `"gate"`; register `planPicker` in `store/iblai-store.ts` (contract 4a, research R4)

**Checkpoint**: gates green; nothing visible has changed.

---

## Phase 3: User Story 1 - Switch platform from the profile menu (P1)

**Goal**: FR-001 to FR-007. **Independent test**: psw-01 to psw-07.

### Tests for User Story 1

- [ ] T007 [P] [US1] Extend `__tests__/components/crm/user-menu.test.tsx`: the dropdown gets `enableRbac` true, an empty permission map, and the current platform's `is_admin` equal to `isAdmin && adminMode` (false for a member and for an admin in User mode, true in Admin mode); other platforms' entries are unchanged; `showOrganizationsLink` is not passed (FR-003: everyone sees Organizations); `onOrganizationsClick` still calls `openOrganizationChooser(tenantKey)`
- [ ] T008 [P] [US1] Extend `__tests__/hooks/use-follow-tenant-switch.test.tsx`: idle tab follows at once on a `dm_token` event naming another platform; busy tab does not navigate, exposes a pending switch with the platform's key and name, and navigates when busy turns false; a later event naming the route's own platform clears the pending switch; an event naming the route's platform never navigates
- [ ] T009 [P] [US1] Write `__tests__/hooks/use-tab-busy.test.tsx`: busy while a registered edit is dirty or a `crmApi` request is pending; idle once both clear; `useRegisterEdit(false)` and unmount unregister
- [ ] T010 [P] [US1] Extend `__tests__/lib/crm/api.test.tsx` and `__tests__/errors.test.ts`: with a pending switch, `baseQuery` sends nothing and returns `SWITCHED` without navigating; `failureText` maps `SWITCHED` to the write refusal for writes and to the fallback for reads; with no pending switch the stale-tab guard still redirects to `/`

### Implementation for User Story 1

- [ ] T011 [US1] In `components/crm/user-menu.tsx`, map the current platform's `is_admin` to the live-admin value in the list handed to `UserProfileDropdown` and pass `enableRbac` with `{}` (research R3, FR-004); leave `showOrganizationsLink` unset (FR-003)
- [ ] T012 [US1] Verify in the installed `UserProfileDropdown` (web-containers 2.6.0, `dist/esm/components/user-profile-dropdown`) that the masked `is_admin` changes only the row's target; note the result in `research.md` R3 under Risk
- [ ] T013 [US1] Create `hooks/use-tab-busy.ts` (`useTabBusy`, `useRegisterEdit(dirty)`) and register edits in `components/crm/inline-field.tsx` and every create/edit dialog listed by `rg -l '<Dialog' components/crm` (each with a changed value counts; a saved view's draft does not), extending each touched component's test for the registration (research R9)
- [ ] T014 [US1] Add `shell.switchedNotice` ("You switched to {platform} in another tab."), `shell.switchedGo` ("Go") and `shell.switchedWriteRefused` ("This change wasn’t saved: you switched to {platform} in another tab.") to `messages/en.json`; `pnpm copy:check`
- [ ] T015 [US1] Change `hooks/use-follow-tenant-switch.ts` to the idle/busy behaviour of T008 and expose the pending switch through a small context provided where it is called (`providers/iblai-providers.tsx`); in `lib/crm/api.ts#baseQuery`, return `SWITCHED` before the stale-tab guard while a switch is pending; in `lib/crm/errors.ts#failureText`, map `SWITCHED` (contract 6, FR-007)
- [ ] T016 [US1] Create `components/crm/switched-tab-notice.tsx` in the style of `components/house/sample-notice.tsx` (the text and a Go link to `tenantHref(key)`) with `__tests__/components/crm/switched-tab-notice.test.tsx`, and render it in the notice line of `app/platform/[tenantKey]/layout.tsx` while a switch is pending (FR-006)

**Checkpoint**: unit tests green; the menu behaves per FR-003 and FR-004; a busy tab holds.

---

## Phase 4: User Story 2 - Out of credits: the one next step (P1)

**Goal**: FR-010 to FR-017. **Independent test**: cred-01 to cred-09.

### Tests for User Story 2

- [ ] T017 [P] [US2] Extend `__tests__/components/house/upgrade-modal.test.tsx` per cause (contract 4a): `"gate"` passes the CRM's `checkoutUrl`; `"credits"` passes neither `checkoutUrl` nor `currentPlanKey`; `"billing"` passes `currentPlanKey` (`billing.plan_key`, or `null` when `free_trial` and `platform_key` equals `useSubscriptionConfig().mainTenantKey`), `onPlanChanged` that refetches, and in the shell `onAddCredits` that closes the picker, calls `setAdminMode(true)` when Admin mode is off (and not when on), then `openTab("billing")`; on onboarding no `onAddCredits`; closing resets the cause; `mainPlatformKey` comes from `useSubscriptionConfig()`
- [ ] T018 [P] [US2] Write `__tests__/components/house/credit-exhaustion-handler.test.tsx`: an event sets the cause to `"credits"` and calls `handle402Error` with the frame's fields, and resets it to `"gate"` when the picker did not open; a second event within 1000 ms is dropped and one after is not; an event without an object `detail` is ignored; `ContactAdminModal` and `AppleRestrictionModal` render from their store flags and close by clearing them; the listener is removed on unmount
- [ ] T019 [P] [US2] Write `__tests__/components/house/credits-config.test.tsx`: `openBillingTab` with billing on sets `"billing"` and opens the picker; with billing off in the shell turns Admin mode on if off and calls `openTab("billing")`; on onboarding with billing off does nothing beyond the SDK's toast; no `mainTenantKey` is passed to the provider
- [ ] T020 [P] [US2] Extend `__tests__/lib/crm/api.test.tsx` and `__tests__/errors.test.ts`: a 402 from the CRM's base query calls `reportCreditsExhausted` with the body and keeps the normalised error; `failureText` returns `null` for 402; every consumer listed by `rg -l 'useFailureText|failureText' components app hooks` (`components/crm/load-error.tsx`, the pickers, the palette, `components/crm/people/crm-error.ts` among them) handles `null` on a read without an empty panel; the 401 path is unchanged
- [ ] T021 [P] [US2] Extend `__tests__/providers/iblai-providers.test.tsx` so the handler map holds `402` calling `reportCreditsExhausted`, beside `401`

### Implementation for User Story 2

- [ ] T022 [US2] Create `components/house/credits-config.tsx`: `SubscriptionConfigProvider` with `stripeEnabled: config.stripeEnabled()` and `openBillingTab` per contract 4, using `useAdminMode().setAdminMode` and `useAccountSheet().openTab` when present
- [ ] T023 [US2] Create `components/house/credit-exhaustion-handler.tsx` from the base skill's `assets/credit-exhaustion-handler.tsx`, without its `UpgradePackageModal` (the page's picker is `upgrade-modal.tsx`), setting and resetting the picker's cause around `handle402Error` (research R4)
- [ ] T024 [US2] Make `components/house/upgrade-modal.tsx` render per cause (contract 4a): `useGetAccountBillingInfoQuery({ platform_key: org }, { skip: cause !== "billing" })`; `mainPlatformKey` from `useSubscriptionConfig().mainTenantKey`; reset the cause on close
- [ ] T025 [US2] Mount in `app/platform/[tenantKey]/layout.tsx`: in the shell branch, `CreditsConfig` inside `AdminModeProvider` and `AccountSheetProvider`, around the top bar, sidebar and page, with `UpgradeModal` and `CreditExhaustionHandler` inside it; in the onboarding branch, `CreditsConfig` around both, without the account sheet
- [ ] T026 [US2] In `lib/crm/api.ts#baseQuery`, call `reportCreditsExhausted(data)` when the status or `originalStatus` is 402; in `lib/crm/errors.ts#failureText`, return `null` for 402; fix any consumer T020 shows mishandling `null`
- [ ] T027 [P] [US2] In `providers/iblai-providers.tsx`, add `402: (error) => reportCreditsExhausted(error)` to the handler map passed to `initializeDataLayer`
- [ ] T028 [P] [US2] In `components/house/credit-badge.tsx` use `config.stripeEnabled()` and `useSubscriptionConfig().mainTenantKey`; in `components/crm/account-sheet.tsx` and `components/crm/user-menu.tsx` pass `mainPlatformKey` from `useSubscriptionConfig()` (FR-014, research R6)
- [ ] T029 [US2] Confirm the credit badge reads the same billing cache the picker refetches (`CreditBalance` in web-containers 2.6.0); if it does not, record it under "Waiting on the Platform and the SDK" in `spec.md` instead of reloading the page

**Checkpoint**: unit tests green; a refusal signalled in the console shows each actor's screen.

---

## Phase 5: User Story 3 - One picker that knows why it opened (P2)

**Goal**: FR-013. **Independent test**: cred-04 with house-02.

- [ ] T030 [US3] Extend `__tests__/app/platform/[tenantKey]/layout.test.tsx`: one `UpgradePackageModal` in each branch; a gate opening after a closed `"credits"` opening shows the CRM's checkout again
- [ ] T031 [US3] Check journey 19 (`e2e/journeys/19-house.spec.ts`) house-02, house-13, house-14 and house-16 still pass: the gate keeps the CRM's free checkout; fix only what this feature broke

---

## Phase 6: Journey 20 and the spec trail

- [ ] T032 FR-018 (open marker; default: no change): only if the maintainer chooses "same screens as the web", add an `allow_in_app_purchase` command returning true to `src-tauri/src/lib.rs` and its `generate_handler!`, and prove it in the macOS VM
- [ ] T033 Create `e2e/journeys/20-platform-switch-and-credits.spec.ts` with the member who belongs to two platforms and the existing admin and community-visitor fixtures (`e2e/fixtures`); register journey 20 in `e2e/coverage.json` and `e2e/COVERAGE.md`
- [ ] T034 [US1] psw-01 to psw-07 in journey 20 (quickstart 3): the chooser's tab and focus; the return to the second platform's Home; an idle second tab that follows only after the token and within 5 s; a link to the second platform; the platform row per actor, with axe on the Organization settings dialog psw-05 opens (Principle I); a busy tab (an inline field mid-edit) showing the notice within 5 s, following within 5 s of the edit being discarded, and Go following at once; its write refused with the message and no request sent
- [ ] T035 [US2] cred-01 to cred-09 in journey 20, refusals dispatched as `creditsexhausted` from the page; cred-02 answers the plan-change request with `updated`; cred-07 answers a CRM list request with 402; cred-09 as the admin in User mode ends in Admin mode on Billing; each dialog opened runs axe (Principle I)
- [ ] T036 [US3] In journey 20, cred-04 opens the picker from the sidebar (the CRM's free checkout), then by a refusal (four plans), then from the sidebar again (free checkout), asserting one dialog each time
- [ ] T037 Update `specs/001-bootstrap-crm/spec.md`: FR-021's chooser shown to everyone, FR-014 pointing at this spec's FR-006 and FR-007, FR-104 pointing at this spec's FR-012 and FR-013, and the Waiting rows this spec adds; no other edit
- [ ] T038 Run the gates and journey 20 plus journeys 2 and 19 against `pnpm build && pnpm start` (quickstart 1–3); record the run's date, build and result in `specs/002-platform-switch-and-credits/qa.md`

---

## Phase 7: Polish & QA pass

- [ ] T039 QA pass (quickstart 4): every actor, desktop and 390 px, the platform row and Organizations, each editing dialog held by a switch (research R9 risk), one real refusal on a zeroed platform; findings in `qa.md` with ids, severity and disposition
- [ ] T040 `pnpm shell:smoke`; the macOS VM check of FR-018 (quickstart 5)
- [ ] T041 Hand what was verified to the coordinator for the knowledge base (no entry written by a subagent)

---

## Dependencies

- Phase 2 before US2 and US3; US1 is independent of Phase 2, but T015 and T026 both touch
  `lib/crm/api.ts` and `lib/crm/errors.ts`: run them in sequence.
- US1: T008 → T015; T009 → T013; T013, T014 → T015 → T016.
- US2: T006, T022 → T024 → T025; T005 → T026, T027; T023 → T025.
- Journey 20 (T033–T036) after the story it proves; T037 after T032's answer or with the default;
  T038 → T039.

## Parallel examples

- Phase 2: T002, T003, T004, T006 together.
- US1 tests T007–T010 together; US2 tests T017–T021 together.
- US1 and US2 can run side by side, except T026 and T015 (same file).

## Implementation strategy

MVP is US1 (the switch, with busy tabs held), shippable alone. US2 and US3 ship together, since the
picker's causes are one change to `upgrade-modal.tsx`. Journey 20 and the QA pass close the
feature.
