# Quickstart: proving the platform switch and credit exhaustion

What to run, in order, to call this feature done (constitution Principle VI). The contracts are
in [contracts/credits-and-switch.md](contracts/credits-and-switch.md).

## 1. Gates

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm copy:check && pnpm test:coverage && pnpm build
```

Every touched file ≥ 95 % lines. `pnpm lint` may be rewritten by the workspace hook; run the
script's own command through `rtk proxy` when it prints `JSON parse failed`.

## 2. Accounts

The throwaway platform's admin, a member of it (CRM User) who also belongs to a second platform,
and a community visitor (only `main`), created by the repo's account script (`e2e/README.md`).
The admin's platform must be on a plan, so change mode has a current plan to mark.

## 3. Journey 20

```bash
pnpm build && pnpm start   # in one terminal
pnpm test:e2e -- e2e/journeys/20-platform-switch-and-credits.spec.ts
```

Expected:

| Checkpoint | Actor             | Sees                                                                                                                                                         |
| ---------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| psw-01     | member            | Organizations opens the chooser tab; a second click focuses it                                                                                               |
| psw-02     | member            | choosing the second platform lands this tab on its Home                                                                                                      |
| psw-03     | member            | an idle second CRM tab follows after the sign-in, not before, within 5 s                                                                                     |
| psw-04     | member            | `/platform/<second>` lands on it after sign-in                                                                                                               |
| psw-05     | member, admin     | the platform row is a label for the member and the admin in User mode; Admin mode opens Organization settings (axe on it)                                    |
| psw-06     | member            | a tab mid-edit shows "You switched to {platform} in another tab." with Go; it follows once the edit is discarded; Go follows at once                         |
| psw-07     | member            | that tab's write: "This change wasn’t saved: …", and no request leaves the browser                                                                           |
| cred-01    | admin, Admin mode | toast, then "Change Your Plan" with the current plan marked                                                                                                  |
| cred-02    | admin             | after a (stubbed) plan change, the billing info is fetched again                                                                                             |
| cred-03    | admin, Admin mode | Add One-Time Credits closes the picker and opens Billing                                                                                                     |
| cred-04    | community visitor | from the sidebar: the CRM's free checkout; from a refusal: toast, then the SDK's four plans; from the sidebar again: the free checkout; one dialog each time |
| cred-05    | member            | toast, then "Your organization has run out of credits" with Contact Now                                                                                      |
| cred-06    | admin             | two events 200 ms apart: one toast, one picker                                                                                                               |
| cred-07    | admin             | a CRM request answered 402 (stubbed): the picker, no failure toast; a paywall body: nothing                                                                  |
| cred-08    | admin             | on onboarding: the picker in change mode, without Add One-Time Credits                                                                                       |
| cred-09    | admin, User mode  | the change-mode picker with Add One-Time Credits; choosing it turns Admin mode on and opens Billing                                                          |

Refusals are signalled from the page, never spent:

```js
document.dispatchEvent(
  new CustomEvent("creditsexhausted", { detail: { type: "credits.exhausted" } }),
);
```

cred-02 never changes a real plan: the journey answers the SDK's plan-change request itself
(`updated`), as auth-10 answers the $0 checkout, and checks that the billing info is asked for
again and the picker closes.

## 4. QA pass

Run `/iblai-vibe-ops-test`'s headless touch test over the shell as each actor, desktop and 390 px,
and once by hand against a platform an operator has zeroed: a real refusal from an SDK screen
shows the same screens. Record it in this feature's `qa.md`.

## 5. Desktop

`pnpm shell:smoke`; in the macOS VM a signalled refusal shows the in-app-purchase notice (FR-018
default) or the web's screens (if the maintainer chose that).
