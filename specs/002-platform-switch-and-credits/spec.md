# Feature Specification: Platform switch and credit exhaustion on the latest SDK

**Feature Branch**: `002-platform-switch-and-credits`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "update the crm revamp plan using spec kit to use latest new tenant
switcher and credit exhaustion popup"

## Clarifications

### Session 2026-12-09

The first five answers were taken by the planning agent from the constitution, spec 001 and the
SDK's code; the last four are the maintainer's. One fork stays open as `[NEEDS CLARIFICATION]`
in FR-018.

- Q: Does this feature move the SDK pin? → A: No. `@iblai/iblai-js` 3.6.0 (web-utils 3.2.0,
  web-containers 2.6.0, already installed) carries every piece this feature uses: the chooser
  with its tab, native and embed paths, the 402 routing with the embed hand-off, and the plan
  picker's change mode. The constitution makes an SDK upgrade a change of its own that re-runs
  every journey (Principle VI), so the move to 4.2.1 is a separate change.
- Q: Does a refusal for credits from the CRM's own requests go through the same next step as one
  from an SDK screen? → A: Yes. The platform does not meter the CRM's routes today, so this path
  is dormant, but one rule for every refusal (Principle III) costs one branch where the CRM
  already normalises errors.
- Q: Is there more than one plan picker on the page? → A: No. The page keeps the one picker the
  CRM already mounts; what it shows depends on why it opened (FR-013).
- Q: Where does "Add credits" take an admin? → A: The account dialog's Billing tab, the CRM's
  Billing. The SDK exports no add-credits dialog that could open in place.
- Q: Who may open Organization settings from the profile menu's platform row? → A: An admin in
  Admin mode, as with Account (spec 001 FR-021); for everyone else the row is a label.
- Q: What does an admin in User mode get when credits run out? → A: The same change-mode picker
  as in Admin mode, with Add One-Time Credits; choosing it turns Admin mode on, then opens the
  account dialog on Billing (maintainer, 2026-12-09).
- Q: Who sees the profile menu's Organizations entry? → A: Everyone, the SDK's default; spec
  001 FR-021's "more than one platform" is amended (maintainer, 2026-12-09).
- Q: What do the user's other open CRM tabs do after a switch? → A: They follow to the new
  platform's Home as soon as the sign-in finishes. A tab with unsaved changes or a request still
  running stays, shows "You switched to {platform} in another tab." with Go, and follows once it
  is idle; a write it sends to the old platform fails loudly (maintainer, 2026-12-09).
- Q: What does a free-trial user on the community platform, or a refusal carrying a pricing
  table, open? → A: The SDK's four-card "Choose Your Plan" picker, not the CRM's $0 checkout.
  Trial-gated actions keep the CRM's own free checkout, so the picker records why it opened
  (maintainer, 2026-12-09).

## User Scenarios & Testing _(mandatory)_

This feature changes no route. It touches the shell every `/platform/[tenantKey]` page shares
(the profile menu, what opens over the page, and the notice a stale tab shows) and the sign-in
landing a switch returns through. The actors are spec 001's: the admin (in Admin mode and in
User mode), the member, the community visitor (a free-trial user whose only platform is the
community one) and the previewer.

### Route inventory

| Route                              | Who reaches it                        | What changes                                                                                        | Story   | Checkpoints           |
| ---------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- | --------------------- |
| `/platform/[tenantKey]/**`         | members, admins, community visitor    | the profile menu's Organizations and platform row; the switched-tab notice; the out-of-credits step | US1–US3 | psw-01–07, cred-01–09 |
| `/platform/[tenantKey]/onboarding` | admins and members on their first run | the out-of-credits step also opens here                                                             | US2     | cred-08               |
| `/sso-login-complete`              | the chooser's return                  | lands on the chosen platform's home                                                                 | US1     | psw-02                |

### Journey inventory

| #   | Journey                     | Actor                            | Checkpoints           | Story   |
| --- | --------------------------- | -------------------------------- | --------------------- | ------- |
| 20  | Platform switch and credits | Admin, Member, Community visitor | psw-01–07, cred-01–09 | US1–US3 |

Journey 2's nav-10 (Organizations opens the chooser in its own tab and this tab stays put) is
kept as it is; psw-01 continues it to the return.

### User Story 1 - Switch platform from the profile menu (Priority: P1)

A user opens the profile menu, picks Organizations, chooses another platform in the sign-in
app's chooser, and the CRM follows them there: this tab lands on the new platform's Home, and
every other CRM tab follows once the sign-in finishes, unless it holds work not yet saved.

**Why this priority**: A user who cannot reach their other platform cannot work there; the
switch is the way between platforms in every ibl.ai app.

**Independent Test**: Sign in as a user of two platforms, choose the second in the chooser, and
see this tab and an idle second tab on its Home, and a busy third tab holding its notice.

**Acceptance Scenarios**:

1. **Given** the profile menu, as any signed-in user, **When** Organizations is chosen, **Then**
   the sign-in app's chooser opens in its own tab and a second click brings that tab forward
   instead of opening another. _(psw-01)_
2. **Given** the chooser, **When** another platform is chosen, **Then** this tab lands on that
   platform's Home and the chooser tab closes. _(psw-02)_
3. **Given** a second, idle CRM tab on the first platform, **When** the switch finishes, **Then**
   that tab moves to the new platform's Home, and not before the sign-in finishes. _(psw-03)_
4. **Given** a link to `/platform/<key>` of another platform the user belongs to, **When**
   opened, **Then** the CRM re-enters sign-in for that platform and lands on it. _(psw-04)_
5. **Given** the profile menu as a member, or as an admin in User mode, **When** it shows,
   **Then** the platform row is a label; as an admin in Admin mode it opens Organization
   settings. _(psw-05)_
6. **Given** a second tab with an edit not yet saved, **When** the switch finishes, **Then** it
   stays, shows "You switched to {platform} in another tab." with Go, and Go takes it to the new
   platform's Home; once the edit is saved or discarded it follows by itself. _(psw-06)_
7. **Given** that tab, **When** it sends a write, **Then** nothing reaches the old platform and
   a message says the change was not saved because the user switched platform. _(psw-07)_

---

### User Story 2 - Out of credits: the one next step for each person (Priority: P1)

When the platform refuses something because its credits are spent, the CRM says so once and
opens the one thing that person can do next, over the page they are on.

**Why this priority**: Without it a refusal for credits reads as a broken screen; the person
who can fix it never learns how.

**Independent Test**: Signal a refusal for credits as each actor and see the toast and the
screen their row below names.

**Acceptance Scenarios**:

1. **Given** an admin of a platform on a plan, in Admin mode, **When** credits run out, **Then**
   a toast says so and the plan picker opens over the page in change mode, the current plan
   marked. _(cred-01)_
2. **Given** that picker, **When** the admin changes plan, **Then** the picker reports the change
   and the billing the shell shows is fetched again, without a reload. _(cred-02)_
3. **Given** that picker, **When** the admin chooses Add One-Time Credits, **Then** the picker
   closes and the account dialog opens on Billing. _(cred-03)_
4. **Given** a free-trial user on the community platform, **When** credits run out, **Then** a
   toast says so and the SDK's "Choose Your Plan" picker opens with its four plans, none of them
   on the CRM's $0 checkout. _(cred-04)_
5. **Given** a member of a platform that is not advertising, **When** credits run out, **Then** a
   toast says so and a notice says the platform has run out, with Contact Now. _(cred-05)_
6. **Given** one refusal reported twice within a second, **When** handled, **Then** one toast and
   one screen show. _(cred-06)_
7. **Given** a CRM request refused for credits, **When** it returns, **Then** the same next step
   opens and no "couldn't save" or "couldn't load" message joins it; a refusal that is an item
   paywall's opens nothing about credits. _(cred-07)_
8. **Given** the onboarding screen, **When** credits run out there, **Then** the same next step
   opens over it, without Add One-Time Credits. _(cred-08)_
9. **Given** an admin in User mode, **When** credits run out, **Then** the same change-mode picker
   opens with Add One-Time Credits, and choosing it turns Admin mode on and opens the account
   dialog on Billing. _(cred-09)_

---

### User Story 3 - One picker that knows why it opened (Priority: P2)

On the community platform the sidebar's admin cluster, the sample's writes and the sample notice
open the plan picker with the CRM's own free checkout. A refusal for credits opens the same
picker, but as the SDK's four-card plan choice. One dialog is on the page either way, and each
shows the content its cause asks for.

**Why this priority**: Two pickers mounted at once would open twice on one flag; one picker that
cannot tell its causes apart would send a refusal to the wrong checkout.

**Independent Test**: As the community visitor, open the picker from the sidebar and see the
CRM's free checkout; close it, signal a refusal for credits and see the four plans; close it and
open it from the sidebar again and see the free checkout.

**Acceptance Scenarios**:

1. **Given** the community visitor, **When** a trial-gated action and then a refusal for credits
   each open the picker, **Then** each time exactly one dialog is on the page, the first on the
   CRM's free checkout and the second with the SDK's four plans. _(cred-04, house-02)_
2. **Given** the picker opened by a refusal and closed, **When** a trial-gated action opens it
   again, **Then** it is back on the CRM's free checkout. _(cred-04)_

### Edge Cases

- The chooser closed without a choice: nothing changes in any tab.
- A pop-up blocker refuses the chooser's tab: this tab goes to the chooser instead and returns
  through the landing.
- The native app: the chooser opens in the app's own window and returns through the native
  landing (spec 001 FR-012).
- The chosen platform shows the user no CRM data: spec 001 FR-015 moves them back to the
  platform they came from, with its message.
- A busy tab whose user switches back to its platform before it is idle: the notice goes and the
  tab stays.
- An admin of the community platform itself (ibl.ai's own staff) on its free trial: the picker
  opens in change mode with no current plan.
- Billing switched off for the platform, outside onboarding: an admin is taken to the account
  dialog's Billing directly (turning Admin mode on first if needed); nobody else's step changes.
- A native build that may not sell in-app (Apple's rules): the in-app-purchase notice opens
  instead of any checkout. The CRM's macOS app answers the SDK's in-app-purchase question with
  nothing today, which the SDK reads as "may not sell" (FR-018); the iOS build does the same.
- A spend limit reached (a different refusal from spent credits): not this feature; the CRM's
  existing error handling shows it.

## Requirements _(mandatory)_

### Functional Requirements

**The platform switch**

- **FR-001**: The profile menu's Organizations entry MUST open the sign-in app's chooser through
  the SDK's own switch: its own named tab on the web, in place in the native app, and handed to
  the host when the CRM is framed. The CRM records the platform being left for this tab before it
  opens, as it does today (spec 001 FR-015).
- **FR-002**: When the chooser finishes, this tab MUST land on the chosen platform's Home. Every
  other open CRM tab MUST follow as soon as the new session is stored, never on the switch's start
  alone (spec 001 FR-014), unless FR-006 holds it.
- **FR-003**: The Organizations entry MUST show for every signed-in user, whatever the number of
  their platforms (the SDK's default). Spec 001 FR-021 is amended accordingly.
- **FR-004**: The profile menu's platform row MUST name the current platform; it opens
  Organization settings only for an admin in Admin mode on a platform other than the community
  one, and is a plain label for everyone else.
- **FR-005**: A link naming another platform the user belongs to MUST land on it after sign-in
  (spec 001 FR-014), relying on the sign-in app's switch for a requested platform.
- **FR-006**: A tab that is busy when the switch finishes (an edit not yet saved in a dialog or an
  inline field, or a CRM request still running) MUST stay and show, in the shell's quiet notice
  line, "You switched to {platform} in another tab." with Go. Go follows at once; otherwise the
  tab follows by itself as soon as it is idle. {platform} is the new platform's name.
- **FR-007**: While FR-006 holds a tab, every request it would send MUST be refused in the
  browser instead of reaching either platform. A write says where the user acted that the change
  was not saved because they switched platform; a read shows the page's existing load error. The
  tab never navigates away on its own while it is busy.

**Out of credits**

- **FR-010**: Every refusal for spent credits, from an SDK screen or the CRM's own requests,
  MUST reach one handler mounted once in the platform shell and once on the onboarding screen.
  A second report of the same refusal within one second is dropped.
- **FR-011**: The handler MUST follow the SDK's decision, which shows one toast and then:
  - a native build that may not sell in-app → the in-app-purchase notice
  - an admin of the current platform, in Admin mode or in User mode → the step in FR-012
  - a free-trial user (the community platform is their only one, not its admin), a refusal that
    carries a pricing table, or a member of an advertising platform → the SDK's "Choose Your
    Plan" picker (FR-013)
  - everyone else → the contact-your-admin notice with Contact Now
- **FR-012**: For an admin, with billing on, the plan picker MUST open over the page in change
  mode: the current plan marked, or none while the platform is the community platform on its free
  trial. A plan change refreshes the billing the shell shows. Add One-Time Credits closes the
  picker, turns Admin mode on if it is off, and opens the account dialog on Billing; on the
  onboarding screen, which has no account dialog, it is not offered. With billing off, the admin
  goes straight to Billing the same way.
- **FR-013**: The page MUST hold one plan picker, and it MUST record why it opened:
  - a trial-gated action (sidebar, sample write, sample notice): the CRM's own free checkout
    (spec 001 FR-104)
  - a refusal for credits routed to a plan choice (FR-011): the SDK's four plans, with no CRM
    checkout in place of any of them
  - an admin's refusal (FR-012): change mode

  Closing the picker forgets the cause, so a later opening shows its own.

- **FR-014**: The plan picker, the credit badge and the account dialog MUST name the platform's
  own main platform as the SDK reports it, and every checkout MUST return through the sign-in
  app with the CRM nested in the return address.
- **FR-015**: A refusal from an item paywall MUST NOT open anything about credits.
- **FR-017**: The words the credits screens show are the SDK's (toasts, picker, notices); the
  CRM adds no string to them. Where the SDK says "organization" or uses an ASCII apostrophe, the
  gap is listed below, not overridden (Principle V). FR-006 and FR-007's messages are the CRM's
  own, in its English catalog.
- **FR-018**: In the CRM's macOS and iOS apps, a refusal for credits MUST [NEEDS CLARIFICATION:
  show the in-app-purchase notice to everyone, as the SDK does today because the app's shell
  does not answer its in-app-purchase question, or open the same screens as the web, with the
  shell declaring that a build distributed outside the Mac App Store may sell?].

**Proof**

- **FR-020**: Journey 20 MUST prove psw-01 to psw-07 and cred-01 to cred-09 against a production
  build, as the admin, a member and the community visitor, without spending credits: the
  refusals are signalled by hand through the same entry the platform's would take. A refusal from
  a real platform with no credits left is checked once by hand in the QA pass.

### Changes from spec 001

- FR-021's "the platform chooser (more than one platform)" becomes "the platform chooser" for
  everyone (FR-003).
- FR-014's "a switch made in another tab is followed in this one" keeps a busy tab in place
  until it is idle (FR-006, FR-007); today it follows at once.
- The platform row's Organization settings follows FR-004; today any member of a platform other
  than the community one can open it, because the CRM passes the SDK no permissions for it.
- FR-104's plan picker keeps the CRM's free checkout for trial-gated actions only; a refusal for
  credits opens the SDK's four plans (FR-013), and an admin's opens change mode (FR-012).

### Waiting on the Platform and the SDK

| Waiting on                                                         | The app until then                                                                               | What it needs                            | Pull request |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------- | ------------ |
| "Platform" and `’` in the SDK's credit toasts and notices (FR-017) | the toasts read "Your organization has run out of credits." with an ASCII apostrophe in "You've" | the SDK's catalog change                 | none planned |
| Add credits opening in place (FR-012)                              | Add One-Time Credits closes the picker and opens Billing                                         | the SDK exporting its add-credits dialog | none planned |

### Key Entities

- **Refusal for credits**: what the platform answers when a request would spend credits the
  platform does not have; carries a sentence and, for an account owner on a free trial, a
  pricing table.
- **Billing state**: the platform's plan, whether it is on its free trial, and its credits, as
  the platform reports them to its admins.
- **Picker cause**: why the one plan picker is open (a trial-gated action, a refusal for
  credits, an admin's refusal); forgotten when it closes.
- **Platform switch**: the chooser's round trip, from the profile menu to the chosen platform's
  Home, and the other tabs that follow it, at once or once idle.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Every checkpoint of journey 20 passes on a throwaway platform against a production
  build, as each actor it names, and the run is named in the announcement.
- **SC-002**: After choosing a platform in the chooser, the user is on its Home in this tab and in
  every idle CRM tab within 5 seconds of the chooser closing; a busy tab shows its notice within
  the same 5 seconds and follows within 5 seconds of becoming idle.
- **SC-003**: For each actor, a refusal for credits shows exactly one toast and exactly one
  screen, and that screen is the one FR-011 names.
- **SC-004**: An admin out of credits changes plan without leaving the page they were on, in
  either mode.
- **SC-005**: No member and no admin in User mode reaches Organization settings from the profile
  menu's platform row.
- **SC-006**: No write sent from a tab held by FR-006 reaches any platform.
- **SC-007**: Every file the change touches keeps ≥ 95 % line coverage, and the gates of
  Principle VI pass.

## Assumptions

- The hosted platform, where the CRM's `NEXT_PUBLIC_MAIN_TENANT_KEY` and the SDK's main
  platform are both `main`. The community sample keeps reading the CRM's key; billing reads the
  SDK's.
- Billing is on for the hosted platform, as the credit badge already assumes.
- The platform does not meter the CRM's own routes (the DM's CRM app has no credit check), so
  today only SDK screens the CRM mounts can be refused for credits; the CRM's own requests take
  the same path if that changes.
- The CRM is not framed by another site today; FR-001's framed path is the SDK's and is not
  proven by a journey.
- "Unsaved" (FR-006) means an open create or edit dialog, or an inline field being edited, whose
  value differs from what it opened with. A saved view's unsaved draft does not hold a tab: it is
  a way of looking at a list, not a change to a record.
- FR-006 and FR-007 add three English strings (the notice, Go, the write refusal); the wording
  here is the proposal and the maintainer's to change.
- The SDK's decision about who is an admin reads the platform's admin flag, not the CRM's Admin
  mode: an admin in User mode is treated as an admin by FR-011.
