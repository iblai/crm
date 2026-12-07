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

## Pass 2: 2026-12-07

The fixes for the 15 findings of the pull request's code review, on a production build on
localhost; the agent’s answers were canned again, so no credits were spent. Each fix has a unit
test: leads are looked up in People before one is added (also when added by hand), a shared mailbox
is told apart by name, the search’s tag is made before any credits are spent and taken away when
nothing was saved, counts that can’t be stored no longer fail a finished search, a past search
counts everyone under its tag, out of credits is said as such and not tried again, a stalled answer
stops after three minutes, the answer’s `leads` are read even after other objects, a page’s own
error no longer reads as “not shared”, the chat goes to the platform’s chat server on self-hosted
installs, addresses without `https://` are read, the contact page must be on the organization’s own
site, and only what an organization is (not why it fits) decides whether it sells AI training.

In Chromium on the real test platform, with only the agent’s answer canned, the same course again
first counted all 22 of its people as not saved: the platform answers 409 when the tag is already
on a person. Fixed: they are counted as already there (lead-10). Run again: 0 new, 22 already there,
nobody added, the platform’s people count unchanged; out of credits said as such with one try per
place and no empty search kept; nothing scrolls sideways at 390 px.

**Journeys**: journey 20 passed in Chromium, 10 checkpoints, lead-09 (out of credits) and lead-10
(the same course again) new.
