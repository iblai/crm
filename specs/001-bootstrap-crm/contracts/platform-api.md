# Contract: the platform routes the CRM uses

Principle II's workflow rule: a plan names the existing endpoints it uses and the sample answers
it adds. Every route below is in production. They were audited at DM `origin/v2` 13d993af1
(2026-11-28, CRM app 1.4.1) under `web/ibl-dm-core-apps/ibl-dm-crm-app/crm/`. The first CRM
(iblai/crm 76078ab) calls nothing outside this list.

**Base**: `<api base>/dm/api/crm/`, with `Authorization: Token <dm_token>` and no `?app=`; the
CRM is the platform's default app scope. The token scopes every call to the session's platform.
Lists are page-numbered: `page`, `page_size` (default 50, no cap in code), `next_page` /
`previous_page`, `count`.

## Routes

| Route                                                      | Methods                                              | Used for                                                                                           | Gate (verb on `Ibl.CRM/<Resource>/`)                                            |
| ---------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `persons/`                                                 | GET, POST                                            | People list; New person; merge candidates; organization's People tab; Home's recent people         | list / action                                                                   |
| `persons/{id}/`                                            | GET, PATCH, DELETE                                   | person record, inline saves, delete (409 `protected_by` while deals reference it)                  | read / write / delete                                                           |
| `persons/{id}/invite/`                                     | POST `{is_admin}`                                    | Invite to platform (409 exists, 422 linked)                                                        | `Invite/action`; `is_admin` also needs `Ibl.Catalog/PlatformInvitations/action` |
| `persons/{id}/link-user/`                                  | POST `{user_id}`                                     | Link to user (the person becomes inactive)                                                         | Persons write                                                                   |
| `persons/merge/`                                           | POST `{primary_id, duplicate_ids}`                   | Merge duplicates                                                                                   | Persons write                                                                   |
| `persons/{id}/tags/`, `…/tags/{tag_id}/`                   | POST `{tag_id}`, DELETE                              | attach and detach                                                                                  | `Tags/write`                                                                    |
| `persons/{id}/history/`                                    | GET                                                  | History tab (newest 200, unpaged)                                                                  | Persons read                                                                    |
| `organizations/`, `organizations/{id}/`                    | GET, POST, PATCH, DELETE                             | Organizations list and record                                                                      | list / action / read / write / delete                                           |
| `organizations/{id}/tags/…`, `organizations/{id}/history/` | as for persons                                       |                                                                                                    |                                                                                 |
| `pipelines/`, `pipelines/{id}/`                            | GET, POST, PATCH, DELETE                             | Settings, deal lookups, the default pipeline                                                       | Pipelines verbs                                                                 |
| `pipelines/{id}/stages/`, `…/stages/{id}/`                 | GET, POST, PATCH, DELETE                             | Stages editor                                                                                      | Pipelines verbs                                                                 |
| `pipelines/{id}/stages/reorder/`                           | POST `{order: [ids]}`                                | drag to reorder                                                                                    | Pipelines write                                                                 |
| `lead-sources/`, `lead-sources/{id}/`                      | GET, POST, PATCH, DELETE                             | Lead sources tab; deal Source                                                                      | `Pipelines/` verbs                                                              |
| `deals/`, `deals/{id}/`                                    | GET, POST, PATCH, DELETE                             | Deals table, deal record, Home's recent deals, Deals tabs                                          | Deals verbs                                                                     |
| `deals/board/`                                             | GET (`pipeline`, `limit` 1–200, every deals filter)  | the board (newest cards first, `has_more`)                                                         | Deals list                                                                      |
| `deals/{id}/move-stage/`                                   | POST `{stage_id}`                                    | every stage move (also writes a "Stage changed" note)                                              | Deals write                                                                     |
| `deals/{id}/won/`, `deals/{id}/lost/`                      | POST `{}`, `{lost_reason, stage_code?}`              | Mark won, Mark lost                                                                                | Deals write                                                                     |
| `deals/{id}/tags/…`, `deals/{id}/history/`                 | as for persons                                       |                                                                                                    |                                                                                 |
| `activities/`, `activities/{id}/`                          | GET, POST, PATCH, DELETE                             | Activities sections, timelines, Home's Up next and due counts                                      | Activities verbs                                                                |
| `activities/{id}/done/`                                    | POST `{}`                                            | mark done (sets `done_at`)                                                                         | Activities write                                                                |
| `tags/`, `tags/{id}/`                                      | GET (`search`), POST, PATCH, DELETE                  | Tags page, tag picker and filter                                                                   | Tags verbs                                                                      |
| `favorites/`, `favorites/{id}/`                            | GET (`person`, `organization`, `deal`), POST, DELETE | stars, the sidebar's Favorites (newest first)                                                      | per user; starring needs read on the record                                     |
| `views/`, `views/{id}/`                                    | GET (`object_type`, `search`), POST, PATCH, DELETE   | saved views (personal)                                                                             | per user                                                                        |
| `search/`                                                  | GET (`q`, `limit` 1–25)                              | ⌘K and search pickers (active people by name, email, title; organizations by name; deals by title) | one bucket per list permission; 403 with none                                   |
| `overview/`                                                | GET (`date_filter`)                                  | Home's figures                                                                                     | the sections the user may list                                                  |
| `members/`                                                 | GET (`query`, paging)                                | owner and member pickers, by search                                                                | any CRM list verb; emails need `Ibl.Core/Users/list`                            |

Every other platform call goes through the SDK and is the SDK's own, never this app's:

- sign-in and session
- the platform list and its metadata
- the logo, the profile and notifications
- Management and onboarding
- the checkout and pricing pages

## Changes the rebuild needs (existing routes only)

Each is a change to an existing route, made with its tests in a paired DM checkout and shipped
before the feature that needs it (Principle II). None needs a new route.

| #   | Change                                                                                                                                                          | Where (at 13d993af1)                                                                                                | Unblocks                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | `owner_name` (`owner.name or owner.username`) on the person, organization, deal and activity serializers; join `owner` in the person and organization querysets | `serializers/{persons,organizations,deals,activities}.py`; `views/persons.py:194-198`, `views/organizations.py:144` | owner names on every row without a member dictionary (FR-043, ppl-25, mem-07) |
| 2   | `stage_name` and `source_name` on the deal serializer (already joined)                                                                                          | `serializers/deals.py:49-74`                                                                                        | deal rows and Deals tabs without pipeline and source lookups (FR-043, FR-044) |
| 3   | `schedule_from__isnull` on the activity filter set                                                                                                              | `filters/activities.py`                                                                                             | the Unscheduled section as a platform query (FR-060, act-13)                  |
| 4   | `name__icontains`, `primary_email__icontains`, `job_title__icontains` on persons; `title__icontains` on deals (organizations already have `?name=`)             | `filters/persons.py`, `filters/deals.py`                                                                            | text chips that match the field they name (FR-093, view-09)                   |
| 5   | set `done_at` whenever `is_done` becomes true (create or update), and clear it when false                                                                       | the activity serializer and service (`services/activity.py:18-20` sets it only through `done/`)                     | Done ordered by completion, including notes logged done (FR-060, FR-064)      |

The rebuild does not need:

- a currency on the board: it shows the overview's currency (FR-051)
- validators for other emails and phones: every writer stores plain values (FR-035)

## How the app asks for what the spec shows

| Spec need                              | Request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activities sections (FR-060)           | One query per section, each with its own count and paging. Overdue: `is_done=false&schedule_from__lte=<start of the user's today − 1 µs>&ordering=schedule_from`. Today: `schedule_from__gte=<start of today>&schedule_from__lte=<end of today>`. Upcoming: `schedule_from__gte=<start of tomorrow>`. Unscheduled: `schedule_from__isnull=true&ordering=-created_at`. Done: `is_done=true&ordering=-done_at`. The open sections also send `is_done=false`. Bounds are the user's local day, sent in UTC (`Z`), because the filter set only has `__gte` and `__lte`. |
| Home's due and overdue (FR-071)        | the same Today and Overdue queries with `page_size=1`, reading `count`. The overview's own `overdue` counts "before now on the UTC day" and is not shown.                                                                                                                                                                                                                                                                                                                                                                                                           |
| Owner, stage and source names (FR-043) | the row fields from changes 1–2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Pickers (FR-043, FR-045)               | `members/?query=`, `tags/?search=`, `search/?q=`, all paged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Favorites section (FR-094)             | `favorites/?page_size=8` (newest first)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Board totals' currency (FR-051)        | `overview/`'s `deals.currency`, else the configured default                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Sample answers (community platform)

On `main`, every read above is answered on the device by the sample, with the same parameters,
ordering, paging and 404s. That covers the CRM routes, plus `search/`, `overview/`, `members/` and
the history routes. Every write opens the upgrade dialog and sends nothing (FR-100). Each new read
this plan adds is one of the queries above, and each gets its sample answer in the same change:

- the per-section activity queries
- the due-today and overdue counts
- `members/?query=`
