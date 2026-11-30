# Contract: the app's routes

The address is part of the product: the platform is in it, links are shared, and deep links open
dialogs. This contract fixes every route, its parameters and who may reach it. The checkpoints
that exercise each route are in the spec's route inventory.

## Public routes (no session needed)

| Route                   | Parameters                                                                                   | Behaviour                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/sso-login-complete`   | `data` (JSON payload from the sign-in app), `redirect-path` (optional, plain same-site path) | stores the session, opens the saved path or home; a missing or broken payload → `/error/400`; a malformed path or one for another platform → `/` |
| `/mobile-sso-login`     | as above                                                                                     | the native apps' landing; same rules                                                                                                             |
| `/error/[code]`         | `code`                                                                                       | 400 and 403 offer Sign in again and Go home, 404 offers Go home, anything else gets the generic title                                            |
| `/join`                 | —                                                                                            | the create-your-platform notice: Sign out, Create your platform                                                                                  |
| `/api/auth-redirect`    | `to`                                                                                         | redirects only when `to` is on the sign-in app's origin; otherwise 400 `{"error": "Invalid redirect URL"}`                                       |
| `/manifest.webmanifest` | —                                                                                            | the web app manifest (FR-026)                                                                                                                    |

## Private routes (sign-in first)

| Route                         | Parameters                            | Who                                     | Notes                                                                            |
| ----------------------------- | ------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------- |
| `/`                           | —                                     | signed-in users                         | goes to `/platform/<key>` of the user's platform (FR-013)                        |
| `/platform/[tenantKey]`       | —                                     | members, admins; others get the preview | Home; on `main`, the sample                                                      |
| `…/people`                    | `new=1`                               | members, admins                         | People list; `new=1` opens New person then leaves the address                    |
| `…/people/[id]`               | —                                     | members, admins                         | person record; an unknown id shows not found                                     |
| `…/organizations`             | `new=1`                               | members, admins                         | Organizations list                                                               |
| `…/organizations/[id]`        | —                                     | members, admins                         | organization record                                                              |
| `…/deals`                     | `new=1`, `person`, `organization`     | members, admins                         | board or table; `new=1` opens New deal, prefilled from `person` / `organization` |
| `…/deals/[id]`                | —                                     | members, admins                         | deal record; a non-numeric or unknown id shows "Deal not found"                  |
| `…/activities`                | `new=1`                               | members, admins                         | schedule; `new=1` opens New activity                                             |
| `…/tags`                      | —                                     | members, admins                         | tags                                                                             |
| `…/settings`                  | `tab=sources\|about` (else Pipelines) | admins in Admin mode, CRM Managers      | others are sent home with the reason                                             |
| `…/notifications/[[...id]]`   | optional notification id              | everyone signed in                      | the inbox, opened at that notification                                           |
| `…/onboarding/[[...agentId]]` | optional agent id, `flow=admin\|user` | first-run admins and members            | the onboarding wizard                                                            |
| any other path                | —                                     | —                                       | the not-found notice, outside the shell                                          |

`[tenantKey]` is the platform's key. A key the user does not belong to renders the platform
preview without the shell (FR-102). A key different from the session's platform re-enters sign-in
for it (FR-014).

## Sign-in hand-off (outbound)

| To                                    | Built as                                                                                                                     | Returns to                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| sign-in                               | `<auth>/login?app=crm&redirect-to=<origin>[&tenant=<key>]` through `/api/auth-redirect`                                      | `/sso-login-complete` (web) or the native scheme (apps) |
| platform chooser                      | `<auth>/me?action=switch-tenant&popup=1&tenant=<key>&redirect-to=<origin>`, in a new tab                                     | `/sso-login-complete` on the chosen platform            |
| join a platform                       | the sign-in app's join for `<key>`, with the current address as return                                                       | the previewed platform                                  |
| free plan (register, `/join`)         | the platform's free-plan checkout; success via `<auth>/login?app=crm&redirect-to=<appUrl>`, cancel via the same with `/join` | the new platform, or `/join`                            |
| free plan (preview, upgrade, credits) | the same checkout; success and cancel via `<auth>/login?app=crm&redirect-to=<appUrl>`                                        | the app                                                 |
