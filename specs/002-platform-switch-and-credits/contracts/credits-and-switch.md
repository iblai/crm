# Contract: credits and the platform switch

The interfaces this feature relies on or exposes inside the page. Verified on the installed
`@iblai/iblai-js` 3.6.0 (web-utils 3.2.0, web-containers 2.6.0) unless marked.

## 1. A refusal for credits (from the platform)

HTTP 402 with a JSON body:

```json
{
  "error": "…",
  "message": "…",
  "pricing_table": { "pricing_table_id": "…", "publishable_key": "…", "client_reference_id": "…" }
}
```

`pricing_table` is present only for the account owner on a free trial. An item paywall's 402
carries `has_access`, `item_type` or `pricing` instead and is not a credits refusal.

## 2. `creditsexhausted` (DOM event on `document`)

The single entry into the handler, used by the data layer's 402 handler, the CRM's base query,
an embedded `<agent-ai handlecreditexhaustion>` and the journeys.

```ts
document.dispatchEvent(
  new CustomEvent("creditsexhausted", {
    detail: { type: "credits.exhausted", error?: string, message?: string, pricing_table?: object },
  }),
);
```

- The handler ignores an event with no object `detail`.
- Two events within 1000 ms are one refusal: the second is dropped.
- The handler calls `use402ErrorCheck().handle402Error({ error, message, pricing_table })`.

## 3. `handle402Error` outcomes (SDK, web-utils 3.2.0)

| Condition, in order                                     | Toast                                                                 | Then                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------- |
| framed with host hand-off                               | as below                                                              | posts `credits.exhausted` to the host        |
| Tauri on macOS/iOS and `allow_in_app_purchase` not true | as below                                                              | `appleRestriction.openAppleRestrictionModal` |
| admin of the current platform                           | "You've run out of credits. Add credits to continue."                 | `SubscriptionConfig.openBillingTab()`        |
| not admin, and pricing table or free trial              | "You've run out of your free trial credits. Pick a plan to continue." | `subscription.openPricingModal`              |
| not admin, advertising platform                         | "Your organization has run out of credits. Pick a plan to continue."  | `subscription.openPricingModal`              |
| anyone else                                             | "Your organization has run out of credits."                           | `subscription.openContactAdminModal`         |

## 4. The CRM's `openBillingTab`

Called by the SDK for an admin of the current platform, in Admin mode or in User mode.

| Billing (`stripeEnabled`) | Shell or onboarding | Result                                                                                                            |
| ------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| on                        | shell               | cause `"billing"`; picker in change mode; Add One-Time Credits → Admin mode on if off → account dialog on Billing |
| on                        | onboarding          | cause `"billing"`; picker in change mode, no Add One-Time Credits                                                 |
| off                       | shell               | Admin mode on if off → account dialog on Billing                                                                  |
| off                       | onboarding          | nothing more than the toast                                                                                       |

Change mode: `currentPlanKey = billing.free_trial && billing.platform_key === mainTenantKey ? null
: billing.plan_key`, from `useGetAccountBillingInfoQuery({ platform_key: tenantKey })`;
`onPlanChanged` refetches it. `mainPlatformKey` is `useSubscriptionConfig().mainTenantKey`;
`redirectUrl` is `loginReturnUrl(config.appUrl(), config.iblPlatform())`.

## 4a. Why the picker opened (CRM store slice `planPicker`)

`state.planPicker.cause`: `"gate"` (default) | `"credits"` | `"billing"`, read only while
`state.subscription.openPricingModal` is true.

| Set by                                                               | Cause       | The picker shows                                            |
| -------------------------------------------------------------------- | ----------- | ----------------------------------------------------------- |
| sidebar admin cluster, sample notice, sample write (flag only)       | `"gate"`    | `checkoutUrl` = the CRM's free checkout                     |
| the handler, before `handle402Error`; reset to `"gate"` if no picker | `"credits"` | the SDK's four plans: no `checkoutUrl`, no `currentPlanKey` |
| `openBillingTab`                                                     | `"billing"` | change mode (§4)                                            |

Closing the picker sets `"gate"`.

## 5. The chooser (SDK)

`openTenantSwitcher({ authUrl, tenant, popup: true })` opens
`<authUrl>/me?action=switch-tenant&redirect-to=<origin>&tenant=<key>&popup=1` in the named window
(focused on a second click); in Tauri it navigates in place; framed, it posts
`{ tenantSwitch: true, chooserUrl }` to the parent. The sign-in app's `/login/complete` sets
`window.opener.location.href` to the app's `/sso-login-complete?data=…` and closes itself.

## 6. Following in other tabs (CRM)

Trigger, unchanged: a `storage` event whose key is `dm_token` with a new value, while
`localStorage.tenant` names a platform other than the route's.

- Idle tab (no registered edit, no pending `crmApi` request): `window.location.assign(tenantHref(tenant))`.
- Busy tab: a pending switch `{ key, name }`; the shell's notice line shows
  `shell.switchedNotice` ("You switched to {platform} in another tab.") and `shell.switchedGo`
  ("Go", a link to `tenantHref(key)`); the tab follows when busy turns false. A later event naming
  the route's own platform clears the pending switch.
- While a switch is pending, `baseQuery` returns `{ status: "SWITCHED" }` for every request and
  sends nothing; `failureText` maps it to `shell.switchedWriteRefused` ("This change wasn’t saved:
  you switched to {platform} in another tab.") for writes and to the caller's fallback for reads.
