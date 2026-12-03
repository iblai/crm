# QA passes: Bootstrap the CRM from the first CRM

**Feature**: [spec.md](spec.md)

**Format**: [QA passes](spec.md#qa-passes) in the spec, and the constitution's Development Workflow

Each finding ends with one disposition, or two where the spec already held part of it:

- **Held**: a requirement and a checkpoint already cover it.
- **Added**: a requirement and a checkpoint added after the pass; the checkpoint is pending until
  the fix lands.
- **Waiting**: a row under
  [Waiting on the Platform and the SDK](spec.md#waiting-on-the-platform-and-the-sdk).
- **Decided**: a Clarification keeps the behaviour.
- **Not taken**: with the reason.

Verified: **live + code**, **live**, **code** (read in the code, not seen running) or **partly**
(what was not verified follows).

## Pass 1: 2026-11-26

The first CRM before its fixes (iblai/crm at 888763f), on a university test platform, as an admin
in Admin mode and in User mode, in desktop Chrome and at 390 px. There was no member or Viewer
account, so what needed one is marked partly verified. The evidence (screenshots) stays with the
pass's report, outside the repository. 74 findings: 14 in the shell and the SDK, 60 in the CRM;
5 High.

### Shell and SDK

#### Permissions and security

| Id       | Finding                                                                                     | Verified                                             | Severity | Disposition                             |
| -------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------- | --------------------------------------- |
| SHARED-1 | Role checks are client-side only: a Viewer sees every write control and learns from a toast | partly: not whether the platform refuses every write | High     | Added: FR-004, FR-123, mem-09 to mem-11 |

#### Functional

| Id       | Finding                                                                         | Verified    | Severity | Disposition                                                              |
| -------- | ------------------------------------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------------ |
| SHARED-2 | Platform errors show raw, with the API's field names and nested data unrendered | live + code | Medium   | Held: FR-113, ppl-20. Added: FR-113, no field names or nested error data |
| SHARED-3 | The palette keeps its last query after Escape                                   | live + code | Low      | Added: FR-095, pal-09                                                    |

#### Copy

| Id       | Finding                                                                         | Verified    | Severity | Disposition                                                                       |
| -------- | ------------------------------------------------------------------------------- | ----------- | -------- | --------------------------------------------------------------------------------- |
| SHARED-4 | Admins land on Alerts, which lists other products' templates and internal names | live        | Medium   | Held: FR-096. Waiting: Alerts showing this app's templates by name                |
| SHARED-5 | Two info buttons in Advanced carry another field's name                         | live        | Low      | Waiting: the SDK's own names for its controls                                     |
| SHARED-6 | Spanish is inconsistent and partly untranslated                                 | live + code | Low      | Not taken: the CRM is English only (FR-110); its dialogs' Close is in its catalog |
| SHARED-7 | Onboarding copy is about agents                                                 | live        | Low      | Waiting: onboarding copy about agents                                             |
| SHARED-8 | A platform without a logo shows ibl.ai's under its name                         | live        | Low      | Waiting: a platform's own logo, or none                                           |

#### UX

| Id        | Finding                                                            | Verified    | Severity | Disposition                                                               |
| --------- | ------------------------------------------------------------------ | ----------- | -------- | ------------------------------------------------------------------------- |
| SHARED-9  | User mode keeps Account in the profile menu                        | live + code | Low      | Added: FR-021, FR-023, nav-17                                             |
| SHARED-10 | Every page has the same tab title                                  | live + code | Low      | Held: FR-022, nav-11                                                      |
| SHARED-11 | Two sidebar toggles on desktop; the phone sheet's controls are odd | live        | Low      | Added: FR-021, nav-18. Waiting: the phone sheet's title and close control |

#### Accessibility

| Id        | Finding                                   | Verified | Severity | Disposition                                   |
| --------- | ----------------------------------------- | -------- | -------- | --------------------------------------------- |
| SHARED-12 | Initials split an emoji                   | live     | Low      | Added: FR-046, ppl-30                         |
| SHARED-13 | The avatar button is named "More options" | live     | Low      | Waiting: the SDK's own names for its controls |
| SHARED-14 | Management's Users table has broken names | live     | Low      | Waiting: names in Management's Users table    |

### CRM

#### Functional

| Id     | Finding                                                                                   | Verified    | Severity | Disposition                                                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------- | ----------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRM-1  | Board drag and Move to… close a deal as Lost with no reason, or as Won with no question   | live + code | High     | Held: FR-053, deal-10, deal-21                                                                                                                       |
| CRM-2  | A deal's pipeline and person never change, yet deleting a pipeline asks to move its deals | live + code | High     | Held: FR-056, deal-11                                                                                                                                |
| CRM-3  | New deal from an organization starts on the default pipeline                              | live        | Medium   | Held: the pipeline can change after creation (FR-056, deal-11)                                                                                       |
| CRM-4  | New deal keeps another pipeline's stage and sends it                                      | live + code | Medium   | Held: FR-055, deal-18                                                                                                                                |
| CRM-5  | Every inline edit is sent twice, on Enter and then on blur                                | live + code | Medium   | Held: FR-036, ppl-19                                                                                                                                 |
| CRM-6  | Changing a stage's outcome leaves its deals in the wrong status                           | live        | Medium   | Added: FR-082, set-12                                                                                                                                |
| CRM-7  | Reopen sends a deal to the pipeline's first stage                                         | live        | Medium   | Decided: Reopen returns to the stage it left. Added: FR-056, deal-24                                                                                 |
| CRM-8  | Two Won stages are allowed in one pipeline                                                | live        | Low      | Held: FR-082, set-10                                                                                                                                 |
| CRM-9  | Text filters search everything, whatever field they name                                  | live + code | Medium   | Held: FR-093; per-field text chips wait on the platform (Waiting)                                                                                    |
| CRM-10 | The owner filter's "Unassigned" means no filter                                           | live + code | Medium   | Held: FR-093 ("Any owner")                                                                                                                           |
| CRM-11 | Totals add different currencies under one symbol                                          | live + code | Medium   | Decided: unconverted sums, as the help says. Waiting: totals by currency                                                                             |
| CRM-12 | The board's "N more deals" leads nowhere                                                  | code        | Low      | Held: FR-051, deal-20                                                                                                                                |
| CRM-13 | Activities are grouped per page, with no order from the platform                          | code        | Medium   | Held: FR-060, act-13                                                                                                                                 |
| CRM-14 | Several lists stop at a fixed size without saying so                                      | code        | Medium   | Held: FR-043, SC-010, ppl-23, ppl-25, org-10. Added: FR-094, nav-21; FR-044 (History says so)                                                        |
| CRM-15 | The Overdue range and the Overdue section disagree                                        | live + code | Low      | Added: FR-061, act-14                                                                                                                                |
| CRM-16 | Up next's View all opens the user's own list                                              | live + code | Low      | Added: FR-072, dash-08                                                                                                                               |
| CRM-17 | A pipeline with no stages shows the first-deal empty state                                | live + code | Low      | Held: deal-19                                                                                                                                        |
| CRM-18 | Delete is offered on the default pipeline                                                 | live + code | Low      | Held: FR-081, set-09                                                                                                                                 |
| CRM-19 | History shows raw lists and usernames, and misses tag and header changes                  | live        | Low      | Held: FR-044; Lifecycle is edited in Details (ppl-21). Added: FR-044 (a list as its items). Waiting: History's actor by name; tag changes in History |
| CRM-20 | Mine without the user's id silently shows everyone                                        | code        | Low      | Held: FR-061, act-10                                                                                                                                 |
| CRM-21 | Re-linking a person to the same member reports it linked                                  | code        | Low      | Added: FR-038, ppl-26                                                                                                                                |
| CRM-22 | Unknown addresses get an unbranded, untranslated 404                                      | live + code | Medium   | Held: FR-017, err-05; the `/version` route isn't carried                                                                                             |
| CRM-23 | A tag's colour saves on every valid keystroke                                             | live + code | Low      | Added: FR-090, tag-07                                                                                                                                |
| CRM-38 | Code fields swallow typed dashes                                                          | live + code | Medium   | Added: FR-083, set-13                                                                                                                                |

#### Data entry and validation

| Id     | Finding                                                            | Verified    | Severity | Disposition                                                                                                                                                               |
| ------ | ------------------------------------------------------------------ | ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRM-24 | Clearing a deal's value stores 0, and negative values are accepted | live + code | Medium   | Added: FR-055, FR-056, deal-23                                                                                                                                            |
| CRM-25 | An activity can end before it starts                               | live + code | Medium   | Held: FR-063                                                                                                                                                              |
| CRM-26 | Other invalid input is accepted, or changed, without a word        | live        | Low      | Held: set-11 (probability, Rotten after). Added: FR-034, FR-035, ppl-27 (emails, phones). Not taken: close dates, since a past expected close is how a deal shows Overdue |
| CRM-27 | Duplicate people aren't flagged, and merge candidates look alike   | live        | Medium   | Decided: a note on the same email, more in merge rows. Added: FR-034, FR-039, ppl-28, ppl-29                                                                              |
| CRM-28 | Long text fails late or breaks the layout                          | live        | Low      | Held: FR-034, FR-055, ppl-16, ppl-18, deal-14. Added: the edge case on names that fit                                                                                     |
| CRM-29 | The deal page's currency list omits the configured default         | live + code | Low      | Added: FR-056, deal-25                                                                                                                                                    |

#### Permissions and security

| Id     | Finding                                                                                | Verified                                                       | Severity | Disposition                                                                                                                                          |
| ------ | -------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRM-30 | The native sign-in landing writes every key its address carries, and hangs without one | partly: not the storage write, nor whether planted tokens work | High     | Held: auth-09 (no payload). Added: FR-012, auth-15. Waiting: a sign-in only this browser started; the SDK's sign-in landing storing only the session |
| CRM-31 | "Invite as admin" is offered to anyone who can open a person                           | partly: not as a non-admin, nor what the platform grants       | High     | Held: FR-037, ppl-13. Added: mem-09 (no Viewer sees Invite)                                                                                          |
| CRM-32 | The palette offers Settings to those who can't open it                                 | live + code                                                    | Low      | Held: FR-095, mem-06                                                                                                                                 |

#### Copy

| Id     | Finding                                                             | Verified    | Severity | Disposition                                                                                                                     |
| ------ | ------------------------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| CRM-33 | Lead-sources copy promises a dashboard breakdown that doesn't exist | live + code | Low      | Held: Changes from the first CRM (copy corrections)                                                                             |
| CRM-34 | The About footnote names a "Users & roles" page                     | live + code | Low      | Added: Changes from the first CRM (copy corrections)                                                                            |
| CRM-35 | Owner pickers list a service account by its username                | live        | Low      | Waiting: service accounts in member search                                                                                      |
| CRM-36 | A platform's seeded demo data mixes sectors                         | live        | Low      | Not taken: a platform's own data; the CRM's sample (FR-100) is its own                                                          |
| CRM-37 | Lead-source codes mix underscores and dashes                        | live        | Low      | Added: FR-083 (both kept as typed), set-13                                                                                      |
| CRM-39 | Dead keys and components, and labels left untranslated              | code        | Low      | Added: FR-110 (an unused key fails the copy check). Held: the owner filter isn't carried. Not taken: translation (English only) |

#### UX

| Id     | Finding                                                                      | Verified    | Severity | Disposition                                                                       |
| ------ | ---------------------------------------------------------------------------- | ----------- | -------- | --------------------------------------------------------------------------------- |
| CRM-40 | Upgrade Plan leaves for a paid checkout in the same tab, with no plan choice | live        | Medium   | Held: FR-104, house-16. Waiting: the credit badge's plan picker (an existing row) |
| CRM-41 | Deleting a saved view asks nothing                                           | live + code | Low      | Held: FR-092, view-07                                                             |
| CRM-42 | Done toggles and stars give no success message                               | live        | Low      | Not taken: each shows its new state in place (Principle I)                        |
| CRM-43 | The tag picker shows names without colours                                   | live        | Low      | Added: FR-045                                                                     |
| CRM-44 | Labels truncate                                                              | live        | Low      | Held: dash-07. Added: the edge case on names that fit                             |
| CRM-45 | Long emails wrap mid-word, and phones at their dashes                        | live        | Low      | Added: the edge case on names that fit                                            |
| CRM-46 | The person header shows the lifecycle twice                                  | live        | Low      | Held: ppl-21                                                                      |
| CRM-47 | Merged duplicates stay reachable with every action                           | live        | Low      | Waiting: the person a duplicate was merged into                                   |
| CRM-48 | Avatars take initials from the wrong words                                   | live        | Low      | Added: FR-046, ppl-30. Not taken: a display name holding a title, shown as given  |
| CRM-49 | The credit badge is an unlabelled icon                                       | live        | Low      | Waiting: the credit badge's visible label                                         |
| CRM-50 | The Admin mode switch ignores a click made too early                         | live        | Low      | Added: FR-023, nav-19                                                             |

#### Accessibility

| Id     | Finding                                              | Verified    | Severity | Disposition                                                                                 |
| ------ | ---------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------------------------------- |
| CRM-51 | Activities nests list items inside other elements    | live + code | Medium   | Held: act-12. Added: a11y-07 (scans with rows)                                              |
| CRM-52 | Dialog and picker fields have no names               | live + code | Medium   | Held: FR-116, deal-17, a11y-03. Added: a11y-07 (open dialogs and pickers)                   |
| CRM-53 | Field names include their help button's text         | live        | Low      | Held: a11y-03                                                                               |
| CRM-54 | Onboarding and Notifications have two main landmarks | live        | Low      | Held: onboarding is outside the shell (FR-103). Waiting: one main landmark on Notifications |
| CRM-55 | Clickable rows and sidebar rows aren't links         | live + code | Low      | Held: a11y-02, org-08, deal-13. Added: FR-020, FR-116, nav-20                               |
| CRM-56 | A button's name doesn't contain its visible text     | live + code | Low      | Added: FR-116, a11y-08                                                                      |
| CRM-57 | Edit cues show only on hover                         | code        | Low      | Held: FR-036 (a blank is refused in place). Added: FR-116, a11y-08                          |

#### Mobile

| Id     | Finding                                    | Verified | Severity | Disposition           |
| ------ | ------------------------------------------ | -------- | -------- | --------------------- |
| CRM-58 | An activity row's Edit shows only on hover | live     | Low      | Added: FR-116, mob-10 |

#### Platform and server errors

| Id     | Finding                                                       | Verified | Severity | Disposition                     |
| ------ | ------------------------------------------------------------- | -------- | -------- | ------------------------------- |
| CRM-59 | Mark as not done can fail with a 502, and nothing explains it | live     | Medium   | Added: FR-113, err-08           |
| CRM-60 | The checkout page logs a third party's 429                    | live     | Low      | Not taken: a third party's page |

### Checked and fine

| Probe                                                                                                                    | Held by          |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| Board column counts update within half a second of a drag                                                                | none             |
| Up next shows no unscheduled rows                                                                                        | none             |
| On a phone, no page scrolls sideways, board columns scroll on their own, and Activities' Edit doesn't cover the schedule | mob-01, mob-09   |
| A double click or a double Enter on Create person makes one person                                                       | ppl-15           |
| Back after a create makes no duplicate                                                                                   | none             |
| Escape in an inline field restores the old value                                                                         | ppl-22           |
| A whitespace-only name keeps Create disabled                                                                             | ppl-14           |
| An invalid hex, a missing activity title and an activity with no record are refused with a message                       | tag-06 (the hex) |
| Counts, the palette, pickers and mini tables update without a reload                                                     | none             |
| People pages through more than fifty                                                                                     | ppl-11           |
| An unknown deal shows "Deal not found", and deleting a record still in use is refused                                    | err-03, ppl-10   |
