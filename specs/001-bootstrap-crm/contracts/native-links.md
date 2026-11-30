# Contract: native app links and navigation

The native apps (macOS, Windows, Linux, iOS, Android) load the deployed web app. This contract
fixes how sign-in comes back to them and which navigation they allow (spec FR-130 to FR-136).

## Identity

| Item               | Value                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| app name           | "CRM"                                                                                          |
| identifier         | `ai.ibl.crm`                                                                                   |
| loaded host        | the deployed web app (staging `https://crm.iblai.me`); one value for development and builds    |
| app link scheme    | `iblai-crm` (registered on iOS and Android; must equal the web app's configured native scheme) |
| sign-in app scheme | `iblai-mentor` (handled when the web view itself navigates to it)                              |

## Sign-in returns

| Incoming                                                                  | Accepted when                                        | Becomes                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| `iblai-crm:///sso-login-complete?…` or `iblai-crm://sso-login-complete?…` | path starts with `/sso-login` or `/mobile-sso-login` | `<app host>/sso-login-complete?…` (path and query kept) |
| `iblai-mentor:///sso-login-complete?…`                                    | same                                                 | same                                                    |
| any other scheme, `/settings`, an empty path                              | never                                                | ignored                                                 |

On mobile, a link arriving before the window exists is held and loaded once it does (cold start).
A link arriving while the app runs reuses the running app (Android: one task).

## Provider sign-in

| System         | Provider URLs (Google, Apple)                                                                                           | Other external URLs |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------- |
| iOS            | private authentication sheet, return scheme `iblai-crm`                                                                 | same sheet          |
| macOS          | private authentication sheet                                                                                            | system browser      |
| Android        | system browser                                                                                                          | system browser      |
| Windows, Linux | "Sign In" window; completes on a sign-in return, a callback on the configured sign-in host, or a return to the app host | system browser      |

## Desktop navigation guard

Allowed:

- `tauri:` and `asset:` URLs
- the app host
- a host equal to, or ending in `.` followed by, one of `iblai.app`, `iblai.org`, `stripe.com`,
  `localhost` or `127.0.0.1`. A self-hosted platform adds its own domain.

Refused:

- host-less URLs (`about:`, `data:`, `blob:`)
- look-alikes such as `notiblai.app` or `evil.example.com/?r=.iblai.app`

Any other host opens in the system browser. It is never silently dropped.

## Smoke contract

The headless smoke test builds the shell against a local stand-in site and passes only when the
seven checks in spec US17 scenario 1 hold.
