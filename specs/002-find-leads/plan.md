# Implementation Plan: Find leads

**Branch**: `002-find-leads` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

One page, `/platform/[tenantKey]/leads`. It runs the platform’s Lead finder agent once per kind of
place and saves what passes the rules through the CRM’s existing endpoints.

## Technical Context

No new dependency, endpoint, database or environment variable.

| Endpoint                                                | Use                               | On the community platform |
| ------------------------------------------------------- | --------------------------------- | ------------------------- |
| `GET /dm/api/core/users/platforms/`                     | The agent’s id                    | Read as it is             |
| `POST /dm/api/ai-mentor/orgs/<key>/users/<u>/sessions/` | One chat session per search       | Not called                |
| `POST /asgi/api/agent/chat/`                            | The search                        | Not called                |
| `/dm/api/crm/tags/`, `/persons/`, `/organizations/`     | Save and list what a search found | The existing sample       |

## Constitution Check

- **I**: SDK `Spinner` while loading, the CRM’s own parts for everything else. The sidebar row is
  new, so it needs the maintainer’s approval; it shows only where the platform has the agent.
- **II**: existing endpoints only; lists use the platform’s paging. Gaps are in the spec.
- **III**: what fails is shown and counted; one click is one search; inputs carry the limits.
- **IV**: the member’s own session and role. Only the course and who should take it reach the agent.
- **V**: every string is in the catalog. “Leads” is the API’s word (the Lead stage, lead sources).
- **VI**: unit tests and journey 20.
- **VII**: no new record type: leads are people.

## Project Structure

```text
app/platform/[tenantKey]/leads/page.tsx   the page
components/crm/leads/                     the form and past searches, one search’s people
hooks/use-lead-finder.ts                  the platform’s agent
hooks/use-find-leads.ts                   one run: search, then save
lib/crm/lead-finder.ts                    the agent’s chat
lib/crm/lead-rules.ts                     who is kept
lib/crm/lead-searches.ts                  a search as a tag
```
