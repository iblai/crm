# Data model: Bootstrap the CRM

Every record belongs to the ibl.ai platform's CRM (the DM's CRM app). The app stores none of
them: this document describes what the app reads, writes and validates, and the little state it
keeps on the device. Field names are the platform's. Limits are the platform's, mirrored in the UI
so an input stops where the platform would refuse ([spec](spec.md) FR-036, FR-045).

## Platform and session

**Platform** (from the SDK session and the platform's metadata)

| Field                                 | Notes                                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                                 | the address segment in `/platform/[tenantKey]`; the community platform's key is configured (default `main`); a generated key is the 32-character key the platform makes for a platform created without a name |
| name                                  | public metadata name; an unnamed platform, or one known only by its generated key, reads "Platform {short key}"                                                                                               |
| `is_admin`                            | per signed-in user, from the session's platform list                                                                                                                                                          |
| `show_paywall`, `enable_monetization` | drive the credit badge and the trial-gated footer                                                                                                                                                             |
| logo                                  | served by the platform's logo route for the key                                                                                                                                                               |
| onboarding                            | platform metadata `sector`, and the admin's `onboarding {completed, sector, version}` record                                                                                                                  |

**Member**: `user_id`, name, username, and email (only for callers allowed to list users).

**CRM permissions** (per platform):

| Flag                                                                   | Meaning                                                                           |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `can_view_crm_{persons,organizations,pipelines,deals,activities,tags}` | can see data; any one of them lets a user enter (FR-015)                          |
| `can_write_crm_*`                                                      | can write that resource; `can_write_crm_pipelines` makes a CRM Manager (Settings) |
| `can_crm_invite`                                                       | can send invitations; alone it does not let a user enter                          |

Seeded roles: CRM Viewer, User, Manager, Inviter (mandates in spec FR-085). Platform admins hold
every flag.

**Device state** (never records; FR-001):

| Key                                                                     | Kind                       | Purpose                                                            |
| ----------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------ |
| session tokens, user data, platform list, current platform, return path | SDK storage                | written by the sign-in landing, read by the SDK and the API client |
| `crm:user-mode:<platform>`                                              | local, `"1"` = User mode   | Admin mode per platform (FR-023)                                   |
| deals layout                                                            | local, `kanban` or `table` | remembered while no view is selected (FR-050)                      |
| switch-back markers                                                     | session                    | one bounce per trip (FR-015)                                       |
| first-run marker                                                        | session                    | the admin's home holds after onboarding (FR-103)                   |
| sidebar state                                                           | cookie (SDK)               | rail or expanded (FR-020)                                          |

## CRM records

### Person

| Field                       | Rules                                                                                                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | UUID                                                                                                                                                                                      |
| `name`                      | required, ≤ 255                                                                                                                                                                           |
| `primary_email`             | valid address, ≤ 254                                                                                                                                                                      |
| `emails`, `contact_numbers` | lists of plain values, as every writer stores them (the platform does not validate them); edited comma-separated; an entry written as `{label, email\|number}` displays as "label: value" |
| `job_title`                 | ≤ 255                                                                                                                                                                                     |
| `organization`              | UUID or null; `organization_name` read-only                                                                                                                                               |
| `owner`                     | member id or null; shown as FR-043 names it                                                                                                                                               |
| `lifecycle_stage`           | `lead` (default), `qualified`, `opportunity`, `customer`, `churned`                                                                                                                       |
| `unique_id`                 | the "External id"; ≤ 128, unique on the platform                                                                                                                                          |
| `tags`                      | attached tags                                                                                                                                                                             |
| `active`                    | false once archived, merged as a duplicate, or linked to a member                                                                                                                         |
| `platform_user`             | member id or null; set only through Link to user; read-only                                                                                                                               |
| `created_at`, `updated_at`  | read-only                                                                                                                                                                                 |

Actions:

- **Invite** needs `primary_email` and no `platform_user`. It sends `is_admin` only from an admin
  in Admin mode.
- **Link to user** sets `platform_user`, and the platform marks the person inactive.
- **Merge** (`primary_id`, `duplicate_ids`) moves deals, activities and tags to the survivor and
  marks the duplicates inactive. The platform refuses people linked to different members.
- **Delete** is refused with the count while deals reference the person.

### Organization

| Field                      | Rules                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `id`                       | UUID                                                                                  |
| `name`                     | required, ≤ 255, unique on the platform                                               |
| `address`                  | `{street, city, state, postal_code, country}`; each optional, a blank removes the key |
| `owner`, `tags`            | as for people                                                                         |
| `created_at`, `updated_at` | read-only                                                                             |

Deleting an organization keeps its people and deals (their organization becomes empty) and
deletes activities attached only to it.

### Pipeline and stage

| Pipeline field | Rules                                                   |
| -------------- | ------------------------------------------------------- |
| `name`         | required, ≤ 255                                         |
| `code`         | slug of `a–z`, `0–9`, `-`, ≤ 50, fixed after creation   |
| `is_default`   | exactly one pipeline per platform; new deals land in it |
| `rotten_days`  | whole number ≥ 0, default 30; 0 means never stale       |
| `stages`       | embedded, in board order                                |

| Stage field         | Rules                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| `name`              | required, ≤ 255                                                            |
| `code`              | slug, ≤ 50, fixed                                                          |
| `sort_order`        | board order; reordering sends the full ordered id list                     |
| `probability`       | 0–100, rounded                                                             |
| `is_won`, `is_lost` | at most one Won and one Lost stage per pipeline; neither means "in flight" |

Deleting a pipeline or stage is refused while deals use it. The default pipeline cannot be
deleted.

### Lead source

`name` (required, ≤ 128), `code` (slug, ≤ 50, fixed), `created_at`. Deleting it keeps the deals,
which lose the source.

### Deal

| Field                                                           | Rules                                                                                                                |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `id`                                                            | integer                                                                                                              |
| `title`                                                         | required, ≤ 255                                                                                                      |
| `person`                                                        | required; `person_name` read-only                                                                                    |
| `organization`                                                  | optional; `organization_name` read-only; changing the person carries the person's organization when the deal has one |
| `pipeline`, `stage`                                             | required; a new deal starts in an open stage of its pipeline                                                         |
| `lead_value`                                                    | decimal ≥ 0; blank is 0                                                                                              |
| `currency`                                                      | the configured default, then USD, EUR, GBP, CAD, AUD, CHF, JPY, INR, BRL, MXN, SGD, ZAR                              |
| `source`, `expected_close_date`, `owner`, `description`, `tags` | optional                                                                                                             |
| `status`                                                        | `open`, `won`, `lost`; set only by the platform from the stage                                                       |
| `closed_at`                                                     | set on entering Won or Lost, cleared on reopening; read-only                                                         |
| `lost_reason`                                                   | ≤ 255; set only by the loss action                                                                                   |
| `is_stale`                                                      | platform: open, `rotten_days` > 0, and whole days since `updated_at` ≥ `rotten_days`                                 |

State transitions (FR-053; one rule for drag, menu and pills):

```text
open ──move to open stage──────────────▶ open        (at once; a "Stage changed" note is logged)
open ──move to Won stage / Mark won────▶ won         (confirm, naming the deal)
open ──move to Lost stage / Mark lost──▶ lost        (reason required)
won|lost ──move to open stage / Reopen─▶ open        (confirm; closed_at cleared)
won ──move to Lost stage───────────────▶ lost        (reason required)
lost ──move to Won stage───────────────▶ won         (confirm)
any ──move to its current stage────────▶ unchanged   (nothing sent)
```

A refused transition leaves the deal where it was and shows why (FR-053, deal-21).

### Activity

| Field                            | Rules                                                                                                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                           | `call`, `meeting`, `email`, `note`, `task` (dialog default), `lunch`, `deadline`                                                                                                                                                                  |
| `title`                          | required, ≤ 255                                                                                                                                                                                                                                   |
| `comment`                        | the details                                                                                                                                                                                                                                       |
| `person`, `deal`, `organization` | at least one; a deal must belong to the chosen person                                                                                                                                                                                             |
| `schedule_from`, `schedule_to`   | optional; the end is not before the start                                                                                                                                                                                                         |
| `location`                       | ≤ 255                                                                                                                                                                                                                                             |
| `owner`                          | member id; default the current user                                                                                                                                                                                                               |
| `reminder_at`                    | the start, when "Remind the owner" is on; needs a start                                                                                                                                                                                           |
| `is_done`, `done_at`             | a note is logged done. Today the platform sets `done_at` only through the done action, so a PATCH or a create with `is_done` leaves it empty; DM change 5 in contracts/platform-api.md would set it on every transition, but no DM change is made |

The platform's own "Stage changed" notes (type note, logged by stage moves) are read-only.

Sections (FR-060), the same definitions on Home (FR-071). "Today" is the user's local day; the
platform's own overview counts "overdue" as before now on the UTC day, so Home asks the activity
list instead (contracts/platform-api.md):

| Section  | Rule                                           | Order              |
| -------- | ---------------------------------------------- | ------------------ |
| Overdue  | open, scheduled before the start of today      | soonest first      |
| Today    | open, scheduled today (earlier today included) | soonest first      |
| Upcoming | open, scheduled after today                    | soonest first      |
| Done     | done                                           | last changed first |

No DM change is made (2026-12-01), so there is no Unscheduled section and Done is ordered by last
change; an activity with no start shows only on its records' timelines.

### Tag, saved view, favorite, history

- **Tag**: `name` (required, ≤ 64, unique on the platform), `color` (`#RRGGBB`, one of twelve
  swatches or a valid custom hex), `created_at`. It attaches to and detaches from people,
  organizations and deals.
- **Saved view** (personal):
  - `object_type`: persons, organizations or deals (the CRM keeps no views on activities)
  - `name`: ≤ 120, unique per user and object type
  - `type`: table, or kanban for deals
  - `columns`: `{id, visible}`
  - `filters`: `{field, op, value}`, where op is contains, is, isAfter or isBefore
  - `sorts`: `{field, dir}`; only the first is used
  - `group_by`: `""`, or `stage` for deals

  A stored filter the list no longer supports is dropped when the view loads.

- **Favorite** (personal): exactly one of `person`, `organization` or `deal`, plus the
  platform's `label` and `created_at`. The sidebar shows the newest eight.
- **History entry**: the actor (or System), an action (`create`, `update`, `delete`, `access`), a
  timestamp, and the changed fields with old and new values, owner, stage, source and pipeline
  values as FR-043 names them (no DM change). The newest 200 per record, from the platform.

### Overview (Home)

| Part          | Content                                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| people        | active count                                                                                                                     |
| organizations | count                                                                                                                            |
| deals         | open count, pipeline value, weighted value, the most common currency, won this month (count and value), won in the chosen period |
| by stage      | the default pipeline's stages with count and total value (open stages shown)                                                     |
| won vs lost   | six monthly buckets of won and lost count and value                                                                              |
| activities    | due today and overdue counts                                                                                                     |

A part the user may not read is left out by the platform and shows "—".

## Sample (community platform)

Built on the device per visitor and UTC day from the visitor's id, username and name:

- members: the visitor plus three named colleagues
- 24 people, 8 organizations, 16 deals (11 open, 3 won, 2 lost)
- 30 activities (15 done), 6 tags, 4 lead sources
- one default pipeline "Sales" with six stages and a 30-day rotten threshold
- 3 favorites, 3 saved views (one per list), and history for every person, organization and deal

Every read the app makes has a sample answer, including unknown ids → not found (FR-100). Every
write opens the upgrade dialog and sends nothing.
