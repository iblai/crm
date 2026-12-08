# ibl.ai/crm E2E coverage — user journey checklist

> Last updated: 2026-12-08 | 240 checkpoints (240 covered, 0 pending, 0 deprecated) | 20 journeys | 100% covered | Auth: admin + member storageState

## How this works

Each **checkpoint** is one test in a journey spec; its id heads the test title (`ppl-01: …`).
`e2e/coverage.json` is the registry, and this checklist is generated from it: after changing the
registry, `node e2e/scripts/check-journey-coverage.mjs --write` rewrites both, and `pnpm test`
fails while either is stale. The same check matches the ids in the registry and the specs both
ways, puts every route and every file under `app/` but the layouts in some journey, and holds the
suite to 6 checkpoints per 1,000 app lines and 95 % of app lines reached from the visited pages.
`--no-regress` compares the counts with the merge base of `BASE_BRANCH`.

When a page, dialog, button or flow changes:

1. Add or update the checkpoint in `coverage.json` (or start a new numbered journey), then `--write`
2. Write the test, its id first in the title
3. A known app defect is `// fixme:` with `test.fixme`, and `pending` in the registry
4. Never delete a checkpoint: a retired surface becomes `deprecated`

The journeys run as the three accounts `pnpm e2e:accounts` creates on a throwaway platform (an
admin, a member holding the CRM User role and one holding only the CRM Viewer role); every record
they create is `E2E`-prefixed and swept at the end of the run.

---

## Journey 1: Authentication (15 checkpoints) — `journeys/01-authentication.spec.ts`

**Routes:** `/`, `/sso-login-complete`, `/mobile-sso-login`, `/api/auth-redirect`, `/join`, `/error/[code]`

**Source files:** `app/page.tsx`, `components/tenant-redirect.tsx`, `app/join/page.tsx`, `app/error/[code]/page.tsx`, `app/mobile-sso-login/page.tsx`, `app/api/auth-redirect/route.ts`, `providers/iblai-providers.tsx`, `lib/iblai/auth-utils.ts`, `lib/iblai/auth-redirect.ts`, `lib/iblai/tenant.ts`, `components/notice-card.tsx`, `app/sso-login-complete/page.tsx`, `lib/iblai/sso-redirect.ts`

- [x] auth-01 admin opens the app root and lands on the organization's home
- [x] auth-02 the sign-in stored both tokens and the organization list
- [x] auth-03 the URL's organization is the session's current organization
- [x] auth-04 a visitor without a session is sent to the Auth SPA with a way back
- [x] auth-05 /join shows the create-your-platform notice
- [x] auth-06 the 403 and 404 pages name the problem and offer a way home
- [x] auth-07 an unknown error code falls back to the generic title
- [x] auth-08 the auth-redirect hop refuses any target but the Auth SPA
- [x] auth-09 a malformed or missing native sign-in payload lands on the 400 page
- [x] auth-10 /join's Create your platform opens the $0 checkout that returns to this app
- [x] auth-11 back from the $0 checkout on the community organization's session, the SDK moves the admin to their own
- [x] auth-12 the sign-in landing with nothing in its URL leads to the error page
- [x] auth-13 admin returns from sign-in with a malformed saved path and reaches home
- [x] auth-14 admin whose remembered platform they have left lands on one they belong to
- [x] auth-15 the native sign-in landing stores only the session's keys from its payload

---

## Journey 2: Shell and Navigation (21 checkpoints) — `journeys/02-shell-navigation.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/people/[id]`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `any unknown path`, `/manifest.webmanifest`, `every response`

**Source files:** `app/platform/[tenantKey]/layout.tsx`, `components/crm/app-sidebar.tsx`, `components/crm/nav-row.tsx`, `components/crm/top-bar.tsx`, `components/crm/breadcrumbs.tsx`, `components/crm/user-menu.tsx`, `components/crm/admin-mode.tsx`, `components/crm/admin-mode-switch.tsx`, `components/crm/account-sheet.tsx`, `components/crm/page-header.tsx`, `app/manifest.ts`

- [x] nav-01 admin clicks every sidebar row and reaches its page
- [x] nav-02 the breadcrumb roots at the organization and ends at the page
- [x] nav-03 admin collapses the sidebar to the rail and expands it back
- [x] nav-04 the profile menu offers Profile, Account and Log Out
- [x] nav-05 with a Spanish profile language, every screen and the SDK's parts stay in English
- [x] nav-06 User mode hides Settings and Management, survives a reload and bounces /settings home, saying why
- [x] nav-07 the footer's Management opens the organization settings on Management, not a page
- [x] nav-08 the footer's Secrets, API and Advanced open the organization settings on their page and Support links out
- [x] nav-09 the top bar holds the Admin mode switch, the bell and the profile in the OS's order, 64 px tall, without overflow
- [x] nav-10 Organizations opens the sign-in app's chooser in its own tab and this tab stays put
- [x] nav-11 the browser tab names the page, the record and the not-found page
- [x] nav-12 visitor finds the web app manifest naming the CRM, its icons and the page's one theme colour
- [x] nav-13 visitor gets the security headers on every response and an enforced content policy on pages
- [x] nav-14 visitor's every page declares English as its language
- [x] nav-15 admin on an unnamed platform reads Platform and its short key in the breadcrumb, the profile and the switch-back message
- [x] nav-16 on every page route, the header, the toolbar and the first row start on one left edge and the right cluster ends on its twin
- [x] nav-17 admin in User mode finds the member's profile menu, with no Account
- [x] nav-18 admin's desktop shell has the sidebar's own toggle only, none in the top bar
- [x] nav-19 admin's one click on the Admin mode switch, as soon as a page shows, changes the mode
- [x] nav-20 admin finds every sidebar row and favorite a link to its page
- [x] nav-21 admin with more than eight favorites finds Favorites ending in Show N more, which lists the rest

---

## Journey 3: Command Palette (9 checkpoints) — `journeys/03-command-palette.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/people/[id]`, `/platform/[tenantKey]/activities`

**Source files:** `components/crm/command-palette.tsx`

- [x] pal-01 ⌘K opens the palette with the search focused
- [x] pal-02 the Go to group reaches People
- [x] pal-03 the New person item opens the dialog, which creates the person
- [x] pal-04 typing a name finds the person through server search and opens it
- [x] pal-05 a query that matches nothing says so and lists nothing
- [x] pal-06 Escape closes the palette
- [x] pal-07 typing a page's name and Enter opens that page
- [x] pal-08 closing the palette puts the focus back on Search
- [x] pal-09 admin's palette closed with Escape after a search opens again on an empty search

---

## Journey 4: People (30 checkpoints) — `journeys/04-people.spec.ts`

**Routes:** `/platform/[tenantKey]/people`, `/platform/[tenantKey]/people/[id]`

**Source files:** `app/platform/[tenantKey]/people/page.tsx`, `app/platform/[tenantKey]/people/[id]/page.tsx`, `components/crm/people/people-table.tsx`, `components/crm/people/person-dialog.tsx`, `components/crm/people/person-invite-dialog.tsx`, `components/crm/people/person-link-user-dialog.tsx`, `components/crm/people/person-merge-dialog.tsx`, `components/crm/people/deals-mini-table.tsx`, `components/crm/people/crm-error.ts`, `components/crm/inline-field.tsx`, `components/crm/history-tab.tsx`, `components/crm/favorite-button.tsx`, `components/crm/favorites-section.tsx`, `components/crm/tag-picker.tsx`, `components/crm/tag-chip.tsx`, `components/crm/pagination-bar.tsx`, `components/crm/confirm-dialog.tsx`, `components/crm/badges.tsx`, `components/crm/entity-avatar.tsx`, `components/crm/owner-select.tsx`

- [x] ppl-01 admin creates a person and lands on the record
- [x] ppl-02 the People list finds the person and its row opens the record
- [x] ppl-03 an inline edit of the job title shows up in the History tab
- [x] ppl-04 starring the person lists it under the sidebar's Favorites
- [x] ppl-05 the lifecycle select moves the person to Qualified
- [x] ppl-06 the tag picker creates a tag and attaches it
- [x] ppl-07 Invite to platform needs an email, then opens the invitation confirm
- [x] ppl-08 More actions offers link, merge and delete; Link to user opens its dialog
- [x] ppl-09 merging a duplicate folds it into the person
- [x] ppl-10 a person with a deal cannot be deleted until the deal goes
- [x] ppl-11 the pagination bar counts the matching people
- [x] ppl-12 admin deletes the person and the list no longer finds them
- [x] ppl-13 the invitation offers Invite as admin to an admin in Admin mode only
- [x] ppl-14 New person keeps Create disabled without a name and refuses a malformed email, sending nothing
- [x] ppl-15 a double click on Create person makes one person
- [x] ppl-16 New person's Name stops at the server's 255-character limit
- [x] ppl-17 a person's email is a link of its own, and Edit Email opens the editor
- [x] ppl-18 a long name keeps the delete question’s buttons on screen
- [x] ppl-19 one Enter in an inline editor saves once
- [x] ppl-20 a refused save keeps the editor and its text, and names the field in the user’s words
- [x] ppl-21 Lifecycle is one named select, in Details; the header only shows the stage
- [x] ppl-22 an open editor is named after its field, and Escape, Enter and Tab keep the focus on the page
- [x] ppl-23 a tag beyond the platform's first hundred is found through its search, in the tag picker and the Tags filter
- [x] ppl-24 Enter twice in the timeline composer logs one activity
- [x] ppl-25 the Deals tab and the timeline page through every record, every owner read as “User #id”
- [x] ppl-26 admin re-picking the member a person is linked to sends nothing, and the dialog says they are already linked
- [x] ppl-27 admin's malformed email or phone without digits is refused where it is typed, in the CRM's words, and nothing is sent
- [x] ppl-28 admin typing an active person's email into New person sees a note linking to them, and Create still works
- [x] ppl-29 admin's merge candidates each show their email, organization and created date
- [x] ppl-30 admin sees whole-character initials for a name with emoji and non-Latin letters, in the list, on the record and among merge candidates

---

## Journey 5: Organizations (10 checkpoints) — `journeys/05-organizations.spec.ts`

**Routes:** `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/organizations/[id]`

**Source files:** `app/platform/[tenantKey]/organizations/page.tsx`, `app/platform/[tenantKey]/organizations/[id]/page.tsx`, `components/crm/organizations/organization-dialog.tsx`, `components/crm/organizations/organizations-table.tsx`, `components/crm/activity-timeline.tsx`, `components/crm/search-picker.tsx`

- [x] org-01 admin creates an organization and lands on the record
- [x] org-02 the Organizations list finds it and its row opens the record
- [x] org-03 Add person creates a contact attached to the organization
- [x] org-04 a timeline note lands in the history and the History tab lists the creation
- [x] org-05 the street is edited inline
- [x] org-06 the Deals tab opens a deal for the organization's contact and lists it
- [x] org-07 admin deletes the organization
- [x] org-08 an organization's name is a link: Tab reaches it, Enter opens the organization
- [x] org-09 Location hides in Columns, and shows again
- [x] org-10 the People tab shows no count until the platform's arrives, then pages through every person

---

## Journey 6: Deals (24 checkpoints) — `journeys/06-deals.spec.ts`

**Routes:** `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/deals/[id]`

**Source files:** `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/deals/[id]/page.tsx`, `components/crm/deals/deal-dialog.tsx`, `components/crm/deals/deal-board.tsx`, `components/crm/deals/deal-card.tsx`, `components/crm/deals/deals-table.tsx`, `components/crm/deals/lost-dialog.tsx`, `components/crm/deals/stage-stepper.tsx`, `components/crm/deals/owner-avatar.tsx`, `components/crm/deals/use-lookups.ts`, `lib/crm/deals.ts`, `components/crm/search-picker.tsx`

- [x] deal-01 admin creates a deal for a person from the Deals page
- [x] deal-02 the board shows the new deal in the first stage
- [x] deal-03 the card's menu moves the deal to the next stage
- [x] deal-04 the Table layout lists the deal and the choice survives a reload
- [x] deal-05 the deal page moves, loses, reopens and wins the deal
- [x] deal-06 the Activity tab logs a call on the deal, done now, and Activities lists it under Done
- [x] deal-07 the History tab records the stage changes
- [x] deal-08 the board's owner filter narrows the request
- [x] deal-09 admin deletes the deal
- [x] deal-10 on the board, Lost asks why and a reopen or Won asks first; nothing moves before
- [x] deal-11 the deal page changes the person and, while open, the pipeline
- [x] deal-12 Mark won asks first, naming the deal, and Cancel keeps it open
- [x] deal-13 a deal's title in the Table layout is a link: Tab reaches it, Enter opens the deal
- [x] deal-14 a deal title stops at 255 characters, and a toast that repeats it stays short
- [x] deal-16 on the deal page, a click on a formatted value opens its editor
- [x] deal-17 every select in the deal page's Details has a name
- [x] deal-18 New deal drops the stage when the pipeline picked has none open
- [x] deal-19 the board of a pipeline without stages says so, not “No deals yet”
- [x] deal-20 a stage's “N more deals” lists that stage's deals in the table
- [x] deal-21 a move the platform refuses puts the card back in its stage and says why
- [x] deal-22 on a platform without a default pipeline, Deals and New deal say so and pick none
- [x] deal-23 admin's cleared, negative or thirteen-digit Value is refused where it is typed, and nothing is sent
- [x] deal-24 admin's Reopen names the stage the deal left and returns it there
- [x] deal-25 admin's deal page offers New deal's currencies, the configured default first

---

## Journey 7: Activities (14 checkpoints) — `journeys/07-activities.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/activities`

**Source files:** `app/platform/[tenantKey]/activities/page.tsx`, `components/crm/activities/activity-dialog.tsx`, `components/crm/activity-icon.tsx`, `lib/crm/activities.ts`

- [x] act-01 admin schedules a task for a person from the Activities page
- [x] act-02 the task is listed under Upcoming for tomorrow
- [x] act-03 the owner scope switches between Mine and Everyone
- [x] act-04 the status filter asks for done, open or every activity
- [x] act-05 the date range narrows the schedule window
- [x] act-06 the dashboard's Up next lists the task
- [x] act-07 the row's Edit button renames the task
- [x] act-08 Mark as done moves the task to the Done section
- [x] act-09 admin deletes the task
- [x] act-10 without the session's user id, Mine says so instead of listing everyone's
- [x] act-11 deleting an activity hands the focus to the next one, not the page
- [x] act-12 the Activities sections are lists of items, each row an item of its list
- [x] act-13 with more activities than one page holds, each section is the platform's own query, most urgent first, Done by last change, with its own count and paging
- [x] act-14 admin's Overdue range lists the Overdue section's activities, and not one scheduled earlier today

---

## Journey 8: Tags (7 checkpoints) — `journeys/08-tags.spec.ts`

**Routes:** `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/people`

**Source files:** `app/platform/[tenantKey]/tags/page.tsx`, `components/crm/tags/tag-dialog.tsx`, `components/crm/tags/tag-color-picker.tsx`

- [x] tag-01 admin creates a tag from the Tags page
- [x] tag-02 the search finds the tag and says when nothing matches
- [x] tag-03 the colour picker recolours the tag
- [x] tag-04 the People list filters by the tag
- [x] tag-05 admin deletes the tag
- [x] tag-06 admin gets one tag for Enter pressed twice, and Create stays disabled while the hex is invalid
- [x] tag-07 admin's typed hex saves once, on Enter or when the field is left, and never per keystroke

---

## Journey 9: Saved Views (10 checkpoints) — `journeys/09-saved-views.spec.ts`

**Routes:** `/platform/[tenantKey]/people`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`

**Source files:** `components/crm/view-bar.tsx`, `components/crm/simple-select.tsx`, `lib/crm/views.ts`

- [x] view-01 admin sorts by name and saves the list as a view
- [x] view-02 switching to All clears the sort and the view brings it back
- [x] view-03 a lifecycle filter is saved into the view
- [x] view-04 the Columns picker hides the job title column
- [x] view-05 Clear filters drops the filter chips
- [x] view-06 admin deletes the view
- [x] view-07 Delete view asks first, naming the view, and Cancel keeps it
- [x] view-08 on Organizations and on Deals, a view saved with a filter and a sort restores both
- [x] view-09 the Organizations Name chip sends one request once typing pauses, and every row's name matches
- [x] view-10 with more saved views than one page holds, typing a view's name finds it through the platform's search

---

## Journey 10: Settings (13 checkpoints) — `journeys/10-settings.spec.ts`

**Routes:** `/platform/[tenantKey]/settings`

**Source files:** `app/platform/[tenantKey]/settings/page.tsx`, `components/crm/settings/pipelines-tab.tsx`, `components/crm/settings/lead-sources-tab.tsx`, `components/crm/settings/about-tab.tsx`, `components/crm/settings/utils.ts`, `lib/crm/permissions.ts`

- [x] set-01 the tabs switch with the ?tab= query
- [x] set-02 admin creates a pipeline and adds two stages
- [x] set-03 Make default marks the pipeline and the original is restored
- [x] set-04 admin deletes a stage
- [x] set-05 admin deletes the pipeline
- [x] set-06 admin creates and deletes a lead source
- [x] set-07 About shows the organization key and the CRM roles, and Manage roles opens Management
- [x] set-08 deleting a stage or the pipeline asks first, and Cancel keeps both
- [x] set-09 the default pipeline, where new deals land, offers no Delete
- [x] set-10 a pipeline takes one Won stage: the second is refused in Add stage
- [x] set-11 Rotten after or a stage probability out of range is refused in place, and nothing is sent
- [x] set-12 admin's outcome change on a stage that holds deals is refused in place, saying how many to move first
- [x] set-13 admin's typed dashes and underscores stay in every Code field

---

## Journey 11: Home Dashboard (8 checkpoints) — `journeys/11-dashboard.spec.ts`

**Routes:** `/platform/[tenantKey]`

**Source files:** `app/platform/[tenantKey]/page.tsx`, `components/crm/dashboard/deals-by-stage-chart.tsx`, `components/crm/dashboard/onboarding-card.tsx`, `components/crm/dashboard/panel.tsx`, `components/crm/dashboard/recent-lists.tsx`, `components/crm/dashboard/up-next-list.tsx`, `components/crm/dashboard/use-dashboard-data.ts`, `components/crm/dashboard/won-lost-chart.tsx`, `components/crm/stat-card.tsx`, `components/crm/info-tip.tsx`

- [x] dash-01 admin sees the six stat cards
- [x] dash-02 the period select asks the overview for that window
- [x] dash-03 the header actions open the deal, activity and person dialogs
- [x] dash-04 the panels render with their links
- [x] dash-05 an organization without records gets the onboarding card
- [x] dash-06 every About button on the home carries its help as an accessible description
- [x] dash-07 at 1280 px every stat label shows in full
- [x] dash-08 admin's Up next View all opens Activities for Everyone, as the panel is

---

## Journey 12: Notifications (6 checkpoints) — `journeys/12-notifications.spec.ts`

**Routes:** `/platform/[tenantKey]/notifications[/id]`

**Source files:** `app/platform/[tenantKey]/notifications/[[...id]]/page.tsx`

- [x] notif-01 the footer's Notifications opens the inbox page with the SDK panel
- [x] notif-02 the bell's dropdown links to the inbox
- [x] notif-03 Create new notification opens the builder, and Escape closes it with nothing sent
- [x] notif-04 in User mode the admin's Notifications shows the Inbox only, with no Alerts tab and no send tools
- [x] notif-05 switching to User mode while on Alerts leaves the Inbox only
- [x] notif-06 in User mode the admin's bell shows what a member sees: the inbox, no admin tools

---

## Journey 13: Member View (11 checkpoints) — `journeys/13-member-view.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/notifications[/id]`

**Source files:** `app/platform/[tenantKey]/layout.tsx`, `components/crm/admin-mode-switch.tsx`, `lib/crm/permissions.ts`, `hooks/use-members.ts`

- [x] mem-01 member lands on home with the six rows
- [x] mem-02 member sees no Settings, no Admin mode switch and no Management
- [x] mem-03 /settings sends the member home, saying why
- [x] mem-04 member creates and deletes a person
- [x] mem-05 the member's profile menu has no Account item
- [x] mem-06 ⌘K's Go to offers the member no Settings
- [x] mem-07 a member sees each person's owner as “User #id”, with no 403 and no console error
- [x] mem-08 a member's Notifications shows the Inbox only, with no Alerts tab and no send tools
- [x] mem-09 viewer finds nothing to create, edit, delete, merge, link, invite, tag or move a stage, and keeps the star and saved views
- [x] mem-10 viewer's writes sent outside the screens are refused by the platform
- [x] mem-11 viewer stars a person and saves a view, and both are still there after a reload

---

## Journey 14: Mobile View (10 checkpoints) — `journeys/14-mobile-view.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/notifications[/id]`

**Source files:** `app/platform/[tenantKey]/page.tsx`, `app/platform/[tenantKey]/people/page.tsx`, `app/platform/[tenantKey]/organizations/page.tsx`, `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `app/platform/[tenantKey]/notifications/[[...id]]/page.tsx`, `components/crm/app-sidebar.tsx`, `components/crm/top-bar.tsx`, `components/crm/organizations/organization-dialog.tsx`

- [x] mob-01 every page fits a phone without sideways overflow
- [x] mob-02 the sidebar sheet reaches People and closes
- [x] mob-03 the sheet's Search gives way to the search palette
- [x] mob-04 the dashboard actions are in view and open their dialog
- [x] mob-05 a tall dialog scrolls to its submit button on a short screen
- [x] mob-06 the home page scrolls as one document under a touch on its header
- [x] mob-07 the sheet carries the Admin mode switch and no language select
- [x] mob-08 tapping an About button shows its help
- [x] mob-09 every record page, onboarding, the preview, the sign-in landings, /join, the notices and not-found fit a phone
- [x] mob-10 on a phone, an activity row's Edit is in view without a tap on the row

---

## Journey 15: Error States (8 checkpoints) — `journeys/15-error-states.spec.ts`

**Routes:** `/platform/[tenantKey]/people`, `/platform/[tenantKey]/people/[id]`, `/platform/[tenantKey]/organizations/[id]`, `/platform/[tenantKey]/deals/[id]`, `any unknown path`

**Source files:** `app/platform/[tenantKey]/people/[id]/page.tsx`, `app/platform/[tenantKey]/organizations/[id]/page.tsx`, `app/platform/[tenantKey]/deals/[id]/page.tsx`, `components/crm/empty-state.tsx`, `components/crm/load-error.tsx`, `lib/crm/api.ts`, `lib/crm/errors.ts`, `app/not-found.tsx`, `components/crm/error-view.tsx`

- [x] err-01 an unknown person shows the not-found state
- [x] err-02 an unknown organization shows the not-found state
- [x] err-03 an unknown deal shows Deal not found
- [x] err-04 a failing list and a refused write surface their messages
- [x] err-05 an unknown route shows the app's own not-found page, with Go home and no sign-out
- [x] err-06 a save that fails offline keeps the record on screen
- [x] err-07 what failed to load offline loads again once the connection is back
- [x] err-08 admin's save the platform itself fails on says it couldn't, nothing changed, and the control tries again

---

## Journey 16: UI Render Console Errors (3 checkpoints) — `journeys/16-ui-render-console-errors.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/notifications[/id]`

**Source files:** `app/platform/[tenantKey]/page.tsx`, `app/platform/[tenantKey]/people/page.tsx`, `app/platform/[tenantKey]/organizations/page.tsx`, `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `app/platform/[tenantKey]/notifications/[[...id]]/page.tsx`

- [x] con-01 every page renders for the admin without console errors
- [x] con-02 every page renders for the member without console errors
- [x] con-03 admin and member render the record pages, onboarding, the preview, the sign-in landings, /join, the notices and not-found without console errors

---

## Journey 17: Accessibility (8 checkpoints) — `journeys/17-accessibility-wcag.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/notifications[/id]`

**Source files:** `app/platform/[tenantKey]/page.tsx`, `app/platform/[tenantKey]/people/page.tsx`, `app/platform/[tenantKey]/organizations/page.tsx`, `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `app/platform/[tenantKey]/settings/page.tsx`, `app/platform/[tenantKey]/notifications/[[...id]]/page.tsx`

- [x] a11y-01 every page has no serious or critical axe violations, colour contrast included
- [x] a11y-02 a People row holds a link to its person
- [x] a11y-03 dialog fields are named by their labels, never by the help beside them
- [x] a11y-04 a sidebar row's focus ring has 3:1 contrast with the sidebar
- [x] a11y-05 every page route of the inventory, the platform preview included, has no serious or critical axe violations
- [x] a11y-06 each loading screen, held open by a stalled request, is the spinner alone with an accessible name
- [x] a11y-07 admin's every open dialog, menu, picker, sheet and the palette, on a page with rows, has no serious or critical axe violations, colour contrast included
- [x] a11y-08 admin finds every control named from its visible text, and edit cues shown on keyboard focus

---

## Journey 18: Sample Data (7 checkpoints) — `journeys/18-sample-data.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/people/[id]`, `/platform/[tenantKey]/organizations`, `/platform/[tenantKey]/deals`, `/platform/[tenantKey]/activities`, `/platform/[tenantKey]/tags`, `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/leads`

**Source files:** `app/platform/[tenantKey]/page.tsx`, `app/platform/[tenantKey]/people/page.tsx`, `app/platform/[tenantKey]/people/[id]/page.tsx`, `app/platform/[tenantKey]/organizations/page.tsx`, `app/platform/[tenantKey]/deals/page.tsx`, `app/platform/[tenantKey]/activities/page.tsx`, `app/platform/[tenantKey]/tags/page.tsx`, `components/house/sample-notice.tsx`, `components/house/upgrade-modal.tsx`, `lib/crm/sample/respond.ts`, `lib/crm/permissions.ts`, `app/platform/[tenantKey]/leads/page.tsx`, `components/crm/leads/lead-search.tsx`, `components/crm/leads/lead-results.tsx`, `lib/crm/sample/data.ts`

- [x] smp-01 home carries the sample notice and the sample's recent deals
- [x] smp-02 People lists the sample people and a person's record opens
- [x] smp-03 Organizations, Deals, Activities and Tags show the sample's rows
- [x] smp-04 creating a person opens the plan picker alone, and reaches no platform
- [x] smp-05 the sample is everyone's to administer: the Settings row and the Admin mode switch
- [x] smp-06 the notice's Create Your Platform offers Choose Free, the CRM's $0 checkout
- [x] smp-07 Find leads shows the sample's search and its people, and a search opens the plan picker alone

---

## Journey 19: House (16 checkpoints) — `journeys/19-house.spec.ts`

**Routes:** `/platform/[tenantKey]`, `/platform/[tenantKey]/people`, `/platform/[tenantKey]/onboarding[/agentId]`

**Source files:** `app/platform/[tenantKey]/onboarding/[[...agentId]]/page.tsx`, `components/house/first-run-gate.tsx`, `components/house/onboarding-page.tsx`, `components/house/organization-preview.tsx`, `components/house/sample-notice.tsx`, `components/house/upgrade-modal.tsx`, `components/house/credit-badge.tsx`, `components/crm/app-sidebar.tsx`, `components/crm/top-bar.tsx`, `components/crm/account-sheet.tsx`, `lib/iblai/house-journeys.ts`, `providers/iblai-providers.tsx`

- [x] house-01 lands on the community platform inside the shell, with the admin cluster shown
- [x] house-02 a trial-gated click opens the SDK's plan picker, and Escape closes it
- [x] house-03 the platform is previewed, and Join goes to the auth page's join for it
- [x] house-04 Create Your Own Platform is ibl.ai's $0 sign-up with this app nested in the return address
- [x] house-05 a readably keyed platform is not asked its name: the first run is sector, team, done, and the home holds afterwards
- [x] house-06 an admin who finished it stays home
- [x] house-07 a member is sent to the platform's form, answers it, sees the final step and lands home
- [x] house-08 with nothing configured, /onboarding says so and Continue goes home
- [x] house-09 Back to My Platform leaves the preview for the user's own platform home
- [x] house-10 Management › Onboarding opens for the admin, its agent links based on this app's onboarding route
- [x] house-11 a named platform whose sector is set gets only the team step and the finish
- [x] house-12 the community platform shows the sample: the admin rows, a filled People list and the notice
- [x] house-13 a new tag on the sample opens the plan picker
- [x] house-14 the plan picker a write opened offers Choose Free, this app's $0 checkout
- [x] house-15 still on the community platform while the platform lists their own, the SDK moves them to it
- [x] house-16 Change Plan opens the plan picker, whose pricing page returns through the sign-in app

---

## Journey 20: Find Leads (10 checkpoints) — `journeys/20-find-leads.spec.ts`

**Routes:** `/platform/[tenantKey]/leads`

**Source files:** `app/platform/[tenantKey]/leads/page.tsx`, `components/crm/leads/lead-search.tsx`, `components/crm/leads/lead-results.tsx`, `hooks/use-lead-finder.ts`, `hooks/use-find-leads.ts`, `lib/crm/lead-finder.ts`, `lib/crm/lead-rules.ts`, `lib/crm/lead-searches.ts`

- [x] lead-01 a course finds people, and only named people with their own work email are saved
- [x] lead-02 a person already in People is counted as already there, never added twice
- [x] lead-03 a past search is listed and opens its people again
- [x] lead-04 when no search finishes, the page says so and keeps what was typed
- [x] lead-05 on a phone nothing scrolls sideways
- [x] lead-06 without a Lead finder agent the menu has no Find leads and the page says so
- [x] lead-07 a CRM User the agent is not shared with is told whom to ask
- [x] lead-08 a CRM Viewer sees past searches and no form
- [x] lead-09 when the platform is out of credits, the page says so and keeps no empty search
- [x] lead-10 the same course again counts everyone as already there and saves nobody twice

---
