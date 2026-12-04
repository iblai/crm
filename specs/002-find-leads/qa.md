# QA passes: Find leads

**Feature**: [spec.md](spec.md)

## Pass 1: 2026-12-04

Find leads on 1.10.4, a production build on localhost, as an admin, a CRM User and a CRM Viewer on
a throwaway platform, in desktop Chrome and at 390 px. The agent’s answers and the records it saves
were canned, so the run cost no credits. axe found nothing on the form, the running search or the
results.

| Id      | Finding                                                                            | Verified | Severity | Disposition                               |
| ------- | ---------------------------------------------------------------------------------- | -------- | -------- | ----------------------------------------- |
| LEADS-1 | A course longer than the tag’s name could share another course’s tag               | code     | Medium   | Fixed: the field holds what the tag holds |
| LEADS-2 | One search costs about 2,100 credits, more than a new platform has                 | live     | High     | Open: the maintainer’s decision           |
| LEADS-3 | The deal board’s percentage chip was under the AA contrast ratio (4.39:1, a11y-01) | live     | Medium   | Fixed: one step darker                    |

**Journeys**: all 237 passed on 2026-12-04. In the full run 229 passed at once, 4 on a retry and 4
failed: a11y-01 was LEADS-3, and mem-09, mem-10 and lead-08 failed because the platform gave every
member the CRM User role. They passed once LEADS-3 was fixed and that role was paused.
