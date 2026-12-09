# Feature Specification: Find leads

**Feature Branch**: `002-find-leads`

**Created**: 2026-12-04

**Status**: Proposed

**Input**: User description: "find me leads: people who can bring students to my course, saved in the CRM"

## User Scenarios & Testing

### User Story 1 - Find leads for a course (Priority: P1)

A CRM User types a course and, if they want, who should take it. The platform’s Lead finder agent
searches the web, and the people it found are in People.

**Why this priority**: it is the feature.

**Independent Test**: lead-01, lead-02, lead-04, lead-05, lead-09.

**Acceptance Scenarios**:

1. **Given** a platform with a Lead finder agent, **When** a CRM User searches for a course,
   **Then** six searches run at once, each with its own state, and the people kept are saved in
   People and listed.
2. **Given** a person the agent found is already in People, **When** the search is saved, **Then**
   they are counted as already there and not added twice.
3. **Given** no search finishes, **When** the agent has failed twice for each, **Then** the page
   says so and keeps what was typed.

### User Story 2 - Open a past search (Priority: P2)

**Why this priority**: the people stay in People anyway; this lists them by course again.

**Independent Test**: lead-03, lead-08.

**Acceptance Scenarios**:

1. **Given** a finished search, **When** anyone who can read the CRM opens it, **Then** they see
   its people, where each works, why they fit, and the page that shows their email.

### Edge Cases

- The platform has no Lead finder agent: no sidebar row, and the page says it isn’t set up (lead-06).
- The deployment sets up the Lead finder (`NEXT_PUBLIC_LEAD_FINDER_SETUP=true`): the first time an
  admin opens a platform with none, the CRM makes it with their session and Find leads shows.
- A new user, on the community platform alone: Find leads shows the sample’s search and its people,
  and a search opens the plan picker to make a platform of their own; no agent runs (smp-07).
- The agent isn’t shared with the member: the page says whom to ask (lead-07).
- The platform is out of credits: the page says so, nothing is tried again, and no empty search is
  kept (lead-09).
- The role can’t write people, organizations and tags: past searches only (lead-08).
- The page is left while searching: the searches stop and nothing is saved.
- Some searches fail: the others are saved, and the failed ones read “Not finished”.
- The platform refuses a person: the search counts how many couldn’t be saved.
- The same course again: the same tag, with the new people added to it; those already under it are
  counted as already there (lead-10).

## Requirements

- **FR-201**: A lead MUST be kept only when it names a person, has a work email on that
  organization’s own website, and its contact page is on that website and was opened by the agent
  during the search. A business that sells AI training itself is left out
  (`lib/crm/lead-rules.ts`).
- **FR-202**: Each lead MUST be looked up in People by email first, so someone already there,
  however they were added, is counted and not added twice. A new lead is saved as a person with
  the lifecycle stage Lead, at their organization, with the email as the external id (the email
  and the name when the mailbox may be shared, such as info@).
- **FR-203**: A search MUST be kept as a tag named “Leads: ” and the course, on the people it found.
- **FR-204**: The agent MUST run as the signed-in member, on their own session. The CRM stores no
  credential and calls no search service of its own.
- **FR-205**: The agent’s id MUST come from the platform’s metadata, `crm_lead_finder_agent`.
- **FR-206**: Find leads MUST contact nobody: no email or invitation is sent.
- **FR-207**: On the community platform Find leads MUST show, with the sample’s search, and a search
  MUST open the upgrade path and run nothing.
- **FR-208**: A deployment MAY set the Lead finder up (`NEXT_PUBLIC_LEAD_FINDER_SETUP=true`): when an
  admin opens a platform whose metadata names no agent, the CRM MUST make one with their session,
  as [agent.md](agent.md) describes, and name it in the metadata, keeping every other key. It MUST
  try once per session, and a failure MUST leave Find leads hidden.

## Waiting on the Platform and the SDK

| What           | Today                                                                                                        | Needs                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Past searches  | Tags have no metadata filter, so a search is listed by its name’s prefix; a tag typed “Leads: …” shows there | A metadata filter on tags, or an object for it                        |
| Cost up front  | The page can’t say what a search will cost in credits                                                        | An estimate for an agent run                                          |
| The agent chat | `POST /asgi/api/agent/chat/` answers no CORS preflight, so it is sent as plain text with the token in it     | A preflight answer                                                    |
| A new platform | Its free credits (100) don’t cover one search (about 2,100); the agent is made by the CRM only with FR-208   | Credits for a first search, and the agent made with each new platform |

## Success Criteria

- **SC-201**: A search ends in under a minute.
- **SC-202**: Everyone saved is a named person whose email is on their own organization’s website.

## Assumptions

- The platform’s admin creates the Lead finder agent with web search on, shares it with the members
  who may use it, and saves its id in the platform’s metadata.
- A search spends the platform’s credits, as any agent run does.
