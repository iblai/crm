# Research: Platform switch and credit exhaustion on the latest SDK

Every decision below was checked against code on 2026-12-09: the CRM at `67e2da9` (main, clean),
the installed SDK (`@iblai/iblai-js` 3.6.0 → web-utils 3.2.0, web-containers 2.6.0,
data-layer 2.4.0, under `node_modules/.pnpm`), the SDK's `origin/main` at `c2cc4b531`
(iblai-js 4.2.1), the DM at `dm/v2@6f83450c0`, and the base repo's
`iblai-vibe-credit-exhaustion` and `iblai-vibe-house-journeys` skills at `dced8838`.

## R1. The SDK pin stays at 3.6.0

- **Decision**: No pin change in this feature.
- **Rationale**: Every piece is already installed. web-utils 3.2.0 `openTenantSwitcher` has the
  named-tab, Tauri-in-place and iframe `{ tenantSwitch: true, chooserUrl }` paths;
  `use402ErrorCheck` has the Apple, admin (`openBillingTab` from `SubscriptionConfigProvider`),
  trial / pricing-table / advertising and contact-admin branches, plus the embed hand-off.
  web-containers 2.6.0 `UpgradePackageModal` takes `currentPlanKey`, `onPlanChanged`,
  `onAddCredits` and `checkoutUrl`; `UserProfileDropdown` takes `showOrganizationsLink`,
  `onOrganizationsClick`, `enableRbac` and `rbacPermissions`; `PlatformAccountTab` includes
  `billing`. Between 2.6.0 and 3.2.1 web-containers changed Cowork, certificates, benchmarks, the
  Drive picker and dropped deprecated `AgentDatasetsTab` props (3.0.0); web-utils 3.2.0 → 3.3.0
  is a loader rename. None touches this feature. The constitution makes an SDK upgrade a change
  of its own that re-runs every journey (Principle VI).
- **Alternatives**: bump to 4.2.1 here — rejected: it mixes an upgrade's journey debt with this
  feature's, against Principle VI.

## R2. The switch: what exists and what is missing

- **Exists**: `components/crm/user-menu.tsx` passes `onOrganizationsClick={() =>
openOrganizationChooser(tenantKey)}`; `lib/iblai/auth-utils.ts#openOrganizationChooser`
  records `crm_switch_from` and calls the SDK's `openTenantSwitcher({ authUrl, tenant, popup:
true })`. The chooser's `/login/complete` sends the opener (this tab) to
  `/sso-login-complete`; `lib/iblai/sso-redirect.ts#resolveSsoRedirectPath` resets a
  `/platform/<other>` path to `/`, which resolves the new session's platform.
  `hooks/use-follow-tenant-switch.ts` moves other tabs on a `storage` event for `dm_token`
  (commits e40b200, fa41be5), with a unit test (`__tests__/hooks/use-follow-tenant-switch.test.tsx`)
  but no journey. nav-10 proves the chooser's tab opens and this tab stays.
- **Gap 1 (FR-003)**: `showTenantSwitcher={tenants.length > 1}` gates the platform _row_, not
  the Organizations entry. `showOrganizationsLink` defaults to true whenever `authURL` is set,
  so Organizations already shows for every user, while spec 001 FR-021 says "more than one
  platform". The SDK's own comment (`user-profile-dropdown/index.tsx`, `renderOrganizationsLink`)
  says the entry is deliberately not gated on the known platforms. The maintainer chose the SDK's
  default (2026-12-09): no code change; spec 001 FR-021 is amended (T037).
- **Gap 2 (FR-004)**: the row opens Organization settings when
  `canOpenOrganizationSettings` is true: not `main`, and `is_admin` on the current platform or
  `checkRbacPermission(rbacPermissions, …, enableRbac)`. The CRM passes neither, and
  `checkRbacPermission` returns true when `enableRbac` is false, so any member of a non-`main`
  platform with a second platform gets a row that opens the settings dialog. It also ignores
  Admin mode.
- **Gap 3**: SDK #2285 (merged 2026-11-25, `41e9385fa`, shipped in the sign-in app from
  `auth-v2.11.8`) is a sign-in-app change, not a package: a sign-in for a `tenant=` the session is
  not on now switches. FR-014 of spec 001 relies on it; no checkpoint proves it (psw-04).
- **Gap 4 (FR-006, FR-007)**: `use-follow-tenant-switch.ts` calls `window.location.assign` on
  the first `dm_token` event, whatever the tab holds, and `lib/crm/api.ts#baseQuery`'s stale-tab
  guard (`tenantMismatch`) sets `window.location.href = "/"` on the next request. Both throw away
  an edit not yet saved. The maintainer chose (2026-12-09) to hold a busy tab; R9 is the design.
- **Alternatives**: SDK's `useTenantSwitchSync` (BroadcastChannel) — rejected: it follows
  `handleTenantSwitch`'s broadcast, not the chooser's finished sign-in, which is what FR-002 asks.

## R3. The platform row's gate

- **Decision**: In `user-menu.tsx`, hand the dropdown `enableRbac` with an empty permission map
  and the current platform's `is_admin` set to `isAdmin && adminMode` (the list is already
  mapped there for unnamed platforms). The row then opens settings only for a live admin.
- **Rationale**: FR-004 and spec 001 FR-021 (Account for admins in Admin mode); Principle IV
  (admin surfaces need admin and Admin mode). The maintainer decided on 2026-12-01 that this
  rebuild changes neither the DM nor the SDK, so the gate is the host's props.
- **Alternatives**: `showTenantSwitcher={liveAdmin && …}` — rejected: members lose the
  platform's name in the menu. An SDK prop for the row — rejected for now (no SDK change).
- **Risk**: the masked `is_admin` reaches only the dropdown; the QA pass checks the menu shows no
  other change for an admin in User mode.

## R4. One handler, one plan picker, and why it opened

- **Decision**: Keep `components/house/upgrade-modal.tsx` as the page's only
  `UpgradePackageModal` (it already reads `state.subscription.openPricingModal`, the flag
  `use402ErrorCheck` sets for its plan-choice branch). Add
  `components/house/credit-exhaustion-handler.tsx` for the rest of the base skill's asset:
  `ContactAdminModal`, `AppleRestrictionModal` and the `creditsexhausted` listener with its
  1-second repeat window. Add `components/house/credits-config.tsx`: `SubscriptionConfigProvider`
  with `stripeEnabled` and `openBillingTab`.
- **The cause beside the flag**: a CRM-owned store slice, `planPicker: { cause }`
  (`store/plan-picker.ts`), with `cause` one of `"gate"` (the default), `"credits"` and
  `"billing"`. The three trial-gated sites (`components/crm/app-sidebar.tsx`,
  `components/house/sample-notice.tsx`, `lib/crm/api.ts`'s sample write) keep dispatching
  `setOpenPricingModal(true)` alone, so they open as `"gate"`. The handler sets `"credits"` before
  calling `handle402Error` and resets it to `"gate"` if the call did not open the picker (an admin,
  a contact-admin or Apple outcome). `openBillingTab` sets `"billing"`. Closing the picker resets
  it to `"gate"`. A slice rather than React context because `lib/crm/api.ts` opens the picker from
  outside React and must leave the cause as it is.
- **What the picker renders per cause**:
  - `"gate"`: today's props: `checkoutUrl` = the CRM's free checkout (spec 001 FR-104).
  - `"credits"`: no `checkoutUrl` and no `currentPlanKey`: the SDK's four-card "Choose Your Plan",
    `mainPlatformKey` from `useSubscriptionConfig()`, `redirectUrl` = `loginReturnUrl(…)`.
  - `"billing"`: change mode: `currentPlanKey` = `null` when
    `billing.free_trial && billing.platform_key === mainTenantKey`, else `billing.plan_key`
    (`useGetAccountBillingInfoQuery({ platform_key })`, skipped for other causes);
    `onPlanChanged` refetches it; `onAddCredits` (shell only) closes the picker, calls
    `setAdminMode(true)` when Admin mode is off, then `openTab("billing")`.
- **openBillingTab**: with billing on, set `"billing"` and dispatch `setOpenPricingModal(true)`;
  with billing off, in the shell, `setAdminMode(true)` if needed then `openTab("billing")`; on
  onboarding, nothing beyond the SDK's toast.
- **Placement**: the shell branch of `app/platform/[tenantKey]/layout.tsx` mounts
  `CreditsConfig` inside `AdminModeProvider` and `AccountSheetProvider` (it needs `setAdminMode`
  and `openTab`) and around the top bar, sidebar and page, with the picker and the handler inside
  it. The onboarding branch has neither: there `onAddCredits` is not passed, and the picker hides
  Add One-Time Credits.
- **Rationale**: the base skill's "one place to render" rule (two `UpgradePackageModal`s on one
  flag open twice), and the maintainer's 2026-12-09 answers: the SDK's four plans for a refusal,
  the CRM's free checkout for the gate, and Add One-Time Credits for an admin in either mode.
- **Alternatives**: copy the base asset whole — rejected: a second picker. A second picker for
  refusals — rejected: both read one flag. Infer the cause from the session (trial user → gate) —
  rejected: a trial user reaches the picker both ways. Navigate the admin to Billing (the base
  skill's current text) — rejected: the popup in place is the decision.

## R5. Where refusals enter

- **Decision**: One helper, `lib/iblai/credits.ts#reportCreditsExhausted(body)`, ignores item
  paywall bodies (`has_access`, `item_type` or `pricing`) and dispatches the
  `creditsexhausted` DOM event with `{ type: "credits.exhausted", ...body }`. Two callers: the
  data layer's 402 handler in `providers/iblai-providers.tsx` (the map that already holds 401),
  and `lib/crm/api.ts#baseQuery` on `originalStatus`/`status` 402. `lib/crm/errors.ts#failureText`
  returns `null` for 402, as it does for the sample, so the call site adds no second toast.
- **Rationale**: FR-010 (one rule, Principle III); the DM's CRM app has no credit check
  (`rg -c 'credit|402' web/ibl-dm-core-apps/ibl-dm-crm-app/crm` finds nothing at
  `6f83450c0`), so today only SDK screens can be refused, but the CRM's own path costs one branch.
  The base skill notes the data layer reports one REST 402 twice; the 1-second window absorbs it.
- **Alternatives**: call `handle402Error` directly from the base query — rejected: the hook
  lives in React; the event is the entry the embed hand-off already uses.

## R6. The main platform for billing

- **Decision**: The picker, the credit badge, the account sheet and the profile menu take
  `mainPlatformKey` from `useSubscriptionConfig().mainTenantKey` (not passed to the provider, so
  the SDK's `main`). The community sample and `decideEntry` keep `config.mainTenantKey()`.
- **Rationale**: the base skill: with an app key in that slot Change Plan is refused (404) and
  the badge and trial gate misfire. On the hosted platform both are `main` (`.env.example`), so
  nothing visible changes.

## R7. Billing switch and the Apple branch

- **Decision**: `config.stripeEnabled()` (`NEXT_PUBLIC_STRIPE_ENABLED`, default `true`) feeds
  both the provider and `credit-badge.tsx`, which hard-codes `true` today. The store gains
  `appleRestriction: appleRestrictionReducer`; without it `setOpenAppleRestrictionModal` changes
  nothing and the macOS app would show a toast and no screen.
- **FR-018 default**: no shell change. `useOS` reports an Apple device only inside Tauri on macOS
  or iOS, and `isInAppPurchaseAllowed` invokes `allow_in_app_purchase`, which
  `src-tauri/src/lib.rs` does not register (`generate_handler![open_external_url]`), so the
  answer is false and the macOS app shows the in-app-purchase notice. If the maintainer picks
  "same screens as the web", task T032 adds that command to the shell. Still open.

## R8. Proof without spending credits

- **Decision**: Journey 20 signals refusals by dispatching `creditsexhausted` on `document` from
  the page (the base skill's K10/M6/M7 pattern), the same entry R5's callers use; the admin's
  change mode is proven against the throwaway platform's real billing info. A real refusal from a
  platform with no credits is a QA-pass step by hand.
- **Rationale**: Principle VI (journeys on a throwaway platform, nothing spent); the CRM's own
  routes cannot be made to answer 402.

## R9. A busy tab after a switch

- **Decision**: `hooks/use-follow-tenant-switch.ts` keeps its trigger (a `dm_token` `storage`
  event with `localStorage.tenant` naming another platform) and gains a busy check. Idle → follow
  at once, as today. Busy → set a pending switch (the new platform's key and name, read from the
  stored `tenants`) and follow when busy turns false. A new `hooks/use-tab-busy.ts` holds the busy
  state: a count of registered edits plus the CRM API's pending mutations and queries
  (`crmApi` state, `status === "pending"`). Edits register through `useRegisterEdit(dirty)`, called
  by the shared editing surfaces: `components/crm/inline-field.tsx` and each create/edit dialog
  (T013 enumerates them with `rg -l '<Dialog' components/crm`).
- **The notice**: `components/crm/switched-tab-notice.tsx`, rendered in the shell's notice line
  where `SampleNotice` sits (same quiet style, Principle I), with the text and a Go link to
  `tenantHref(key)`; three keys under `shell` in `messages/en.json`.
- **Refusing requests (FR-007)**: while a switch is pending, `lib/crm/api.ts#baseQuery` returns a
  `"SWITCHED"` error before the stale-tab guard, without navigating; `failureText` maps it to the
  write refusal for writes and to the read fallback for reads. The guard's redirect stays for a tab
  with no pending switch (a stale tab spec 001 already handles).
- **Rationale**: the maintainer's answer (2026-12-09); Principle III (a write never fakes success,
  one rule from every place).
- **Alternatives**: `beforeunload`-style prompt — rejected: the tab is not unloading, and a dialog
  would compete for attention. Follow and drop the edit (today) — rejected by the answer.
- **Risk**: "unsaved" depends on each surface registering; a surface missed in T013 follows at
  once and loses its edit. The QA pass probes each dialog.
