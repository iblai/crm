# Feature Specification: Bootstrap the CRM from the first CRM

**Feature Branch**: `001-bootstrap-crm`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "to bootstrap the new CRM, just refactor every single thing from the existing CRM. still, do not specify any machine specific paths. if there are some docs you need from the original project, fold the docs into specs. make sure the user's every single route / journey is specified and tested etc etc"

## Clarifications

### Session 2026-12-01

- Q: Who sees the sample CRM on the community platform (`main`)? → A: Everyone there, admins of
  `main` included, as in the first CRM since 1.7.0. Main's real CRM data is never shown in this
  app (FR-100). The constitution was amended to 1.1.0 to match.
- Q: Which languages does the CRM support? → A: English only (rei, 2026-12-01). One English
  catalog, no language choice or sync, and the SDK's components pinned to English (FR-110). The
  first CRM's Spanish, French and Chinese are dropped. The constitution was amended to 2.0.0.
- Q: Who gets Admin mode and Settings on the community platform? → A: Everyone there, over the
  sample (FR-023, FR-080, FR-101). The constitution was amended to 2.1.0 to match.
- Q: Where are the CRM's gaps listed? → A: Under
  [Waiting on the Platform and the SDK](#waiting-on-the-platform-and-the-sdk) in this spec, as
  in the SIS; there is no `TODOS.md` (constitution 2.1.1).
- Q: Who names the owners, stages, sources and pipelines in a record's History? → A: The
  platform, where it can: a sixth change to the history route would return names beside the raw
  ids, but none is made (the last answer), so History reads FR-043's fallbacks (FR-044).
- Q: Do Activities have saved views? → A: No, as in the first CRM: views are on People,
  Organizations and Deals (FR-092, Principle VII).
- Q: Do address fields, other emails and phones stop at a length? → A: No: the platform sets no
  limit on them, so the CRM sets none.
- Q: Which journeys run on a phone? → A: Journey 14; every journey runs on desktop Chrome
  (FR-121, SC-002).
- Q: What ships while a platform change is pending? → A: The feature that needs it stays out
  (constitution 2.2.0): a value the platform doesn't name yet reads "User #id", "Stage #id",
  "Source #id" or "Pipeline #id", History included; the Unscheduled section and the per-field text
  chips for people and deals are hidden; Done is ordered by last change. "Waiting on the Platform
  and the SDK" records each wait, and no change is planned (the last answer).
- Q: Where may session tokens appear? → A: Nowhere: the SDK's token log lines are muted in every
  environment until the SDK stops writing them (FR-018).
- Q: How is SC-007's three seconds measured? → A: Unthrottled, in the staging touch test.
- Q: Does the rebuild change the DM or the SDK? → A: No (rei, 2026-12-01): it uses both as they
  are in production (constitution 2.4.0). What the earlier answers left pending stays so: a name
  the platform doesn't supply reads "User #id", "Stage #id", "Source #id" or "Pipeline #id",
  History included; Activities has no Unscheduled section, people and deals have no per-field
  text chips, and Done is ordered by last change; the SDK's workarounds and its "Organizations"
  wording stay. "Waiting on the Platform and the SDK" lists each.

### Session 2026-12-02

- Q: Which controls does each CRM role see? → A: Only those its permissions on the platform allow
  (rei, 2026-12-02). A Viewer sees no control to write, but keeps the star and saved views, and a
  scripted Viewer account proves it (FR-004, FR-123, mem-09 to mem-11). On the community platform
  every control still shows, since a write there opens the upgrade path. The constitution was
  amended to 2.5.0.
- Q: Do totals convert currencies? → A: No. Stage totals and Home's money figures stay unconverted
  sums in the most common currency, as the help says, until the platform totals by currency
  (FR-051, Waiting on the Platform and the SDK).
- Q: Where does Reopen take a deal? → A: Back to the stage it left, read from its History; the
  first open stage when that stage is gone or closed (FR-056, deal-24).
- Q: Are duplicate people flagged? → A: New person notes an active person who already has the
  email typed, and still creates; merge candidates show their organization and created date
  (FR-034, FR-039).
- Q: How do QA passes fit this spec? → A: The whole-app touch test runs as a QA pass after
  implementation, recorded in [qa.md](qa.md) in the format under [QA passes](#qa-passes). Every
  finding ends with a disposition, a High one blocks done, and "checked and fine" probes are
  mapped to the checkpoints that hold them, never added as new ones (SC-011). Pass 1
  (2026-11-26) is folded in.
- Q: Where do the journeys run? → A: Locally, on a production build against the throwaway
  platform, and the run is named where the feature is announced (rei, 2026-12-02). CI runs no
  journeys: the pull-request job is gone and Actions holds no journey credentials (FR-121). The
  constitution was amended to 2.6.0.

### Session 2026-12-10

- Q: What does a session the platform has ended look like? → A: Mostly a 403 "Invalid token.",
  not a 401: the DM answers a dead token 403 on the CRM's views and its platform reads, and 401
  only on the few views that challenge first (iblai-platform#3111). So a 403 first asks one of
  those views whether the session holds. Only when it doesn't does the user sign in again, once;
  a refusal while the session holds stands as before (FR-018, R16, auth-16).
- Q: May a journey fake an expired session? → A: One may (rei, 2026-12-10): auth-16 answers the
  CRM's reads as the platform answers a session it has ended, and stops at the sign-in hand-off,
  so the saved session is never signed out. FR-123 names it as the one exception.

## User Scenarios & Testing _(mandatory)_

The new CRM reproduces every route, control, state and journey of the first CRM (iblai/crm,
release 1.9.2), changed only where this project's constitution requires it. Those changes are
listed under [Changes from the first CRM](#changes-from-the-first-crm). Everything the first CRM's
documentation said that still holds is folded into this spec. The implementation facts the plan
needs (tooling, configuration, native build steps, test infrastructure) are in
[first-crm-reference.md](first-crm-reference.md), so planning needs neither the first CRM's
repository nor its documents.

**Actors**

- **Visitor**: not signed in.
- **Admin**: an administrator of the platform in the URL. Admin mode is on by default; User mode
  shows what members see.
- **Member**: holds a CRM role on the platform (Viewer, User, Manager or Inviter). A Manager also
  changes pipelines, stages and lead sources. A Viewer reads everything and writes only their own
  stars and views; the journeys have a Viewer account (FR-123).
- **Community visitor**: anyone on the community platform (`main`).
- **Previewer**: a signed-in user who opens a platform they do not belong to.
- **Native-app user**: uses the desktop (macOS, Windows, Linux) or mobile (iOS, Android) app.

**Checkpoints.** Every acceptance scenario ends with the id of the end-to-end checkpoint that
proves it. Ids carried from the first CRM keep their id, so parity can be traced. New checkpoints
take the next free number in their journey. Each id is one test in its journey, and the journey
registry lists it (FR-122).

### Route inventory

Every route the app serves, who reaches it, and the checkpoints that exercise it. Beyond these,
every route is also checked for console errors (con-01 to con-03), accessibility (a11y-01,
a11y-05, a11y-07, a11y-08), phone fit (mob-01, mob-09) and edge alignment (nav-16).

| Route                                        | Who reaches it                                | What it is                                   | Story     | Checkpoints                                                                                         |
| -------------------------------------------- | --------------------------------------------- | -------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------- |
| `/`                                          | signed-in users; visitors are sent to sign in | picks the user's platform and opens its home | US1       | auth-01, auth-04, auth-14                                                                           |
| `/sso-login-complete`                        | the sign-in app's return                      | completes sign-in                            | US1       | auth-02, auth-03, auth-12, auth-13                                                                  |
| `/mobile-sso-login`                          | the native apps' return                       | completes native sign-in                     | US1, US17 | auth-09, auth-15                                                                                    |
| `/api/auth-redirect`                         | the sign-in hop                               | forwards only to the sign-in app             | US1       | auth-08                                                                                             |
| `/join`                                      | a signed-in user without a platform           | the create-your-platform notice              | US1       | auth-05, auth-10                                                                                    |
| `/error/[code]`                              | anyone                                        | the 400, 403, 404 and generic notices        | US1       | auth-06, auth-07, auth-09, auth-12                                                                  |
| any unknown path                             | anyone (after sign-in on private paths)       | the not-found notice                         | US10      | err-05, nav-11                                                                                      |
| `/platform/[tenantKey]`                      | members and admins; others get the preview    | home dashboard, or the platform preview      | US7, US16 | dash-01–08, mem-01, act-06, smp-01, house-01, house-03, house-04, house-09, house-12, house-15      |
| `/platform/[tenantKey]/people`               | members and admins                            | people list                                  | US3       | ppl-02, ppl-11–12, ppl-23, ppl-28, view-01–07, view-09–10, tag-04, a11y-02, mem-09, smp-02, auth-16 |
| `/platform/[tenantKey]/people/[id]`          | members and admins                            | person record                                | US3       | ppl-01, ppl-03–10, ppl-13–27, ppl-29–30, err-01, err-08, mem-09–11, smp-02                          |
| `/platform/[tenantKey]/organizations`        | members and admins                            | organizations list                           | US4       | org-02, org-08, org-09, view-08, smp-03                                                             |
| `/platform/[tenantKey]/organizations/[id]`   | members and admins                            | organization record                          | US4       | org-01, org-03–07, org-10, err-02                                                                   |
| `/platform/[tenantKey]/deals`                | members and admins                            | deals board and table                        | US5       | deal-01–04, deal-08, deal-10, deal-13, deal-18–22, view-08, mem-09, smp-03                          |
| `/platform/[tenantKey]/deals/[id]`           | members and admins                            | deal record                                  | US5       | deal-05–07, deal-09, deal-11, deal-12, deal-14, deal-16, deal-17, deal-23–25, err-03, mem-09        |
| `/platform/[tenantKey]/activities`           | members and admins                            | activity schedule                            | US6       | act-01–05, act-07–14, mob-10, mem-09, smp-03                                                        |
| `/platform/[tenantKey]/tags`                 | members and admins                            | tags                                         | US11      | tag-01–03, tag-05–07, mem-09, smp-03                                                                |
| `/platform/[tenantKey]/settings`             | admins in Admin mode, CRM Managers            | pipelines, lead sources, about               | US8       | set-01–13, nav-06, mem-03, smp-05                                                                   |
| `/platform/[tenantKey]/notifications[/id]`   | everyone signed in                            | notifications inbox, and alerts for admins   | US14      | notif-01–06, mem-08                                                                                 |
| `/platform/[tenantKey]/onboarding[/agentId]` | admins and members on their first run         | the onboarding wizard                        | US16      | house-05–08, house-10, house-11                                                                     |
| `/manifest.webmanifest`                      | browsers and installers                       | the web app manifest                         | US2       | nav-12                                                                                              |
| every response                               | browsers                                      | security headers and content policy          | US2       | nav-13                                                                                              |

### Journey inventory

| #   | Journey              | Actor                    | Checkpoints                     | Story |
| --- | -------------------- | ------------------------ | ------------------------------- | ----- |
| 1   | Authentication       | Visitor, Admin           | auth-01 to auth-16              | US1   |
| 2   | Shell and navigation | Admin                    | nav-01 to nav-21                | US2   |
| 3   | Command palette      | Admin                    | pal-01 to pal-09                | US13  |
| 4   | People               | Admin                    | ppl-01 to ppl-30                | US3   |
| 5   | Organizations        | Admin                    | org-01 to org-10                | US4   |
| 6   | Deals                | Admin                    | deal-01 to deal-25 (no deal-15) | US5   |
| 7   | Activities           | Admin                    | act-01 to act-14                | US6   |
| 8   | Tags                 | Admin                    | tag-01 to tag-07                | US11  |
| 9   | Saved views          | Admin                    | view-01 to view-10              | US12  |
| 10  | Settings             | Admin                    | set-01 to set-13                | US8   |
| 11  | Home dashboard       | Admin                    | dash-01 to dash-08              | US7   |
| 12  | Notifications        | Admin                    | notif-01 to notif-06            | US14  |
| 13  | Member view          | Member, Viewer           | mem-01 to mem-11                | US9   |
| 14  | Mobile view          | Admin on a phone         | mob-01 to mob-10                | US15  |
| 15  | Error states         | Admin                    | err-01 to err-08                | US10  |
| 16  | Console errors       | Admin, Member            | con-01 to con-03                | US18  |
| 17  | Accessibility        | Admin                    | a11y-01 to a11y-08              | US18  |
| 18  | Sample data          | Community visitor        | smp-01 to smp-06                | US16  |
| 19  | House                | Previewer, Admin, Member | house-01 to house-16            | US16  |

The native apps are proven by their own smoke and touch tests (US17), which run outside the
browser journeys.

### QA passes

The whole-app touch test (FR-121) runs as a QA pass, in the constitution's format, after
implementation and before the feature is called done. [qa.md](qa.md) records each pass.

- **Matrix**: every route in the route inventory, as each actor who reaches it (the admin in Admin
  mode and in User mode, the member, the Viewer, the visitor, the community visitor and the
  previewer), in desktop Chrome and on a 390 px phone.
- **Areas and categories**: findings are grouped by area, the shell and the SDK (`SHARED-n`) and
  then the CRM (`CRM-n`), and by category: permissions and security, functional, data entry and
  validation, copy, UX, accessibility, mobile, and platform or server errors. Ids continue from the
  last pass and are never reused.
- **Disposition**: every finding ends as Held (a requirement and a checkpoint already cover it),
  Added (a new requirement and a checkpoint, pending until fixed), Waiting (a row under
  [Waiting on the Platform and the SDK](#waiting-on-the-platform-and-the-sdk)), Decided (a
  Clarification keeps the behaviour) or Not taken (with the reason). A code-only finding is
  reproduced by its checkpoint before it is fixed.
- **Checked and fine**: probes that found nothing are listed with the checkpoint that holds each;
  none is added as a new checkpoint.
- **Done**: no High finding stays without a fix or a recorded decision (SC-011).

### User Story 1 - Sign in and land on your platform's CRM (Priority: P1)

A user opens the CRM, signs in through the ibl.ai sign-in app, and lands on the home of their own
platform. The platform is in the address, so they can move between every platform they belong to.

A user who can't see CRM data on a platform is moved to one where they can, with a message. A user
with no platform of their own is offered a free one. Broken sign-in links and unknown codes end on
a clear notice.

**Why this priority**: Nothing else is reachable without it. With the shell (US2) and people
(US3), it is the smallest usable CRM.

**Independent Test**: As a visitor, open the app root and complete sign-in. You should land on
your platform's home, with the session holding both tokens and your platform list. Then open
`/join`, the error notices, the sign-in hop with a foreign target, and the landings with broken
payloads.

**Acceptance Scenarios**:

1. **Given** a signed-in admin, **When** they open the app root, **Then** they land on their platform's home. _(auth-01)_
2. **Given** a completed sign-in, **When** the session is inspected, **Then** it holds both tokens and the platform list. _(auth-02)_
3. **Given** a signed-in user, **When** they land, **Then** the address's platform is the session's platform. _(auth-03)_
4. **Given** a visitor without a session, **When** they open the app, **Then** they are sent to the sign-in app with a way back. _(auth-04)_
5. **Given** `/join`, **When** opened, **Then** it shows the create-your-platform notice. _(auth-05)_
6. **Given** the 403 and 404 notices, **When** shown, **Then** each names the problem and offers a way home. _(auth-06)_
7. **Given** an unknown error code, **When** shown, **Then** the generic title is used. _(auth-07)_
8. **Given** the sign-in hop, **When** asked for any target but the sign-in app, **Then** it refuses. _(auth-08)_
9. **Given** the native sign-in landing, **When** its payload is missing or malformed, **Then** the 400 notice shows. _(auth-09)_
10. **Given** `/join`, **When** Create your platform is pressed, **Then** the free checkout opens and returns to this app. _(auth-10)_
11. **Given** a return from that checkout to a session still on the community platform, **When** it completes, **Then** the admin is moved to their own platform. _(auth-11)_
12. **Given** the sign-in landing with nothing in its address, **When** opened, **Then** it leads to the 400 notice. _(auth-12)_
13. **Given** a sign-in return whose saved path is malformed, **When** it lands, **Then** the user reaches home, not a broken page. _(auth-13, new)_
14. **Given** a remembered platform the user no longer belongs to, **When** they open the app root, **Then** they land on a platform they belong to. _(auth-14, new)_
15. **Given** the native sign-in landing, **When** its payload carries keys beyond the session's, **Then** only the session's keys are stored. _(auth-15, new)_
16. **Given** a signed-in admin whose session the platform ends mid-use, **When** a read is refused for it, **Then** they are sent through sign-in with the same page saved to come back to. _(auth-16, new)_

---

### User Story 2 - Find your way around the shell (Priority: P1)

Every page sits in the same shell as the ibl.ai OS:

- a sidebar with the platform's logo, Search, the record pages, Favorites and Settings
- the platform's footer (Notifications, Management, Secrets, API, Advanced, Support)
- a top bar with breadcrumbs, the Admin mode switch, credits, the bell and the profile

The sidebar collapses to a rail, and the profile switches platform.

**Why this priority**: The frame every other story lives in.

**Independent Test**: Click every sidebar row, check the breadcrumbs and tab titles, collapse and
expand the sidebar, set the profile language to Spanish and see the app stay in English, switch
to User mode and reload, then
open the footer items and the platform chooser, and measure each page's edges (nav-16).

**Acceptance Scenarios**:

1. **Given** the sidebar, **When** an admin clicks every row, **Then** each reaches its page. _(nav-01)_
2. **Given** any page, **When** shown, **Then** the breadcrumb starts at the platform and ends at the page. _(nav-02)_
3. **Given** the sidebar, **When** collapsed to the rail and expanded, **Then** both work. _(nav-03)_
4. **Given** the profile menu, **When** opened by an admin, **Then** it offers Profile, Account and Log Out. _(nav-04)_
5. **Given** a profile language other than English, **When** the app loads, **Then** every screen, the SDK's parts included, stays in English. _(nav-05)_
6. **Given** User mode, **When** on, **Then** Settings and Management are hidden, the mode survives a reload, and `/settings` sends the user home saying why. _(nav-06)_
7. **Given** the footer's Management, **When** chosen, **Then** the platform settings open on Management, not on a page. _(nav-07)_
8. **Given** the footer's Secrets, API and Advanced, **When** chosen, **Then** each opens the platform settings on its page, and Support links out. _(nav-08)_
9. **Given** the top bar, **When** measured, **Then** it holds the Admin mode switch, the bell and the profile in the OS's order, is 64 px tall, and does not overflow. _(nav-09)_
10. **Given** the platform chooser, **When** opened, **Then** the sign-in app's chooser opens in its own tab, and this tab stays put. _(nav-10)_
11. **Given** any page, **When** shown, **Then** the browser tab names the page, the record or the not-found page. _(nav-11)_
12. **Given** the web app manifest, **When** fetched, **Then** it names the CRM and lists its icons. _(nav-12, new)_
13. **Given** any response, **When** inspected, **Then** it carries the security headers and an enforced content policy. _(nav-13, new)_
14. **Given** any page, **When** shown, **Then** it declares English as its language, so assistive technology reads it right. _(nav-14, new)_
15. **Given** an unnamed platform, **When** labelled anywhere, **Then** it reads "Platform" and its short key, never "Organization". _(nav-15, new)_
16. **Given** every page route, **When** measured, **Then** the page header, the toolbar and the first row start on one left edge, and the right cluster ends on its twin, within 1 px. _(nav-16, new)_
17. **Given** User mode, **When** the admin opens the profile menu, **Then** it offers what a member's does, with no Account. _(nav-17, new)_
18. **Given** a desktop window, **When** the shell shows, **Then** the sidebar's own toggle is the only one; on a phone, the top bar's toggle opens the sheet. _(nav-18, new)_
19. **Given** a page that has just shown, **When** the Admin mode switch is clicked once, **Then** the mode changes. _(nav-19, new)_
20. **Given** the sidebar's rows and Favorites, **When** inspected, **Then** each is a link to its page. _(nav-20, new)_
21. **Given** more than eight favorites, **When** the sidebar shows, **Then** Favorites ends in "Show N more", which lists the rest. _(nav-21, new)_

---

### User Story 3 - Keep the people you work with (Priority: P1)

A member or admin lists, finds, creates and edits the people behind every deal: contact details,
lifecycle stage, organization, owner and tags, with each change kept in the person's history. They
can also:

- star a person into the sidebar
- log notes and calls on the timeline
- invite a person to the platform, or link them to an existing member
- merge duplicates
- delete a person who has no deals

**Why this priority**: People are the CRM's core record; deals, activities and organizations hang
off them. With sign-in and the shell, this alone is a working contact manager.

**Independent Test**: As an admin on a throwaway platform, create a person, find them, edit, tag,
star, log a note, merge a duplicate and delete them. Each step should show in the list and on the
record, and the edits in History.

**Acceptance Scenarios**:

1. **Given** the People list, **When** an admin creates a person, **Then** the new person's record opens. _(ppl-01)_
2. **Given** a person exists, **When** the admin searches for them, **Then** their row appears and opens the record. _(ppl-02)_
3. **Given** a record, **When** the job title is edited inline, **Then** History lists the change. _(ppl-03)_
4. **Given** a record, **When** the admin stars it, **Then** the person appears under the sidebar's Favorites. _(ppl-04)_
5. **Given** a person at Lead, **When** Lifecycle is set to Qualified, **Then** the stage is saved. _(ppl-05)_
6. **Given** the tag picker, **When** the admin types a new name and picks Create, **Then** the tag is created and attached. _(ppl-06)_
7. **Given** a person without an email, **When** the admin looks at Invite to platform, **Then** it is disabled and says an email is needed. With an email, it opens the invitation question. _(ppl-07)_
8. **Given** the invitation question, **When** an admin in Admin mode opens it, **Then** it offers Invite as admin. In User mode, or for a member, it does not. _(ppl-13)_
9. **Given** More actions, **When** opened, **Then** it offers Link to user, Merge duplicates and Delete person, and Link to user opens its dialog. _(ppl-08)_
10. **Given** a duplicate, **When** it is merged into this person, **Then** its deals, activities and tags move here and the duplicate becomes inactive. _(ppl-09)_
11. **Given** a person with a deal, **When** the admin deletes them, **Then** the app refuses, says how many deals still reference them, and keeps the question open. Once the deal is gone, the delete succeeds. _(ppl-10)_
12. **Given** a search, **When** results arrive, **Then** the pagination bar counts the matching people. _(ppl-11)_
13. **Given** a person, **When** the admin deletes them, **Then** the list no longer finds them. _(ppl-12)_
14. **Given** New person, **When** the name is blank or the email malformed, **Then** Create stays disabled or the email is refused, and nothing is sent. _(ppl-14)_
15. **Given** New person, **When** Create person is double-clicked, **Then** exactly one person is created. _(ppl-15)_
16. **Given** New person's Name, **When** the admin types past 255 characters, **Then** the input stops at 255. _(ppl-16)_
17. **Given** a person's email, **When** shown, **Then** it is a mail link of its own, and a separate Edit Email control opens the editor. _(ppl-17)_
18. **Given** a very long name, **When** the delete question opens, **Then** its buttons stay on screen. _(ppl-18)_
19. **Given** an inline editor, **When** Enter is pressed once, **Then** exactly one save is sent. _(ppl-19)_
20. **Given** an inline editor, **When** the platform refuses the save, **Then** the editor keeps the typed text, and the message names the field in the user's words. _(ppl-20)_
21. **Given** a record, **When** viewed, **Then** Lifecycle is one named select in Details, and the header only shows the stage. _(ppl-21)_
22. **Given** an open editor, **When** Escape, Enter or Tab is pressed, **Then** the editor is named after its field and the focus stays on the page. _(ppl-22)_
23. **Given** more than a hundred tags, **When** the admin types in the tag picker or the Tags filter, **Then** the platform's search finds a tag beyond the first hundred. _(ppl-23, new)_
24. **Given** the timeline composer, **When** Enter is pressed twice quickly, **Then** one activity is logged. _(ppl-24, new)_
25. **Given** more deals, activities or members than one page holds, **When** the Deals tab, the timeline or an owner is shown, **Then** each pages through every record, and every owner reads "User #id", never a name from a capped list. _(ppl-25, new)_
26. **Given** a person linked to a member, **When** Link to user picks that member again, **Then** nothing is sent, and the dialog says they are already linked. _(ppl-26, new)_
27. **Given** New person's Email, or a record's Email, Other emails or Phones, **When** a malformed email or a phone without digits is entered, **Then** it is refused in place in the CRM's words, and nothing is sent. _(ppl-27, new)_
28. **Given** New person, **When** the email typed belongs to an active person, **Then** a note links to them, and Create still works. _(ppl-28, new)_
29. **Given** Merge duplicates, **When** candidates are listed, **Then** each shows its email, organization and created date. _(ppl-29, new)_
30. **Given** a name with emoji and non-Latin letters, **When** its avatar shows in the list, on the record and among merge candidates, **Then** its initials are whole characters. _(ppl-30, new)_

---

### User Story 4 - Keep the organizations your people belong to (Priority: P2)

A member or admin keeps the organizations (accounts) they sell to. Each has an address, an owner
and tags, and its record collects its people, deals, timeline and history.

**Why this priority**: Organizations group people and deals. The CRM works without them (US3), but
accounts are how teams plan.

**Independent Test**: Create an organization, add a contact from it, log a note, edit the street,
open a deal for its contact, star it and delete it. Each step should show on the record and in the
list.

**Acceptance Scenarios**:

1. **Given** the Organizations list, **When** an admin creates an organization, **Then** its record opens. _(org-01)_
2. **Given** an organization, **When** searched for, **Then** its row appears and opens the record. _(org-02)_
3. **Given** an organization, **When** Add person creates a contact, **Then** the contact is attached and listed on its People tab, and the admin stays on the organization. _(org-03)_
4. **Given** the timeline, **When** a note is added, **Then** it lands in the timeline's history, and the History tab lists the creation. _(org-04)_
5. **Given** the Street field, **When** edited inline, **Then** the address is saved. _(org-05)_
6. **Given** the Deals tab, **When** the admin opens a deal for the organization's contact, **Then** it is listed. _(org-06)_
7. **Given** an organization, **When** the admin deletes it, **Then** its people and deals stay without it, and the list no longer finds it. _(org-07)_
8. **Given** the list, **When** the admin tabs to an organization's name, **Then** it is a link, and Enter opens the organization. _(org-08)_
9. **Given** the list, **When** the admin hides Location in Columns, **Then** the column goes, like any People column. _(org-09, new)_
10. **Given** an organization with more people than one page holds, **When** the People tab loads, **Then** it shows no count until the count arrives, then pages through every person. _(org-10, new)_

---

### User Story 5 - Move deals through pipeline stages (Priority: P2)

A member or admin opens deals for people and moves them across a pipeline's stages on a board or in
a table. They mark deals won or lost (giving a reason), reopen them, and see value, probability and
staleness at a glance. Each deal's record carries its details, activity and history.

**Why this priority**: Deals are the CRM's revenue view. They need people (US3) but stand on their
own once people exist.

**Independent Test**: Create a deal for a person, see it in the first stage, move it, switch to the
table, then win, lose, reopen and delete it from the deal page. History should record every stage, and a platform without a default pipeline says so (deal-22).

**Acceptance Scenarios**:

1. **Given** a person, **When** an admin creates a deal from Deals, **Then** it is created. _(deal-01)_
2. **Given** a new deal, **When** the board loads, **Then** it sits in the first open stage. _(deal-02)_
3. **Given** a card, **When** its Move to… menu picks the next stage, **Then** the deal moves. _(deal-03)_
4. **Given** the Table layout, **When** chosen, **Then** the deal is listed, and the choice survives a reload. _(deal-04)_
5. **Given** the deal page, **When** the admin moves, loses, reopens and wins the deal, **Then** each takes effect. _(deal-05)_
6. **Given** the Activity tab, **When** a call is logged with no time, **Then** it is listed, and Activities lists it under Done, logged now. _(deal-06)_
7. **Given** stage changes, **When** History opens, **Then** it records them. _(deal-07)_
8. **Given** an owner filter, **When** set on the board, **Then** only that owner's deals are asked for. _(deal-08)_
9. **Given** a deal, **When** the admin deletes it, **Then** it and its activity are gone. _(deal-09)_
10. **Given** the board, **When** a card goes to Lost, Won, or back from a closed stage, **Then** the app asks first (a reason for Lost), and nothing moves before the answer. _(deal-10)_
11. **Given** the deal page, **When** the person is changed, or the pipeline while the deal is open, **Then** the change is saved. _(deal-11)_
12. **Given** Mark won, **When** pressed, **Then** the question names the deal, and Cancel keeps it open. _(deal-12)_
13. **Given** the Table layout, **When** the admin tabs to a deal's title, **Then** it is a link, and Enter opens the deal. _(deal-13)_
14. **Given** a long title, **When** typed, **Then** it stops at 255 characters, and a toast quoting it stays short. _(deal-14)_
15. **Given** the deal page, **When** a formatted value is clicked, **Then** its editor opens. _(deal-16)_
16. **Given** the deal page's Details, **When** inspected, **Then** every select has a name. _(deal-17)_
17. **Given** New deal, **When** the chosen pipeline has no open stage, **Then** the stage is dropped and Create stays disabled, saying why. _(deal-18)_
18. **Given** a pipeline without stages, **When** its board shows, **Then** it says so, not "No deals yet". _(deal-19)_
19. **Given** a stage with more deals than its column shows, **When** "N more deals" is followed, **Then** the table lists that stage's deals. _(deal-20)_
20. **Given** a move the platform refuses, **When** a card is dropped, **Then** the card returns to its stage and the reason is shown. _(deal-21, new)_
21. **Given** a platform without a default pipeline, **When** Deals or New deal opens, **Then** it says so plainly and picks no pipeline. _(deal-22, new)_
22. **Given** the deal page's Value, **When** it is cleared, made negative or given more than twelve whole digits, **Then** it is refused in place, saying why, and nothing is sent. _(deal-23, new)_
23. **Given** a closed deal, **When** Reopen is pressed, **Then** the question names the stage the deal left, and the deal returns there. _(deal-24, new)_
24. **Given** the deal page's Currency, **When** opened, **Then** it offers New deal's list, the configured default first and the deal's own currency included. _(deal-25, new)_

---

### User Story 6 - Keep track of calls, meetings, tasks and notes (Priority: P2)

A member or admin schedules and logs activities against a person, an organization or a deal, then
works through them by urgency: overdue, today, upcoming, unscheduled and done. They can filter by
owner, status, type and date range.

**Why this priority**: Activities are the daily to-do list of a CRM, and they need the records they
attach to.

**Independent Test**: Schedule a task for tomorrow and find it under Upcoming. Switch between Mine
and Everyone, filter by status and range, see it on the home's Up next, edit it, mark it done, then
delete it.

**Acceptance Scenarios**:

1. **Given** Activities, **When** an admin schedules a task for a person, **Then** it is created. _(act-01)_
2. **Given** a task for tomorrow, **When** the list loads, **Then** it is under Upcoming. _(act-02)_
3. **Given** the owner scope, **When** switched between Mine and Everyone, **Then** the list follows. _(act-03)_
4. **Given** the status filter, **When** Done, Open or All is chosen, **Then** the platform is asked for exactly that. _(act-04)_
5. **Given** a date range, **When** chosen, **Then** the schedule window narrows. _(act-05)_
6. **Given** an open scheduled task, **When** the home loads, **Then** Up next lists it. _(act-06)_
7. **Given** a row, **When** Edit renames the task, **Then** the new title shows. _(act-07)_
8. **Given** a row, **When** marked done, **Then** it moves to Done. _(act-08)_
9. **Given** a task, **When** deleted, **Then** it is gone. _(act-09)_
10. **Given** a session without the user's id, **When** Mine is chosen, **Then** the page says so instead of listing everyone's. _(act-10)_
11. **Given** a deleted activity, **When** the question closes, **Then** the focus moves to the next activity, not the page. _(act-11)_
12. **Given** the sections, **When** inspected, **Then** each is a list of items, one row per item. _(act-12)_
13. **Given** more activities than one page holds, **When** the page loads, **Then** each section shows the platform's most urgent items first (Done the last changed), with its own count and paging. _(act-13, new)_
14. **Given** the Overdue range, **When** chosen, **Then** it lists the Overdue section's activities, and one scheduled earlier today is not among them. _(act-14, new)_

---

### User Story 7 - See the state of the business at a glance (Priority: P2)

Home greets the user and shows six figures for a chosen period:

- open deals
- pipeline value
- weighted value
- deals won
- active people
- activities due today

It also charts deals by stage and won versus lost, and lists what is up next and what was added
recently. An empty platform gets a getting-started card instead.

**Why this priority**: The landing page after sign-in. It reads data the other stories create.

**Independent Test**: On a platform with records, check the six cards, change the period, open the
three header actions and follow the panel links. On an empty platform, see the getting-started
card.

**Acceptance Scenarios**:

1. **Given** a platform with records, **When** an admin opens Home, **Then** six stat cards show. _(dash-01)_
2. **Given** the period select, **When** a period is chosen, **Then** the figures for that window are asked for and shown. _(dash-02)_
3. **Given** the header actions, **When** New deal, Log activity or New person is pressed, **Then** that dialog opens. _(dash-03)_
4. **Given** the panels, **When** rendered, **Then** each has its links. _(dash-04)_
5. **Given** a platform without records, **When** Home opens, **Then** the getting-started card shows. _(dash-05)_
6. **Given** any About button on Home, **When** inspected, **Then** its help is its accessible description. _(dash-06)_
7. **Given** a 1280 px window, **When** Home shows, **Then** every stat label shows in full. _(dash-07)_
8. **Given** Up next, **When** View all is followed, **Then** Activities opens for Everyone, as the panel is. _(dash-08, new)_

---

### User Story 8 - Shape pipelines, stages and lead sources (Priority: P2)

An admin in Admin mode, or a CRM Manager, keeps the platform's pipelines and stages, sets the
default pipeline and its staleness threshold, and keeps the lead sources. They can also see who may
do what.

**Why this priority**: Deals need a pipeline. The platform seeds a default, so this tunes rather
than unblocks.

**Independent Test**: Create a pipeline with two stages, make it the default and restore the
original, delete a stage and the pipeline, create and delete a lead source, then read About.

**Acceptance Scenarios**:

1. **Given** Settings, **When** a tab is chosen, **Then** the address's `?tab=` follows, and opening that address selects the tab. _(set-01)_
2. **Given** Pipelines, **When** the admin creates a pipeline and adds two stages, **Then** both are listed. _(set-02)_
3. **Given** a pipeline, **When** Make default is pressed, **Then** it becomes the default, and the original can be restored. _(set-03)_
4. **Given** a stage, **When** deleted, **Then** it is gone. _(set-04)_
5. **Given** a non-default pipeline, **When** deleted, **Then** it is gone. _(set-05)_
6. **Given** Lead sources, **When** one is created and deleted, **Then** the list follows. _(set-06)_
7. **Given** About, **When** opened, **Then** it shows the platform key and the CRM roles, and Manage roles opens Management. _(set-07)_
8. **Given** a stage or pipeline delete, **When** asked, **Then** Cancel keeps it. _(set-08)_
9. **Given** the default pipeline, **When** shown, **Then** it offers no Delete. _(set-09)_
10. **Given** a pipeline with a Won stage, **When** Add stage offers Won again, **Then** it is refused. _(set-10)_
11. **Given** Rotten after or a stage probability, **When** a value outside the allowed range is entered, **Then** it is refused in place with a message and nothing changes. _(set-11, new)_
12. **Given** a stage that holds deals, **When** its outcome is changed, **Then** it is refused in place, saying how many deals to move first. _(set-12, new)_
13. **Given** a Code field in New pipeline, Add stage or New lead source, **When** a dash or an underscore is typed, **Then** it stays. _(set-13, new)_

---

### User Story 9 - Work as a member, not an admin (Priority: P2)

A member holding a CRM role works with records without any administration: no Settings, no Admin
mode, no Management, no Account, and an inbox without alerts. Owners read "User #id" (FR-043). A
Viewer also sees no control to write, but keeps the star and saved views (FR-004).

**Why this priority**: Most users are members. Their view must hold up without admin rights.

**Independent Test**: Sign in as the member account. Land on home with the six rows, find no
admin controls, get sent home from `/settings` with the reason, create and delete a person, and
see owners listed without errors. Then sign in as the Viewer: no control to write shows, a write
sent anyway is refused, and a star and a view are saved.

**Acceptance Scenarios**:

1. **Given** a member, **When** signed in, **Then** they land on home with the six rows. _(mem-01)_
2. **Given** a member, **When** the shell shows, **Then** there is no Settings, no Admin mode switch and no Management. _(mem-02)_
3. **Given** a member, **When** they open `/settings`, **Then** they are sent home, told why. _(mem-03)_
4. **Given** a member, **When** they create and delete a person, **Then** both succeed. _(mem-04)_
5. **Given** a member's profile menu, **When** opened, **Then** it has no Account item. _(mem-05)_
6. **Given** a member, **When** ⌘K opens, **Then** Go to offers no Settings. _(mem-06)_
7. **Given** a member, **When** People shows, **Then** each owner reads "User #id", with no refusal and no console error. _(mem-07)_
8. **Given** a member, **When** Notifications opens, **Then** only the Inbox shows, with no Alerts and no send tools. _(mem-08)_
9. **Given** a CRM Viewer, **When** People, a person, Deals, a deal, Activities and Tags show, **Then** nothing offers to create, edit, delete, merge, link, invite, tag or move a stage, and the star and saved views remain. _(mem-09, new)_
10. **Given** a CRM Viewer, **When** a write is sent outside the screens, **Then** the platform refuses it. _(mem-10, new)_
11. **Given** a CRM Viewer, **When** they star a person and save a view, **Then** both are saved. _(mem-11, new)_

---

### User Story 10 - Recover from errors and lost connections (Priority: P2)

Unknown records, failed loads, refused writes, unknown pages and a dropped connection each say what
happened, keep the user's work on screen, and recover on their own when the connection returns.

**Why this priority**: The CRM must never fake a save or strand a user on a blank page.

**Independent Test**: Open unknown person, organization and deal ids and an unknown page. Make a
list fail and a write be refused. Save while offline, then reconnect.

**Acceptance Scenarios**:

1. **Given** an unknown person id, **When** opened, **Then** the not-found state shows with a way back. _(err-01)_
2. **Given** an unknown organization id, **When** opened, **Then** the not-found state shows. _(err-02)_
3. **Given** an unknown deal id, **When** opened, **Then** "Deal not found" shows. _(err-03)_
4. **Given** a failing list and a refused write, **When** they happen, **Then** each shows its message. _(err-04)_
5. **Given** an unknown route, **When** opened, **Then** the app's own not-found page shows, with Go home and no sign-out. _(err-05)_
6. **Given** an offline save, **When** it fails, **Then** the record stays on screen, and the message says there is no connection. _(err-06)_
7. **Given** content that failed to load offline, **When** the connection returns, **Then** it loads again. _(err-07)_
8. **Given** a save the platform itself fails on, **When** it fails, **Then** the message says the platform couldn't do it and nothing changed, and the control is ready to try again. _(err-08, new)_

---

### User Story 11 - Label records with shared tags (Priority: P3)

Members and admins keep one shared set of coloured tags, attach them to people, organizations and
deals, and filter lists by them.

**Why this priority**: Tags sharpen lists and views but are not needed to run deals.

**Independent Test**: Create a tag, find it, recolour it, filter People by it, then delete it. It
should disappear from every record.

**Acceptance Scenarios**:

1. **Given** the Tags page, **When** an admin creates a tag, **Then** its card appears. _(tag-01)_
2. **Given** tags, **When** searched, **Then** the matching cards show, and a search with no match says so. _(tag-02)_
3. **Given** a card, **When** a swatch or a valid hex is chosen, **Then** the tag is recoloured. _(tag-03)_
4. **Given** a tagged person, **When** People is filtered by the tag, **Then** only tagged people are listed. _(tag-04)_
5. **Given** a tag, **When** the admin deletes it, **Then** it is removed from every record it was on. _(tag-05)_
6. **Given** New tag, **When** Enter is pressed twice or the custom hex is invalid, **Then** one tag is created, or Create waits for a valid colour. _(tag-06, new)_
7. **Given** a tag's custom hex, **When** a colour is typed, **Then** one save is sent, on Enter or when the field is left, and none per keystroke. _(tag-07, new)_

---

### User Story 12 - Save the way you look at a list (Priority: P3)

A user filters, sorts and picks columns on People, Organizations and Deals, and saves
that as a named personal view to come back to.

**Why this priority**: Views speed up repeated work. Every list works without them.

**Independent Test**: On People, sort by name, filter by lifecycle, hide a column, save a view,
switch to All and back, find a view by name past the first page (view-10), then delete the view.

**Acceptance Scenarios**:

1. **Given** People, **When** the admin sorts by name and saves a view, **Then** the view is selected and listed. _(view-01)_
2. **Given** a saved view, **When** the admin switches to All and back, **Then** the sort is cleared and then restored. _(view-02)_
3. **Given** a lifecycle filter, **When** saved into the view, **Then** reopening the view restores it. _(view-03)_
4. **Given** Columns, **When** Job title is unticked, **Then** the column is hidden. _(view-04)_
5. **Given** filter chips, **When** Clear filters is pressed, **Then** the chips go. _(view-05)_
6. **Given** a view, **When** deleted, **Then** the list returns to All. _(view-06)_
7. **Given** Delete view, **When** asked, **Then** the question names the view, and Cancel keeps it. _(view-07)_
8. **Given** Organizations or Deals, **When** a view is saved with a filter and a sort, **Then** reopening it restores both. _(view-08, new)_
9. **Given** the Organizations Name chip, **When** the user types, **Then** one request follows a pause, and the results match names only. _(view-09, new)_
10. **Given** more saved views than one page holds, **When** the user types a view's name in the picker, **Then** the platform's search finds it, and it opens. _(view-10, new)_

---

### User Story 13 - Jump anywhere with ⌘K (Priority: P3)

From any page, ⌘K (Ctrl+K) or the sidebar's Search opens a palette. It searches people,
organizations and deals on the platform, creates records and jumps to pages.

**Why this priority**: A shortcut over navigation that already exists.

**Independent Test**: Open the palette, go to People, create a person from it, find that person by
name, and confirm a nonsense query lists nothing. Escape closes it, and focus returns to Search.

**Acceptance Scenarios**:

1. **Given** any page, **When** ⌘K is pressed, **Then** the palette opens with its search focused. _(pal-01)_
2. **Given** the palette, **When** Go to › People is chosen, **Then** People opens. _(pal-02)_
3. **Given** the palette, **When** New person is chosen, **Then** the dialog opens and creates the person. _(pal-03)_
4. **Given** a typed name, **When** results arrive, **Then** the person is found through the platform's search and opens. _(pal-04)_
5. **Given** a query that matches nothing, **When** results settle, **Then** the palette says so and lists nothing. _(pal-05)_
6. **Given** the palette, **When** Escape is pressed, **Then** it closes. _(pal-06)_
7. **Given** a page's name typed, **When** Enter is pressed, **Then** that page opens. _(pal-07)_
8. **Given** the palette opened from Search, **When** it closes, **Then** focus returns to Search. _(pal-08)_
9. **Given** a palette closed with Escape after a search, **When** it opens again, **Then** its search is empty. _(pal-09, new)_

---

### User Story 14 - Read notifications (Priority: P3)

Everyone reads CRM events and platform alerts: a person created, a deal's stage changed, a person
linked to a user. They read them from the bell's dropdown or the Notifications page. Admins in
Admin mode also see Alerts and can send a notification.

**Why this priority**: Awareness, not core work.

**Independent Test**: Open Notifications from the footer and from the bell. As an admin in Admin
mode, open and close the builder. In User mode, only the Inbox remains.

**Acceptance Scenarios**:

1. **Given** the sidebar footer, **When** Notifications is chosen, **Then** the inbox page opens with its panel. _(notif-01)_
2. **Given** the bell, **When** opened, **Then** its dropdown links to the inbox. _(notif-02)_
3. **Given** Alerts, **When** Create new notification is pressed, **Then** the builder opens, and Escape closes it with nothing sent. _(notif-03)_
4. **Given** User mode, **When** an admin opens Notifications, **Then** only the Inbox shows, with no Alerts and no send tools. _(notif-04)_
5. **Given** Alerts open, **When** the admin switches to User mode, **Then** only the Inbox remains. _(notif-05)_
6. **Given** User mode, **When** the admin opens the bell, **Then** it shows what a member sees. _(notif-06, new)_

---

### User Story 15 - Use the CRM on a phone (Priority: P3)

On a phone every page fits the screen. The sidebar becomes a sheet (with Search and the Admin
switch, without a language select), header actions stay in reach, tall dialogs scroll to their
buttons, and help buttons answer a tap.

**Why this priority**: The same app on a smaller screen; the desktop flows come first.

**Independent Test**: In a phone-sized browser, visit every route, use the sheet, open a dialog on
a short screen, and tap an About button.

**Acceptance Scenarios**:

1. **Given** a phone, **When** each list page and Home, Settings and Notifications show, **Then** nothing overflows sideways. _(mob-01)_
2. **Given** the sheet, **When** People is chosen, **Then** People opens and the sheet closes. _(mob-02)_
3. **Given** the sheet's Search, **When** tapped, **Then** the palette opens. _(mob-03)_
4. **Given** Home on a phone, **When** shown, **Then** the actions are in view and open their dialogs. _(mob-04)_
5. **Given** a tall dialog on a short screen, **When** opened, **Then** it scrolls to its submit button. _(mob-05)_
6. **Given** Home, **When** the header is touched and dragged, **Then** the page scrolls as one document. _(mob-06)_
7. **Given** the sheet, **When** opened by an admin, **Then** it has the Admin mode switch and no language select. _(mob-07)_
8. **Given** an About button, **When** tapped, **Then** its help shows. _(mob-08)_
9. **Given** a phone, **When** every record page, the onboarding page, the platform preview, the sign-in landings, `/join`, the error notices and the not-found page show, **Then** nothing overflows sideways. _(mob-09, new)_
10. **Given** a phone, **When** an activity row shows, **Then** its Edit is in view without a tap on the row. _(mob-10, new)_

---

### User Story 16 - Try the CRM on the community platform, and join or start a platform (Priority: P3)

Someone whose only platform is the community platform (`main`) explores a sample CRM there, with a
notice explaining it. Any write opens the upgrade path. A user who opens a platform they don't
belong to sees its preview, and can join it, create their own or go back. A new platform's admin,
and a member whose platform asks questions, go through onboarding once.

**Why this priority**: Brings people in. The CRM works for members without it.

**Independent Test**: As a community visitor:

- See the notice and the sample rows, and try a write.
- Open the upgrade dialog and its checkout.
- Open another platform's preview and follow Join, Create Your Own Platform and Back to My Platform.
- Walk the first-run onboarding as an admin and as a member.

**Acceptance Scenarios**:

1. **Given** the community platform, **When** Home shows, **Then** it carries the sample notice and the sample's recent deals. _(smp-01)_
2. **Given** People there, **When** shown, **Then** it lists the sample people, and a record opens. _(smp-02)_
3. **Given** Organizations, Deals, Activities and Tags there, **When** shown, **Then** each lists the sample's rows. _(smp-03)_
4. **Given** the sample, **When** a person is created, **Then** the upgrade dialog opens, and nothing reaches the platform. _(smp-04)_
5. **Given** the sample, **When** the shell shows, **Then** the Settings row and the Admin mode switch are there. _(smp-05)_
6. **Given** the upgrade dialog's free plan, **When** chosen, **Then** the CRM's free checkout opens. _(smp-06)_
7. **Given** the community platform, **When** signed in, **Then** the user lands inside the shell with the admin cluster shown. _(house-01)_
8. **Given** a trial-gated click, **When** made, **Then** the plan picker opens, and Escape closes it. _(house-02)_
9. **Given** a platform the user doesn't belong to, **When** opened, **Then** it is previewed, and Join goes to the sign-in app's join for it. _(house-03)_
10. **Given** the preview, **When** Create Your Own Platform is pressed, **Then** ibl.ai's free sign-up opens, with this app in the return address. _(house-04)_
11. **Given** a platform whose key isn't generated, **When** its admin first arrives, **Then** onboarding opens full-screen, without the sidebar or top bar, and skips the name: sector, team, done. Home then holds. _(house-05)_
12. **Given** an admin who finished onboarding, **When** they return, **Then** they stay home. _(house-06)_
13. **Given** a member with an unanswered onboarding form, **When** they arrive, **Then** they answer it, see the final step and land home. _(house-07)_
14. **Given** nothing configured, **When** `/onboarding` opens, **Then** it says so, and Continue goes home. _(house-08)_
15. **Given** the preview, **When** Back to My Platform is pressed, **Then** the user's own platform home opens. _(house-09)_
16. **Given** Management › Onboarding, **When** opened by the admin, **Then** its agent links are based on this app's onboarding route. _(house-10)_
17. **Given** a named platform whose sector is set, **When** its admin first arrives, **Then** onboarding has only the team step and the finish. _(house-11)_
18. **Given** the community platform, **When** shown, **Then** it has the admin rows, a filled People list and the notice. _(house-12)_
19. **Given** a write on the sample, **When** attempted, **Then** the plan picker opens. _(house-13)_
20. **Given** the plan picker, **When** the free plan is chosen, **Then** this app's free checkout opens. _(house-14)_
21. **Given** a user still on the community platform whose platform list holds their own, **When** they arrive, **Then** they are moved to it. _(house-15)_
22. **Given** Change Plan, **When** pressed, **Then** the plan picker opens, and its pricing page returns through the sign-in app. _(house-16)_

---

### User Story 17 - Use the CRM as a desktop or mobile app (Priority: P3)

The CRM installs as an app on macOS, Windows, Linux, iOS and Android. Each app is a thin shell
around the deployed web app. Sign-in returns to the app, provider sign-in uses each system's own
secure window, and navigation stays on trusted hosts.

**Why this priority**: The same app, packaged. It waits on the hosted web app.

**Independent Test**: Run the shell smoke test. Then, on each platform, run its touch checklist
against a throwaway platform.

**Acceptance Scenarios**:

1. **Given** the shell built against a local stand-in, **When** the smoke test runs, **Then** all seven checks pass:
   - the page was requested
   - the allowed frame was served
   - the foreign frame was blocked
   - the auth app's return landed
   - the app's own return landed
   - the final foreign redirect was blocked
   - nothing of the app's own origin was blocked

   _(shell smoke)_

2. **Given** the desktop app, **When** started, **Then** it shows the app, not a white window. Password sign-in then lands on the platform's home. _(desktop touch 1–2)_
3. **Given** Log Out, **When** the user signs in with Google, **Then** the sign-in window (Windows, Linux) or sheet (macOS) opens, closes and leaves them signed in. _(desktop touch 3)_
4. **Given** a link to a host outside the trusted list, **When** followed, **Then** it opens in the system browser. _(desktop touch 4)_
5. **Given** a download, the upgrade checkout, and a phone-width window, **When** each is tried, **Then** the file is saved, cancelling returns to the app, and the layout holds. The console stays free of errors and refusals. _(desktop touch 5–8)_
6. **Given** iOS, **When** the user signs in with password and then with Google, **Then** both return signed in. Nothing sits under the notch or home indicator, the keyboard never covers the focused input, and a sign-in finished in Safari after the app was swiped away opens the app signed in. _(iOS touch)_
7. **Given** Android, **When** the user signs in with password and then with Google through Chrome, **Then** both return signed in. Safe areas hold, the back key goes back within the app, a warm link reuses the running app, and a sign-in finished after a swipe-away opens the app signed in. _(Android touch)_
8. **Given** a self-hosted platform, **When** a desktop user signs in, **Then** the sign-in window completes on that platform's own sign-in host. _(desktop touch 3, self-hosted)_

---

### User Story 18 - Every page is clean and accessible (Priority: P2)

Every route renders without console errors for admins and members, and meets WCAG 2.1 AA:

- named controls and dialog fields
- keyboard reach
- contrast
- visible focus
- lists that are lists
- names that start with the visible text, and nothing only on hover
- loading screens that are the spinner alone, named for screen readers

**Why this priority**: A constitution principle, checked on every page the journeys visit.

**Independent Test**: Visit every route as an admin and as a member, with the console watched
and the accessibility scan run on each, and on every dialog, menu, picker and sheet opened there.

**Acceptance Scenarios**:

1. **Given** every list page, Home, Settings and Notifications, **When** opened by the admin, **Then** there are no console errors. _(con-01)_
2. **Given** the same pages, **When** opened by the member (Settings excepted), **Then** there are no console errors. _(con-02)_
3. **Given** every record page, the onboarding page, the platform preview, the sign-in landings, `/join`, the error notices and the not-found page, **When** opened by the admin and by the member, **Then** there are no console errors. _(con-03, new)_
4. **Given** every list page, Home, Settings and Notifications, **When** scanned, **Then** there are no serious or critical violations. _(a11y-01)_
5. **Given** a People row, **When** inspected, **Then** it holds a link to its person. _(a11y-02)_
6. **Given** a dialog field, **When** inspected, **Then** it is named by its label, never by the help beside it. _(a11y-03)_
7. **Given** a sidebar row, **When** focused, **Then** its focus ring has 3:1 contrast with the sidebar. _(a11y-04)_
8. **Given** every page route in the inventory, the platform preview included, **When** scanned, **Then** there are no serious or critical violations, colour contrast included. _(a11y-05, new)_
9. **Given** any loading screen, **When** shown, **Then** it is the spinner alone, with no caption, named for screen readers. _(a11y-06, new)_
10. **Given** every dialog, menu, picker and sheet, and the palette, **When** opened on a page with rows, **Then** the scan finds no serious or critical violations, colour contrast included. _(a11y-07, new)_
11. **Given** every control, **When** inspected, **Then** its accessible name starts with its visible text, and edit cues and row actions show on keyboard focus, not only on hover. _(a11y-08, new)_

### Edge Cases

- A person linked to a platform user becomes inactive on the platform. They leave the People list,
  search, merge candidates and organizations' People tabs, but their record and its badges stay
  reachable by link.
- People cannot be merged when they are linked to different platform users; the platform's refusal
  is shown.
- A tag, member or view beyond any first page is still found by search.
- Other emails and phones are plain lists of values, as every tool that writes them stores them.
  A value another tool wrote as a label and value shows as "label: value", never as "[object
  Object]".
- Two people cannot share an external id, two organizations a name, or two tags a name on one
  platform. The clash reads "Already in use on this platform" next to the field.
- A record deleted by a teammate while open shows "no longer exists" with a way back to its list.
- A user who belongs only to the community platform, holds no CRM role elsewhere, and administers
  nothing is offered the free plan (FR-015).
- A platform with no name is labelled "Platform" with its short key, in the breadcrumb, the
  profile and the switch-back message.
- A session switched to another platform in another tab: this tab follows, and never sends the
  old platform's credentials.
- A deal whose pipeline has no stages shows the board's "no stages yet" note. A pipeline whose
  stages are all closed offers no stage for a new deal, and Reopen is unavailable.
- A deal in a Lost stage placed after the Won stage does not show Won as a step already done.
- Any change to a deal resets its staleness clock; Rotten after 0 means never stale.
- Deals in mixed currencies add up unconverted, as the currency help says, until the platform
  totals by currency (Waiting on the Platform and the SDK).
- An activity scheduled earlier today is under Today, not Overdue, on the Activities page, in its
  Overdue range and in Home's counts alike.
- An activity's deal must belong to its person, and an activity's end cannot come before its
  start.
- A pipeline or stage that deals still use cannot be deleted. A pipeline has at most one Won and
  one Lost stage, and exactly one pipeline is the default.
- The preview of a platform whose name has not loaded shows its key and does not wait.
- A CRM Viewer sees no control to write but the star and saved views, and a write sent anyway is
  refused by the platform (mem-09 to mem-11). A CRM Inviter can list only people: they enter,
  work with People and send invitations, and every other list shows the permission message. The
  Inviter has no journey account (FR-123): unit tests prove its entry gate, its hidden controls
  and the message.
- The sample answers an unknown record with the not-found state, like the platform does.
- A user whose ibl.ai profile language is Spanish, French or Chinese sees the CRM in English. The
  SDK's Profile dialog still offers its language field; changing it changes their preference in
  other ibl.ai apps, not here.
- Any name up to its limit, emoji and non-Latin letters included, fits wherever it shows: a toast
  or a question quoting it stays on screen, a name or label cut short ends in "…" with its full
  text available, an email breaks only after its @ or a dot, and a phone never breaks.
- A merged duplicate reads Inactive, with no link to the person it was merged into (Waiting on
  the Platform and the SDK).

## Requirements _(mandatory)_

### Functional Requirements

**Platform and data**

- **FR-001**: Every record MUST live on the ibl.ai platform's CRM and be read and written through
  its routes that are in production. The app MUST NOT keep a store or endpoint of its own, and
  MUST NOT ask for another app's records on the platform.
- **FR-002**: Lists MUST use the platform's search, ordering, filters and paging; FR-043 governs
  the names they show.
- **FR-003**: Every page and request MUST be scoped to the platform in the address
  (`/platform/[tenantKey]`). A user with a platform of their own never defaults to the community
  platform.
- **FR-004**: What a user may do MUST follow their CRM role and admin status on that platform, as
  the platform checks them. A control the user's role may not use is hidden, as the platform's
  permissions say; the star and saved views show for every role. On the community platform every
  control shows, since a write there opens the upgrade dialog (FR-100). The platform still
  decides: a refusal is shown where the user acted, in one permission message.

**Sign-in and entry**

- **FR-010**: Every route except the sign-in landings, the error notices and `/join` MUST need a
  signed-in session. A visitor is sent to the platform's sign-in app (as the CRM app) and brought
  back to where they were going.
- **FR-011**: The sign-in hop MUST forward only to the sign-in app's own origin, and refuse any
  other target as a bad request.
- **FR-012**: The sign-in landing MUST store the session, then open the saved path if it is a
  plain path on this site naming the session's platform, and home otherwise. A missing or broken
  payload opens the 400 notice. The native landing does the same for the apps, and stores only
  the session's own keys from its payload, never another.
- **FR-013**: The app root MUST open the user's platform: the remembered one if they still belong
  to it and it is not the community platform, else their first other platform, else the community
  platform. A signed-out visitor goes to sign-in.
- **FR-014**: When the address names a different platform from the session's, the app MUST
  re-enter sign-in for the address's platform and never send the other platform's credentials. A
  switch made in another tab is followed in this one.
- **FR-015**: On a platform they belong to, a user MUST enter when they administer it or can see
  its CRM data; a write or invite permission alone does not count. Otherwise they are moved to
  the platform they came from or to one they administer, with "You can’t see CRM data in {from},
  so you’re in {to} now." With neither, they go to ibl.ai registration's free plan and return
  signed in to the platform it creates. Cancelling lands on `/join`.
- **FR-016**: `/join` MUST explain that the CRM lives in a platform the user administers and that
  creating one is free, and offer Sign out and Create your platform.
- **FR-017**: The error notices MUST be:
  - 400 "Bad request" and 403 "No access to this platform", each with Sign in again and Go home
  - 404 "Not found", with Go home
  - any other code, a generic title

  An unknown route shows the not-found notice outside the shell, with Go home.

- **FR-018**: A session the platform no longer accepts MUST send the user through sign-in and back
  to the same page, whether the platform answers it 401 or, as most of its views do, 403 (R16).
  Log Out ends the session in every tab. Credentials never appear in logs or the console.
- **FR-019**: Where the app shares a parent domain with other ibl.ai apps (never on local or
  staging hosts), signing in and out MUST be shared with them.

**Shell**

- **FR-020**: The shell MUST be the SDK's sidebar and inset, laid out like the ibl.ai OS. The
  sidebar has:
  - the platform's logo (linking home) and Search
  - Home, People, Organizations, Deals, Activities and Tags
  - Favorites
  - Settings, for those who may open it
  - the platform's footer

  It collapses to a rail (⌘B), and the state is remembered. On a phone it is a sheet. Every row,
  Favorites included, is a link to its page.

- **FR-021**: The top bar MUST be 64 px tall, with:
  - on the left, the sidebar toggle (on a phone only, as in the OS; on desktop the sidebar has its
    own) and the breadcrumbs
  - on the right, in order: the Admin mode switch (admins), the credit badge (desktop), the bell,
    the profile

  The profile offers Profile, Account (admins in Admin mode), the platform chooser (more than one
  platform; the sign-in app's chooser in a new tab), Help (web links only) and Log Out.

- **FR-022**: Breadcrumbs MUST start at the platform's name ("Platform {short key}" when it has
  none) and end at the page or record. The browser tab reads "{last crumb} · ibl.ai/crm". Notices
  are titled by their title.
- **FR-023**: Admin mode MUST belong to the platform's admins (and to everyone on the community
  platform), be remembered per platform on the device, and default to on. User mode hides:
  - Settings
  - the footer's admin items
  - the credit badge's admin view
  - Alerts and the send tools, including in the bell
  - Manage roles
  - Invite as admin
  - Account, in the profile

  Switching to User mode on Settings goes home and says why. The switch takes the first click made
  after the page shows.

- **FR-024**: The footer's Management, Secrets, API and Advanced MUST open the platform's settings
  dialog on that page without changing the address. Notifications opens the inbox, and Support
  opens the documentation in a new tab. A trial user's footer actions open the upgrade dialog.
- **FR-025**: Page headers MUST show an icon, the title, a count (hidden until known), a
  description and the actions. `?new=1` opens the create dialog on People, Organizations, Deals
  and Activities.
- **FR-026**: The app MUST publish a web app manifest:
  - name "ibl.ai/crm", short name "CRM"
  - start at the root, standalone display
  - 256 px and 1024 px icons, and one theme colour

  Every page declares English as its language.

- **FR-027**: On every page, the page header, the toolbar and the first row MUST start on one left
  edge, and the right cluster MUST end on its twin, within 1 px, as measured rather than judged by
  eye (Principle I).

**People**

- **FR-030**: The People list MUST show active people, fifty per page, with the platform's count
  ("1–50 of N people") and previous and next controls. The page resets to the first whenever the
  search, filters or sort change.
- **FR-031**: The People list MUST always show Name (with avatar and email) and Lifecycle (Customer
  green, other stages grey). Organization, Job title, Owner, Tags (two chips, then "+N") and
  Created show by default and can be hidden. A row opens the person. The person's name and the
  organization are links of their own.
- **FR-032**: People search MUST match every word against name, email, job title and external id
  on the platform, after a 300 ms pause. Clear empties the search and the filters but keeps the
  sort, columns and view.
- **FR-033**: People MUST filter by:
  - Organization, Lifecycle, Owner, Tags and Active, with "is"
  - Created, with "on or after" and "on or before"

  It MUST sort by one of Name, Email, Job title, Lifecycle, Created or Updated, ascending or
  descending.

- **FR-034**: New person MUST ask for:
  - Name: required, at most 255 characters
  - Email: a valid format, checked by the CRM with its own message, at most 254. When an active
    person already has that email, a note links to them, and Create still works.
  - Job title: at most 255
  - Organization: picked by search
  - Lifecycle stage: default Lead
  - Owner: default the current user

  It sends one request however often Create is pressed, and opens the new record. From an
  organization, the user stays there and the person joins its People tab. `?new=1` opens the
  dialog.

- **FR-035**: A person's record MUST show:
  - Header: the name (inline-editable, required), the lifecycle stage, "Linked to platform user"
    when linked, "Inactive" when archived.
  - Details: Email (a mail link plus Edit Email), Other emails and Phones (comma-separated plain
    values; an entry another tool wrote as a label and value shows as "label: value"; a typed
    email must be valid, and a typed phone holds digits and the usual separators: spaces, +, -,
    dots and parentheses), Job title, Organization (a search picker with an Open link), Owner,
    Lifecycle (Lead, Qualified, Opportunity, Customer, Churned), External id (at most 128
    characters, unique on the platform), Tags, Created and Updated.
  - Tabs: Timeline (default), Deals, History.
- **FR-036**: Inline editing MUST:
  - save on Enter or when focus leaves, and cancel on Escape
  - send one save at a time, and nothing when the value is unchanged
  - refuse a blank required value in place
  - keep the editor and its text when the platform refuses, showing the message in the user's
    words with the field's label
  - return focus to the field
- **FR-037**: Invite to platform MUST:
  - need a primary email and no linked user, and say which is missing when it does not
  - confirm with the email address
  - offer Invite as admin only to an admin in Admin mode
  - report "invitation sent", "an invitation already exists" and "already linked" in distinct words
- **FR-038**: Link to user MUST pick a platform member by search, or take a user id, and report a
  person already linked to someone else. Picking the member the person is already linked to sends
  nothing and says so. A linked person, whom the platform makes inactive, shows as Linked and
  Inactive and leaves the People list and search.
- **FR-039**: Merge MUST:
  - search the platform's active people, never offering the person themselves, and allow several
    picks, each listed with its email, organization and created date
  - confirm with the count, and that it cannot be undone
  - move the duplicates' deals, activities and tags onto this person and mark the duplicates
    inactive

  Delete MUST confirm with the name, refuse while deals still reference the person (giving the
  count), and return to People.

**Organizations**

- **FR-040**: The Organizations list MUST:
  - show fifty per page with the platform's count
  - show Name (a link with avatar), Location (city and country), Owner, Tags and Created, every
    column but Name hideable
  - search names on the platform after a 300 ms pause
  - filter by Name (contains), Owner and Tags (is)
  - sort by Name (the default), Created or Updated
- **FR-041**: New organization MUST ask for:
  - Name: required, at most 255 characters, unique on the platform
  - Street, City, State or region, Postal code and Country (the platform sets no length limit)
  - Owner: default the current user

  It opens the new record.

- **FR-042**: An organization's record MUST show:
  - Header: the name (inline-editable, required), "City, Country · N people", Add person, the
    star, and More › Delete organization.
  - Details: the five address fields (blank removes one), Owner, Tags, Created and Updated.
  - Tabs: People (default; Name, Lifecycle and Job title, paged, no count until it arrives), Deals,
    Timeline (activities attached directly to it), History.

  Deleting it confirms first. Its people and deals stay without an organization, and the
  activities attached only to it go.

**Shared record pieces**

- **FR-043**: Every owner, member, stage, source and pipeline shown in a row, a picker or History
  MUST be named by the platform, and every owner or member picker MUST search the platform. No
  capped list is ever used as a lookup. A value the platform cannot name reads "User #id",
  "Stage #id", "Source #id" or "Pipeline #id"; an empty owner reads "Unassigned".
- **FR-044**: A record's Deals tab MUST show Deal (a link), Status (Open, Won, Lost), Value in the
  deal's currency, Stage and Expected close, paged, with New deal prefilled for the record. Its
  History MUST list the platform's newest 200 changes (its route's own limit), newest first, and
  say when older ones aren't shown: the actor (or "System"), the action, a relative time with the
  exact time on hover, and each changed field shown old → new in the user's words (a list as its
  items, comma-separated), with owners, stages, sources and pipelines as FR-043 names them. A
  merge leaves no entry.
- **FR-045**: The tag picker MUST:
  - attach and detach tags at once (a chip's × detaches without asking)
  - search the platform's tags as the user types, each shown with its colour
  - offer "Create “name”" when no tag has that exact name, creating it with the next palette colour
    and attaching it
  - stop the name at 64 characters
- **FR-046**: An avatar's initials MUST be whole characters, never half an emoji or a letter: the
  first letters of the first and last words that start with a letter, or the first two letters of
  a one-word name.

**Deals and pipelines**

- **FR-050**: Deals MUST offer a Board and a Table layout. The choice is remembered on the device
  while no saved view is selected, and a saved view brings its own layout. A Pipeline select
  starts on the default pipeline; changing it drops any stage filter from another pipeline. The
  table never shows another pipeline's deals, even while loading. Search covers the deal's title
  and description, and the label says so.
- **FR-051**: The board MUST show one column per stage, in the stage order. Each column has:
  - the stage name
  - the win probability for open stages
  - the platform's count and total value (an unconverted sum, shown in the currency Home uses)
  - a drop hint when empty
  - Won tinted green and Lost red
  - up to a hundred newest cards, then "N more deals", which opens the table filtered to that
    stage
- **FR-052**: A card MUST show the title, the person, the organization, the value, the owner (or
  "Unassigned"), the expected close (red "Overdue" once passed while open), "Stale" when the
  platform flags it, up to two tags, and a Move to… menu. Dragging needs a 6 px move with a mouse,
  or a 250 ms hold on touch. Keyboard users move a deal with Move to….
- **FR-053**: Moving a deal MUST follow one rule wherever it starts (drag, menu, stage pills):
  - into Lost: ask for a reason (required, at most 255 characters, with five suggestions)
  - into Won: confirm, naming the deal
  - out of a closed stage: confirm the reopen, which clears the closed date
  - between open stages: move at once

  Nothing moves before the answer. A refused move puts the card back and shows why, and a
  confirmation stays open when the platform refuses.

- **FR-054**: The Table MUST show Title (a link), Stage, Status, Value, Person, Organization, Owner,
  Source, Expected close, Tags and Created. Every column but Title can be hidden. It pages fifty at
  a time with the platform's count. It filters by:
  - Stage, Status, Person, Organization, Owner, Source and Tags (is)
  - Expected close and Created (on or after, on or before)

  It sorts by Title, Status, Value, Expected close or Created.

- **FR-055**: New deal MUST ask for:
  - Title: required, at most 255 characters
  - Person: required, picked by search; it brings their organization along
  - Organization
  - Pipeline: required
  - Stage: required, one of the pipeline's open stages, defaulting to the first
  - Value: 0 or more, with at most twelve digits before the decimal point
  - Currency: the configured default first, then USD, EUR, GBP, CAD, AUD, CHF, JPY, INR, BRL, MXN,
    SGD, ZAR
  - Source, Expected close, Owner (default the current user), Description

  It sends one request, then opens the deal. `?new=1` with `person` or `organization` prefills it.

- **FR-056**: A deal's record MUST show:
  - Header: the title (inline-editable, required, at most 255 characters), the status, the value,
    links to its person and organization, the pipeline, the expected close, the star, and Mark
    won, Mark lost or Reopen, plus Delete. Reopen returns the deal to the stage it left, read from
    its History, or to the first open stage when that stage is gone or closed.
  - Stage pills in stage order: the current one marked, done stages checked, Won and Lost outlined.
    A closed deal shows "Closed won" or "Closed lost".
  - Details: Person (changing it carries the person's organization when the deal has one),
    Organization, Pipeline (changeable to another pipeline's open stage while the deal is open),
    Stage (read-only, moved with the pills), Value (as in New deal; a blank is refused, since the
    platform keeps no empty value), Currency (New deal's list, with the deal's own currency),
    Source, Owner, Expected close, Closed at and Lost reason (both read-only), Tags, Description,
    Created, Updated.
  - Tabs: Activity (default), History.

  Status and closed date are set only by the platform's move, win and loss actions.

- **FR-057**: A platform without a default pipeline MUST be told so on Deals and in New deal; the
  app never picks a pipeline in its place (Principle III).

**Activities**

- **FR-060**: Activities MUST list the platform's activities in the sections Overdue, Today,
  Upcoming and Done (collapsed until opened, or until Done is chosen). Each section is the
  platform's own query, ordered by urgency (Done by last change, newest first), with its own count
  and paging. Empty sections are hidden. An activity with no start shows only on its records'
  timelines.
- **FR-061**: Activities MUST filter by:
  - owner scope: Mine (default) or Everyone
  - status: Open (default), Done or All
  - type: Call, Meeting, Email, Note, Task, Lunch, Deadline
  - range: Overdue (the Overdue section's own query), Today, This week (Monday to Sunday), Next 7
    days, All dates (default)

  Every change returns to the first page. Mine without the user's id says so and offers
  Everyone.

- **FR-062**: An activity row MUST show:
  - type, title (struck through when done)
  - schedule: "Today · time", "Tomorrow · time", "Overdue · date", a date, or Unscheduled; or "done
    {when}"
  - details, location, owner, "logged {when}"
  - links to its deal (named), person and organization
  - Edit, a done toggle, and More › Delete

  Delete confirms, and focus then moves to the next row. The platform's own "Stage changed" notes
  are read-only.

- **FR-063**: The activity dialog (New and Edit) MUST ask for:
  - Type: default Task. A note is logged as done.
  - Owner: default the current user
  - Title: required, at most 255 characters
  - At least one of a person, a deal (searched, and refused when it belongs to another person) or
    an organization
  - Starts, and Ends (not before Starts)
  - Location or link: at most 255 characters
  - Details
  - Remind the owner: needs Starts
  - Already done

  It sends one request per submission.

- **FR-064**: Every record's timeline (person, organization, deal) MUST have:
  - a composer: type (default Note), title (Enter adds), details, when, location, reminder; notes
    are logged done, and any other type given no time is logged done at the moment it is logged
  - Open and History sections, each the platform's query, paged
  - per-row actions: the done toggle and Delete, but no Edit

  Activities attach to that record only.

**Home**

- **FR-070**: Home MUST greet the user by name and offer a period (This month by default, Today,
  Last 7, 30 or 90 days), plus New person, Log activity and New deal.
- **FR-071**: Home MUST show six figures with an About help each:
  - Open deals: in every pipeline
  - Pipeline value: compact, with the full amount below
  - Weighted: each open deal × its stage's probability
  - Won · {period}: by close date, and the only figure that follows the period
  - People: active contacts
  - Due today: with the overdue count, using the same "overdue" as the Activities page

  A figure the user may not read shows "—".

- **FR-072**: Home MUST show these panels:
  - Deals by stage: the default pipeline's open stages, by value, with Open board
  - Won vs lost: the last six months, by month
  - Up next: the soonest six open scheduled activities on the platform, with View all, which
    opens Activities for Everyone
  - Recently added people (five) and Recent deals (five), each with View all

  Each panel has its own loading, empty and failure states. With no people, organizations or open
  deals, a getting-started card (Add a person, Create a deal, three steps) replaces the panels.

**Settings**

- **FR-080**: Settings MUST open only for a non-admin CRM Manager, or in Admin mode for an admin or
  for anyone on the community platform (FR-101). Anyone else is sent home with a message saying
  why. Tabs are Pipelines (default), Lead sources and About, selected by `?tab=`.
- **FR-081**: Pipelines MUST list each pipeline with its name, a Default badge, its code and its
  stage count. The selected pipeline has:
  - an inline name
  - its code, read-only and fixed after creation
  - Make default (not on the default), which swaps the default safely
  - Delete (not on the default), refused while deals reference it
  - Rotten after: a whole number of days, 0 meaning never; anything else is refused in place
- **FR-082**: Stages MUST:
  - list in board order, reordered by dragging or by keyboard
  - each have a name, a code, a probability of 0–100 (anything else refused in place) and an
    outcome (In flight, Won, Lost; one Won and one Lost per pipeline), fixed while deals sit in
    the stage, which the editor says with their count
  - each have Delete, refused while deals sit in the stage

  Add stage appends with a name, a code, a probability (default 50) and an outcome.

- **FR-083**: New pipeline MUST ask for:
  - Name: required, at most 255 characters
  - Code: generated from the name until edited; lowercase letters, digits, dashes and
    underscores, as the platform allows, kept as typed; at most 50 characters
  - Rotten after: default 30
  - Make it the default

  A missing name or code is named in a message, not only outlined in red.

- **FR-084**: Lead sources MUST list name (inline, required, at most 128 characters), code and
  created date. A new one takes a name and a code (generated, as in FR-083). Delete confirms that
  deals keep their data but lose the source.
- **FR-085**: About MUST show:
  - the platform's name and key, the API base, and the app name with its community platform
  - Docs and Support links (new tab)
  - the four CRM roles with catalog names and mandates: Viewer reads all and writes only their
    own stars and views; User has full CRUD except pipelines and invitations; Manager adds
    pipelines, stages, lead sources and invitations; Inviter reads people and invites
  - Manage roles, for admins in Admin mode, opening Management

**Notifications**

- **FR-096**: Notifications MUST show the platform's inbox for everyone. Alerts and Create new
  notification show only to those allowed to send, in practice admins in Admin mode. A mode switch
  takes effect at once. The bell, in User mode, shows what a member sees, and its View all and
  items open the inbox at that notification.

**Tags, views, favorites and search**

- **FR-090**: The Tags page MUST show the platform's tags as cards, a hundred per page, searched by
  name after a 250 ms pause. Each card has:
  - a colour swatch
  - the name, inline-editable, required, at most 64 characters and unique on the platform
  - "Created {date}"
  - a chip preview and the hex code
  - Delete, with a confirmation that it leaves every record it was on

  Recolouring takes one of twelve swatches (#0058cc, #00b0ef, #0891b2, #059669, #65a30d, #f59e0b,
  #ea580c, #dc2626, #db2777, #7c3aed, #4f46e5, #64748b), saved at once, or a valid six-digit hex,
  saved once, on Enter or when the field is left.

- **FR-091**: New tag MUST ask for a name (required, at most 64 characters) and a colour (the
  default rotates through the palette), show a preview, and create one tag per submission. An
  invalid hex keeps Create disabled.
- **FR-092**: Views MUST be personal, per list (People, Organizations, Deals). A view
  stores the filters, one sort, the visible columns and, on Deals, the layout.
  - The picker shows All and the user's views, paged and searched on the platform, with a dot
    when the current state differs from the saved one.
  - Save as new view asks for a name (at most 120 characters, unique per user and list). Update
    view saves changes to the selected view. Delete view confirms, naming the view, then returns to
    All.
  - Search text and the page are not stored. A stored filter the list no longer supports is
    dropped.
- **FR-093**: A filter chip MUST show the field, the condition ("contains", "is", "is on or
  after", "is on or before") and the value, and apply as soon as its value is set. Text chips apply
  after a 300 ms pause, and every chip's results match the field it names. An owner chip offers
  "Any owner" for no filter. Clear filters removes the chips.
- **FR-094**: People, organizations and deals MUST be starrable from their record header (the
  star states "Add to favorites" or "Remove from favorites"). The sidebar's Favorites MUST list the
  user's newest eight from the platform, then "Show N more", which lists the rest, paged:
  - hidden when there are none
  - one star flyout when the sidebar is a rail
  - each row opening its record and highlighted on it
- **FR-095**: The palette MUST open on ⌘K or Ctrl+K anywhere, and from the sidebar's Search, with
  an empty search every time. It:
  - searches active people, organizations and deals on the platform (six of each, after 250 ms,
    from one character)
  - lists Create (New person, organization, deal, activity) and Go to (Home, People,
    Organizations, Deals, Activities, Tags, and Settings only for those who may open it)
  - moves with the arrow keys, opens with Enter and closes with Escape
  - returns focus to where it was

**Community platform, preview and onboarding**

- **FR-100**: On the community platform (`main`), everyone, its admins included, MUST browse a
  sample CRM, answered on the device from synthetic data. Main's real CRM data is never shown in
  this app. The sample holds:
  - 24 people, 8 organizations, 16 deals, 30 activities
  - 6 tags, 4 lead sources, one pipeline of six stages
  - 3 favorites and 3 saved views, one per list
  - dated from today and rebuilt daily

  Filters, search, sorting and paging behave as on the platform. A notice explains the sample
  and offers Create Your Platform. Every read the CRM makes has a sample answer, and every write
  opens the upgrade dialog without sending anything or showing a second failure message.

- **FR-101**: On the community platform, everyone MUST get Admin mode and the Settings row, and a
  trial user's footer opens the upgrade dialog. No first-run onboarding runs there. It is never
  chosen as a landing while the user has another platform, and a user still on it whose platform
  list holds another platform is moved to the one FR-013 would open.
- **FR-102**: A platform the user does not belong to MUST show a preview without the shell:
  - its logo, and its name (or key, shown without waiting)
  - "You’re not a member of {name} yet. Join it, or create a platform of your own."
  - Join {name}: the sign-in app's join, returning here
  - Create Your Own Platform: the free plan, returning through sign-in
  - Back to My Platform: the user's own home
- **FR-103**: First run:
  - An admin of a platform whose onboarding is not complete is taken to it once:
    - the name step, only for a generated key
    - sector
    - invite your team (skippable)
    - all set → Complete → home, which then holds

    A platform whose sector is set gets only the team step and the finish.

  - A member whose platform has an unanswered onboarding form is taken to it, and the final step
    introduces the platform's agent or says "You’re All Set".
  - `/onboarding` with nothing configured says so and goes home.
  - Management › Onboarding links agents at this app's onboarding route.
- **FR-104**: Trial-gated actions MUST open the SDK's plan picker, whose free plan opens the CRM's
  free checkout and returns through sign-in, except in the credit badge's own picker, which the SDK
  gives no checkout address. The credit badge (desktop) shows for an admin in
  Admin mode of a paywalled platform, or for a trial user on the community platform. Change Plan
  opens the plan picker and returns through sign-in.

**Language, copy and errors**

- **FR-110**: The CRM MUST be English only:
  - Every user-visible string, screen-reader text included, comes from one English catalog.
  - There is no language choice, detection or sync.
  - The SDK's own components are pinned to English, whatever the user's profile language.
  - The copy check fails on a key used but missing, a key no code uses, an empty value, a banned
    word, an ASCII apostrophe or `...`, or copy hard-coded in a component.
- **FR-111**: The vocabulary MUST be the CRM's own: people, organizations, deals, pipelines and
  stages, activities, tags and lead sources. What a user signs in to is a platform. No screen says
  "tenant" or "company".
- **FR-112**: Dates, times, numbers and amounts MUST be formatted in English, amounts in the
  record's currency. Relative times show the exact time on hover.
- **FR-113**: A refusal MUST read in the user's words:
  - the field's label, then a known message (invalid email or address, already in use on this
    platform, too long with the limit, required, a number, a stage of another pipeline) or the
    platform's own text, never its field names or nested error data
  - one message for a permission refusal, one for no connection, and one for a failure of the
    platform itself, saying nothing changed
  - the count, when deals still reference a record being deleted

  A failed load shows "Couldn’t load this" with the reason, never an empty state.

- **FR-114**: Loading MUST be the SDK's spinner alone: no caption (the words stay its accessible
  name) and no placeholder layout. A page shows it until its main content can paint whole, and a
  separately loading panel or tab shows it in its own frame without moving the content around it.
- **FR-115**: A save that fails offline MUST keep the record on screen and say there is no
  connection. Everything that failed to load reloads when the connection returns.

**Accessibility and rendering**

- **FR-116**: Every route MUST meet WCAG 2.1 AA:
  - every control named, its name starting with its visible text, and every dialog field named
    by its label
  - keyboard reach, with focus returned where it was
  - text contrast of 4.5:1, focus rings of 3:1
  - About buttons carrying their help as their description
  - lists of items marked as lists
  - what navigates is a link, and what acts is a button
  - edit cues, row actions and help shown on keyboard focus and on touch, never only on hover, and
    no help that exists only as a hover tooltip

  No serious or critical violation is allowed on any route, or in any dialog, menu, picker or
  sheet opened on a page with rows, colour contrast included.

- **FR-117**: Every route MUST render without console errors for an admin and for a member.

**Verification and delivery**

- **FR-120**: Every change MUST pass before it is called working:
  - typecheck
  - lint (its warning budget only ever lowered)
  - the format check
  - the copy check
  - the journey-registry check
  - the unit tests, with at least 95 % line coverage on every file the change touches
  - the production build

  Hooks are never skipped.

- **FR-121**: The journeys MUST run locally, on a production build against a throwaway platform,
  in desktop Chrome, and journey 14 on a phone too; the run is named where the feature is
  announced, and CI runs none. A feature is done only when its journeys pass there. A
  whole-app touch test is driven live in headless Chrome, one command at a time, as the QA pass
  ([QA passes](#qa-passes)).
- **FR-122**: Every checkpoint in this spec MUST be one test, titled by its id and actor-first, in
  its numbered journey. The registry lists each journey's checkpoints and the routes and code it
  covers, and its check fails when:
  - an id is missing on either side
  - a spec is unregistered
  - a route in the inventory belongs to no journey
  - the checkpoint or journey count drops

  A retired checkpoint is marked deprecated, never deleted. A known defect is marked pending.

- **FR-123**: The journeys MUST run as three accounts created by script on a throwaway platform,
  never `main`: an admin, a member holding the CRM User role, and a member holding only the CRM
  Viewer role. Credentials are never printed. Every record a journey creates is named `E2E …` and
  swept at the end of the run, and a failed sweep fails loudly. The records include the hard
  cases: a name at its length limit, emoji and non-Latin text, more rows than one page holds, and
  deals in two currencies. Journeys never send a real checkout or invitation, never log out, and
  never fake an expired session, except auth-16, which stops at the sign-in hand-off (2026-12-10).
- **FR-124**: Security checks MUST run on every pull request, and on every push to and weekly on
  the default branch:
  - a dependency audit that blocks on critical issues
  - a scan of the full history for secrets
  - an audit of the CI workflows

  Dependencies update weekly on the default branch, after a cooldown. While the new CRM is not on
  the default branch, it gets these checks through its pull requests only.

- **FR-125**: Every push to the default branch MUST cut a release: the version from commit subjects
  (fix patch, feature minor, breaking major, any other change at least a patch), a changelog
  grouped by kind, a tag and release notes. The release itself triggers no other run.
- **FR-126**: Every response MUST carry:
  - a strict referrer policy
  - no content sniffing
  - no framing by other sites
  - camera, geolocation and payment turned off (the microphone stays allowed for voice)
  - a per-request content policy, enforced outside development
- **FR-127**: The app MUST deploy to the hosted service and as a self-hosted container image
  running as a non-root user. A self-hosted platform's addresses are set when the image is built.
  Every origin the app runs on must be an allowed return origin of the platforms that sign in.

**Native apps**

- **FR-130**: The desktop (macOS, Windows, Linux) and mobile (iOS, Android) apps MUST load the
  deployed web app and hold no app logic of their own.
- **FR-131**: The desktop navigation guard MUST allow only the app's host and the platform's,
  payment and local hosts. A link elsewhere opens in the system browser.
- **FR-132**: A sign-in MUST return to the app through the app's own link scheme and through the
  sign-in app's scheme. Only the two sign-in landing paths are accepted, keeping their path and
  query.
- **FR-133**: Provider sign-in MUST use:
  - on iOS and macOS, the system's private authentication sheet
  - on Android, the system browser
  - on Windows and Linux, an app window that completes on the configured sign-in host
- **FR-134**: The mobile apps MUST respect safe areas, prevent overscroll bounce, keep the focused
  input above the keyboard, and on Android reuse the running app and go back on the back key.
- **FR-135**: Both generated mobile projects MUST be committed, so every touch test can run. A
  Windows Store package MUST build with its full icon set and the shell's version.
- **FR-136**: Every shell change MUST pass:
  - format, check and tests on Linux, macOS and Windows
  - an iOS build check
  - the Linux smoke test

  Each platform has a touch test with its checklist and a way to start it signed out.

### Changes from the first CRM

Each change is required by the constitution or fixes a defect found in the first CRM.

- Lookups from capped lists become platform searches, platform-supplied names, or FR-043's
  fallback where the platform supplies no name (Principle II):
  - the tag picker and the Tags filter, which used the first 100 tags
  - owner and member names and pickers, which used the first 200 members
  - stage names, which used the first 100 pipelines
  - History's owner, stage, source and pipeline names, which used the same capped lists
  - the deal page's pipeline, the Pipeline and Source selects and the Settings lists, which used
    the first 100 pipelines and lead sources
  - the views picker, which used the first 100 views
  - the Favorites section (now asks for 8)
  - the Deals tab (first 50), the timeline (first 100) and an organization's People tab (first 50)
    now page
- Organizations gets the Columns control People has (Principle VII).
- Double submits are fixed: a repeated Enter in New tag or the timeline composer no longer creates
  two records (Principle III).
- New tag no longer sends the last valid colour while the custom hex shown is invalid
  (Principle III).
- The owner filter's empty choice reads "Any owner". It used to read "Unassigned" while applying no
  filter (Principle III).
- Text filter chips wait for a pause and match only the field they name (Principle III).
- Other emails and phones that another tool wrote as label-and-value pairs display as "label:
  value". The first CRM showed "[object Object]". Writes stay plain values, as every writer
  stores them.
- The tag picker's create field stops at the platform's 64 characters. Address fields, other
  emails and phones keep no limit, since the platform sets none.
- An organization's People tab shows no "0 people" while loading.
- Every refused action uses one permission message. The first CRM worded 403s three ways.

- "Platform", never "organization", names what a user signs in to (Principle V). The first CRM's
  "Create your organization", "No access to this organization", "Organization key", "This
  organization", "community org", the unnamed-platform label "Organization" and six help texts
  change. The SDK's "Organizations" chooser and "Organization settings" dialog keep their words,
  since the SDK doesn't change (listed under Waiting on the Platform and the SDK).
- Loading is the SDK spinner alone everywhere (Principle I). This replaces the first CRM's
  skeleton rows and the sign-in landings' "Completing sign-in…" caption.
- The CRM is English only (rei's decision, 2026-12-01; constitution 2.0.0). It keeps one
  English catalog. Dropped from the first CRM: the Spanish, French and Chinese catalogs, the
  language sync and the four-way copy check. The SDK's components are
  pinned to English. nav-05 now proves that a non-English profile language leaves the app in
  English.
- The onboarding wizard opens full-screen in the SDK's onboarding frame, outside the shell
  (Principle I). The first CRM showed it inside the sidebar layout.
- Accessibility is checked on every route, with colour contrast gating (Principle I). The first CRM
  scanned eight pages and only reported contrast: its muted grey measured 4.39:1. Console, phone-fit
  and accessibility checks now cover the record pages, onboarding, the platform preview, the sign-in
  landings, `/join`, the error notices and the not-found page.
- Journeys run on a production build against a throwaway platform before anything is called done,
  and coverage is ≥ 95 % lines per touched file (Principle VI). Like the first CRM, CI runs no
  journeys; the first CRM gated 13 files at 85 %.
- Silent redirects say why: a member or User-mode admin sent away from Settings is told the reason,
  and ⌘K no longer offers Settings to those who cannot open it (Principle III).
- The bell follows User mode, as the Notifications page already did.
- A malformed sign-in return path opens home instead of throwing. The app root no longer lands on a
  remembered platform the user has left.
- A write on the sample opens the upgrade dialog alone. The first CRM also showed a "could not
  save" toast beside it.
- The upgrade dialog is the SDK's plan picker. The first CRM's journeys still expected "Upgrade for
  free" on an SDK that no longer shows it, and five of them failed.
- Activities sections are the platform's own queries with their own paging, so the most urgent come
  first. The first CRM grouped only the hundred most recently created in the browser
  (Principle II).
- Settings refuses an invalid Rotten after or probability with a message. The first CRM closed the
  editor silently, and saved a blank as 0. A new pipeline missing its name or code says so.
- Copy that misdescribed the product is corrected:
  - "an admin can…" where CRM Managers can too
  - a revenue-by-source breakdown that does not exist
  - deal search "by title" (it covers the description too)
  - staleness "no movement" (any change resets it)
  - "close date is cleared" (the closed date is)
  - "it starts in the first stage" (any open stage can be chosen)
  - the About footnote's "Users & roles" screen (Management's tab is Users)
- New activity logs a note as done, as its help says. An activity's end can no longer come before
  its start, a deal's value cannot be negative, and the activity dialog finds deals by search.
- A confirmation stays open when the platform refuses the action. On the deal page it used to
  close.
- A platform without a default pipeline is told so; the first CRM silently used the first pipeline
  (Principle III).
- The SDK's session-token log lines are muted in every environment; the first CRM muted them only
  in production builds (FR-018).
- Board stage totals show in the currency Home uses, as unconverted sums. The first CRM
  used the first card's currency. Changing pipeline drops a stage filter from the old pipeline, and
  the table never flashes another pipeline's deals.
- The stage pills no longer mark Won as done for a deal in a later Lost stage. The About tab's role
  names and every dialog's screen-reader "Close" come from the catalog.
- In the native apps:
  - links to hosts outside the trusted list open in the system browser instead of doing nothing
  - the Windows and Linux sign-in window completes on the configured sign-in host, not a fixed one
  - the iOS project is committed
  - the Windows Store package has its full icon set and the shell's version
- Controls a role may not use are hidden; the first CRM showed every control to every role and
  let the platform refuse (Principle IV). The journeys gain a third account, a CRM Viewer.
- User mode hides Account, as a member's menu has none. The top bar's sidebar toggle shows only on
  a phone, as in the OS; the first CRM had two on desktop. The Admin mode switch takes the first
  click after the page shows, and sidebar rows and Favorites are links (Principle I).
- The palette opens empty; the first CRM kept the last query after Escape.
- The native sign-in landing stores only the session's keys; the first CRM kept every key its
  address carried on the device (Principle IV).
- Initials are whole characters from words that start with a letter; the first CRM split emoji
  and took a title's digits.
- Reopen returns a deal to the stage it left; the first CRM sent it to the first open stage.
- A deal's Value refuses a blank or more than twelve whole digits in place, and the deal page's
  Currency offers New deal's list, the default included. The first CRM stored a blank as 0 and
  showed the platform's raw message (Principle III).
- A stage's outcome can't change while deals sit in it, and codes keep a typed dash or underscore.
  The first CRM left deals open in a Won stage, and dropped typed dashes from codes that can't be
  changed (Principle III).
- A tag's typed hex saves once, on Enter or when the field is left; the first CRM saved on every
  valid keystroke (Principle III).
- Up next's View all opens everyone's activities, as the panel lists them, and the Overdue range
  is the Overdue section's own query. The first CRM opened Mine, and its range counted from now.
- New person notes an active person with the same email, and merge candidates show their
  organization and created date. Picking the member a person is already linked to sends nothing;
  the first CRM reported it linked.
- Favorites offers the rest past eight, and History says when older changes aren't shown
  (Principle II).
- Refusals never show the platform's field names or nested error data, and a failure of the
  platform itself says nothing changed. Typed phones and other emails are checked, and the tag
  picker shows each tag's colour.
- A control's accessible name starts with its visible text (the About tab's links did not), edit
  cues and row actions show on focus and on touch, and the accessibility scan covers dialogs,
  menus, pickers and sheets opened on pages with rows (Principle I).
- The copy check also fails on a key no code uses.
- Not carried, because nothing used them:
  - the shell's platform-lock and in-app-purchase build flags (read by nothing)
  - the runtime-settings override with no loader
  - the `/version` route with no page
  - an owner filter component and its copy
  - four unused settings and several unreachable messages

### Waiting on the Platform and the SDK

What the CRM waits on outside this repository (constitution I, II and V). Each entry says what the
app does until then and what it needs. The maintainer decided on 2026-12-01 that this rebuild
changes neither the DM nor the SDK, so no pull request is planned; an entry goes only if a change
lands after all and the CRM has taken its release.

| Waiting on                                                               | The app until then                                                                      | What it needs                                                                     | Pull request |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------ |
| Owner names on rows (FR-043)                                             | owners read "User #id" (FR-043)                                                         | `owner_name` on person, organization, deal and activity rows (platform change 1)  | none planned |
| Stage and source names on deal rows (FR-043, FR-044)                     | a stage outside its loaded pipeline reads "Stage #id", a source "Source #id"            | `stage_name` and `source_name` (change 2)                                         | none planned |
| The Unscheduled section as a platform query (FR-060)                     | the section is hidden; those activities show on their records' timelines                | `schedule_from__isnull` (change 3)                                                | none planned |
| Text chips that match their field (FR-093)                               | people's and deals' per-field text chips are hidden; search stays                       | per-field `__icontains` filters (change 4)                                        | none planned |
| Done ordered by completion (FR-060, FR-064)                              | Done is ordered by last change                                                          | `done_at` set on every transition to done (change 5)                              | none planned |
| Names in History (FR-044)                                                | values read "User #id", "Stage #id", "Source #id" or "Pipeline #id"                     | names beside the raw ids in the history route (change 6)                          | none planned |
| "Platform" in the SDK's profile menu and account dialog (FR-021, FR-111) | the SDK shows "Organizations" and "Organization settings"                               | the SDK's catalog change                                                          | none planned |
| The credit badge's plan picker opening the CRM's checkout (FR-104)       | the badge's own picker passes no checkout address                                       | `checkoutUrl` on the SDK's `CreditBalance`                                        | none planned |
| The SDK's prompt-gallery dialog closing cleanly                          | `components/radix-pointer-events-guard.tsx` clears the `pointer-events: none` it leaves | the SDK fix                                                                       | none planned |
| The SDK no longer logging session tokens (FR-018)                        | the SDK's token log lines are muted in every environment                                | the SDK fix                                                                       | none planned |
| The SDK's muted grey passing contrast (FR-116)                           | the CRM's copy of the SDK styles uses a darker grey                                     | the SDK and base change                                                           | none planned |
| The SDK depending on the Tauri packages it imports                       | the CRM lists `@tauri-apps/api` and `@tauri-apps/plugin-os` as its own dependencies     | web-utils declaring them as dependencies, not optional peers                      | none planned |
| Totals by currency (FR-051, FR-071)                                      | stage totals and Home's money figures add currencies unconverted, in the top one        | a currency filter on deals, or per-currency totals on the board and overview      | none planned |
| History's actor by name (FR-044)                                         | the actor reads as the platform's username                                              | the actor's name in the history route                                             | none planned |
| Tag changes in History (FR-044)                                          | attaching or detaching a tag leaves no History entry                                    | history kept for tag attach and detach                                            | none planned |
| The person a duplicate was merged into (FR-039)                          | a merged duplicate reads Inactive, with no link to that person                          | the merge recorded on the duplicate                                               | none planned |
| A sign-in only this browser started (FR-012)                             | an address carrying someone else's session signs this browser in as them                | a value the sign-in app issues and the landing checks on return                   | none planned |
| The SDK's sign-in landing storing only the session (FR-012)              | the SDK's web landing stores every key its address carries                              | the SDK fix                                                                       | none planned |
| Alerts showing this app's templates by name (FR-096)                     | Alerts lists LMS and agent templates by internal names                                  | per-app templates with display names                                              | none planned |
| A dead session answered 401 on every view (FR-018)                       | a 403 first asks a view that answers a dead token 401 whether the session holds (R16)   | the DM answering an expired or revoked token 401 everywhere (iblai-platform#3111) | none planned |
| The SDK clearing its failed-join mark after a sign-in (FR-018)           | a failed join asks whether the session holds before the 403 notice (R16)                | web-utils clearing `tenant_access_attempt_<platform>` once a sign-in succeeds     | none planned |
| A member's inbox asking nothing it can't have (FR-096)                   | a member's Notifications logs a 403 for the send dialog's recipient list                | the SDK mounting its send dialog only for those who can send                      | none planned |
| The SDK's own names for its controls (FR-116)                            | the profile button reads "More options"; two info buttons name another field            | the SDK fix                                                                       | none planned |
| Names in Management's Users table (FR-116)                               | cells are named by a raw key, and a nameless user's controls end mid-phrase             | the SDK fix                                                                       | none planned |
| The phone sheet's title and close control (FR-020)                       | the sheet is a dialog titled "Sidebar", closed only by "Collapse sidebar"               | the SDK fix                                                                       | none planned |
| Onboarding copy about agents (FR-103)                                    | the SDK's wizard offers to suggest agents and to collaborate on agents                  | the SDK's copy, or a prop for it                                                  | none planned |
| One main landmark on Notifications (FR-116)                              | the SDK's panel brings a second main landmark inside the shell's                        | the SDK fix                                                                       | none planned |
| A platform's own logo, or none (FR-020)                                  | a platform without a logo shows ibl.ai's under its own name                             | the logo route saying there is none                                               | none planned |
| Service accounts in member search (FR-043)                               | owner pickers list the platform's service accounts by username                          | the members route leaving them out                                                | none planned |
| The credit badge's visible label (FR-104)                                | the SDK's badge is an icon whose words are only its accessible name                     | the SDK fix                                                                       | none planned |
| The inbox list on the content line (FR-027)                              | the SDK's inbox list starts at the main column's edge, 24 px left of the title          | the SDK fix                                                                       | none planned |
| The bell's menu closing on View all (FR-096)                             | `components/crm/top-bar.tsx` mounts a fresh bell after View all, closing the menu       | the SDK fix (it closes on a single notification already)                          | none planned |

### Key Entities

- **Platform**: an ibl.ai organization a user signs in to and switches between, identified by its
  key in the address. It has a name, a logo, an admin list and a CRM role per member. The
  community platform (`main`) hosts the sample.
- **Member**: a platform user. They have a name and a username (an email for those allowed to see
  one), a CRM role (Viewer, User, Manager, Inviter), and admin status on that platform.
- **Person**: a contact, with a name, a primary email, other emails, phones, a job title, an
  organization, an owner, a lifecycle stage (Lead, Qualified, Opportunity, Customer, Churned), an
  external id, tags, an active flag and an optional linked member.
- **Organization**: an account, with a name (unique on the platform), an address (street, city,
  state or region, postal code, country), an owner and tags. It has people, deals and activities.
- **Pipeline**: an ordered set of stages, with a name, a fixed code, a default flag (one per
  platform) and a rotten threshold in days.
- **Stage**: a step of a pipeline, with a name, a fixed code, an order, a win probability (0–100)
  and an outcome (in flight, won, lost; one of each closed outcome per pipeline).
- **Lead source**: where a deal came from, with a name and a fixed code.
- **Deal**: an opportunity for one person (and optionally an organization), in one pipeline and
  stage. It has a title, a value and currency, a source, an expected close, an owner, tags and a
  description. The platform keeps its status, closed date, lost reason and staleness.
- **Activity**: a call, meeting, email, note, task, lunch or deadline, attached to a person, an
  organization or a deal. It has a title, details, a start and end, a location, an owner, a
  reminder and a done state.
- **Tag**: a coloured label (name unique on the platform), shared by people, organizations and
  deals.
- **Saved view**: a user's named way of looking at one list, with its filters, one sort, its
  columns and (for deals) its layout.
- **Favorite**: a user's starred person, organization or deal.
- **History entry**: who changed what on a record and when, with the old and new values.
- **Notification**: an inbox item or platform alert for a user.
- **Overview**: the platform's figures for Home: counts, values, won and lost by month, stage
  totals and activities due.
- **Sample**: the synthetic data shown on the community platform, rebuilt daily for each visitor.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100 % of the routes in the route inventory are exercised by at least one passing
  checkpoint in a named local journey run.
- **SC-002**: All checkpoints listed in this spec (the first CRM's 177, plus the new ones) pass
  on desktop Chrome, journey 14's on a phone too, before the feature is called done.
- **SC-003**: Every route, and every dialog, menu, picker and sheet the journeys open on it, shows
  zero serious or critical accessibility violations, colour contrast included, and zero console
  errors for an admin and for a member.
- **SC-004**: 100 % of user-visible strings come from the English catalog, with zero banned words
  and zero ASCII apostrophes.
- **SC-005**: Every file a change touches has at least 95 % of its lines covered by unit tests.
- **SC-006**: A first-time user can create a person, open a deal for them and log a call in under
  three minutes, without help; the staging touch test's run, driven by on-screen labels alone,
  stands in for that user.
- **SC-007**: Once data is on the platform, Home's figures and every list's first page appear
  within three seconds of opening them, measured unthrottled in the staging touch test, which
  records each list's count beside its time.
- **SC-008**: No behavior of the first CRM 1.9.2 is missing, except those listed under
  [Changes from the first CRM](#changes-from-the-first-crm) or
  [Waiting on the Platform and the SDK](#waiting-on-the-platform-and-the-sdk).
- **SC-009**: Each of the five native apps completes a password sign-in and a Google sign-in and
  returns to the app, on its touch checklist, and the shell smoke test passes on every shell change.
- **SC-010**: No list, picker or name in the app depends on a capped list, except History, which
  shows the platform's newest 200 changes and says so (FR-044). A record, tag, member, view or
  favorite beyond the first page is found, named and paged (ppl-23, ppl-25, org-10, act-13,
  view-10, nav-21).
- **SC-011**: Every finding of every QA pass in [qa.md](qa.md) has a disposition, and none rated
  High is without a fix or a recorded decision when the feature is called done.

## Assumptions

- The first CRM is iblai/crm at 76078ab (release 1.9.2, 2026-11-30). Its 19 journeys and 177
  checkpoints, its documentation and its code were read for this spec. Implementation facts are in
  [first-crm-reference.md](first-crm-reference.md).
- The platform's CRM serves in production:
  - people, with invite, link to user and merge
  - organizations
  - pipelines with stages and reordering
  - lead sources
  - deals, with the board, stage moves, win and loss
  - activities, with done
  - tag attach and detach on people, organizations and deals
  - favorites, saved views, search, the overview, record history and the member list

  Every request is scoped to the platform by the signed-in session. The CRM sends no app scope
  (it is the platform's default CRM).

- Where an existing platform route lacks what a requirement needs, the feature that needs it stays
  out and is listed under
  [Waiting on the Platform and the SDK](#waiting-on-the-platform-and-the-sdk) (Principle II): the
  maintainer decided on 2026-12-01 that this rebuild changes no DM route. The audit of production
  (DM `origin/v2` at 13d993af1, CRM app 1.4.1) found no need for a new route, and six changes to
  existing routes that would close the gaps:
  - owner names on person, organization, deal and activity rows
  - stage and source names on deal rows
  - an unscheduled filter for activities
  - per-field text filters for people and deals
  - a completion time recorded however an activity is marked done
  - names beside the raw ids in record history

  The full list is in [contracts/platform-api.md](contracts/platform-api.md).

- The SDK is pinned to one exact version (3.1.0 in the first CRM, 3.6.0 here). SDK gaps, such as the SDK's own
  "Organization" wording, stay as they are and are listed: this rebuild changes no SDK
  (constitution 2.4.0).
- The sign-in app knows the CRM as the `crm` app. The native apps return through the `iblai-crm`
  scheme. Every origin the CRM runs on is an allowed return origin of the platforms that sign in.
- The new CRM keeps the first CRM's identity: the name "ibl.ai/crm" (the native app "CRM"), the
  sign-in app key, the native scheme and the native identifiers. When it replaces the first CRM's
  deployment is a release decision outside this spec.
- The staging host is `crm.iblai.me`, and the native shells load it. The production host
  `crm.ibl.ai` comes later.
- Native installers are built by hand, as in the first CRM since 1.9.1. Signed release pipelines
  are out of scope until the production host is live.
- The journey accounts exist on the throwaway platform, their credentials only on the machine that
  runs the journeys.
- Data retention, backups and permission enforcement belong to the platform.
