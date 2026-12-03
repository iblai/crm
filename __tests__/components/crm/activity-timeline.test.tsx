import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { ActivityRow, ActivityTimeline } from "@/components/crm/activity-timeline";
import { formatDate, formatTime } from "@/lib/crm/format";
import type { Activity } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** The writes the timeline sends, as `METHOD /path/ body`, the CRM base cut off. */
const sent: string[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method !== "GET") {
    sent.push(`${request.method} ${request.url.replace(CRM, "")} ${await request.clone().text()}`);
  }
  return answer(request);
});

/** From here on every read hangs, as a reload still on its way. */
function stallReads() {
  const send = globalThis.fetch;
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, init) =>
      new Request(input, init).method === "GET" ? new Promise(() => {}) : send(input, init),
    );
  onTestFinished(() => spy.mockRestore());
}

const DAY = 86_400_000;
const NOW = Date.now();
const at = (days: number) => new Date(NOW + days * DAY).toISOString();

const activity = (id: number, title: string, over: Partial<Activity> = {}): Activity => ({
  id,
  platform: 1,
  title,
  type: "call",
  schedule_from: null,
  is_done: false,
  done_at: null,
  person: "p-1",
  owner: null,
  reminder_sent: false,
  created_at: at(-7),
  updated_at: at(-7),
  ...over,
});

/** Each section is the platform's own query, paged: Open soonest first, History by last change. */
const section = (record: string, kind: "open" | "history", pageNumber = 1) =>
  `GET ${CRM}/activities/?${record}&is_done=${kind === "history"}&ordering=${
    kind === "history" ? "-updated_at" : "schedule_from"
  }&page=${pageNumber}&page_size=50`;
const OPEN = section("person=p-1", "open");
const HISTORY = section("person=p-1", "history");
const page = (results: Activity[], count = results.length, next: number | null = null): Reply => ({
  body: { count, next_page: next, previous_page: null, results },
});

// In the platform's order: it sorts, the timeline doesn't.
const OPEN_ROWS = [
  activity(2, "Send the proposal", {
    type: "email",
    schedule_from: at(-3),
    deal: 12,
    organization: "o-1",
    owner: 42,
  }),
  activity(3, "Site visit", {
    type: "meeting",
    schedule_from: at(0),
    location: "Video call",
    comment: "Bring the floor plan",
    owner: 9,
  }),
  activity(1, "Pricing call", { schedule_from: at(1), owner: 7 }),
  activity(5, "Quarterly review", { type: "meeting", schedule_from: at(10) }),
  activity(4, "Follow up", { type: "task" }),
];
const DONE_ROWS = [
  activity(7, "Stage changed", { type: "note", is_done: true, done_at: at(-1) }),
  activity(8, "Intro note", { type: "note", is_done: true, updated_at: at(-2) }),
  activity(6, "Kick-off call", { is_done: true, done_at: at(-5) }),
];
const ROWS = [...OPEN_ROWS, ...DONE_ROWS];
const byId = (id: number) => ROWS.find((a) => a.id === id)!;

/** The person's timeline, its Open and History answered by `open` and `history`. */
const show = (open: Reply, history: Reply = page([]), replies: Record<string, Reply> = {}) =>
  renderWithProviders(<ActivityTimeline person="p-1" />, {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme", id: "p-1" },
    replies: { [OPEN]: open, [HISTORY]: history, ...replies },
  });

/** A section's rows, top to bottom, by the start of its heading. */
const rows = (heading: RegExp) =>
  within(screen.getByRole("heading", { name: heading }).closest("section")!)
    .getAllByRole("listitem")
    .map((row) => row.textContent);
const row = (title: string) => screen.getByText(title).closest("li")!;

beforeEach(() => {
  sent.length = 0;
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

describe("ActivityTimeline", () => {
  it("keeps the composer over the spinner, in a frame of its own, until both sections load", async () => {
    const { container } = show(page(OPEN_ROWS), { pending: true });
    expect(screen.getByRole("textbox", { name: "Activity title" })).toBeDefined();
    const spinner = screen.getByRole("status", { name: "Loading…" });
    expect(spinner.classList.contains("h-48")).toBe(true);
    // Open has answered, History hasn't: the timeline paints whole or not at all.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText("Pricing call")).toBeNull();
    expect(screen.queryByText(/^No activity yet/)).toBeNull();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("lists each section as the platform orders it, counted by the platform", async () => {
    show(page(OPEN_ROWS, 5), page(DONE_ROWS, 3));
    await screen.findByText("Pricing call");
    expect(screen.queryByRole("status")).toBeNull();
    expect(rows(/^Open · 5/)).toEqual([
      expect.stringMatching(/^Send the proposal/),
      expect.stringMatching(/^Site visit/),
      expect.stringMatching(/^Pricing call/),
      expect.stringMatching(/^Quarterly review/),
      expect.stringMatching(/^Follow up/),
    ]);
    expect(rows(/^History · 3/)).toEqual([
      expect.stringMatching(/^Stage changed/),
      expect.stringMatching(/^Intro note/),
      expect.stringMatching(/^Kick-off call/),
    ]);
    const proposal = within(row("Send the proposal"));
    expect(
      proposal.getByText(
        `Overdue · ${formatDate(at(-3), "en", { month: "short", day: "numeric" })}`,
      ),
    ).toBeDefined();
    expect(proposal.getByText("User #42")).toBeDefined();
    expect(proposal.getByRole("link", { name: "Deal #12" }).getAttribute("href")).toBe(
      "/platform/acme/deals/12",
    );
    expect(proposal.getByRole("link", { name: "View organization" }).getAttribute("href")).toBe(
      "/platform/acme/organizations/o-1",
    );
    const visit = within(row("Site visit"));
    expect(visit.getByText(`Today · ${formatTime(at(0))}`)).toBeDefined();
    expect(visit.getByText("Video call")).toBeDefined();
    expect(visit.getByText("Bring the floor plan")).toBeDefined();
    // The platform names no owner, the signed-in user's included (FR-043).
    expect(visit.getByText("User #9")).toBeDefined();
    expect(within(row("Pricing call")).getByText(`Tomorrow · ${formatTime(at(1))}`)).toBeDefined();
    expect(within(row("Pricing call")).getByText("User #7")).toBeDefined();
    expect(within(row("Quarterly review")).getByText(formatDate(at(10)))).toBeDefined();
    expect(within(row("Follow up")).getByText("Unscheduled")).toBeDefined();
    expect(within(row("Follow up")).getByText("Unassigned")).toBeDefined();
    expect(within(row("Kick-off call")).getByText("done 5 days ago")).toBeDefined();
    expect(within(row("Intro note")).getByText("done 2 days ago")).toBeDefined();
    // The DM's own stage-change note is read-only.
    expect(within(row("Stage changed")).queryByRole("button")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Mark as done" })).toHaveLength(5);
    expect(screen.getAllByRole("button", { name: "Mark as not done" })).toHaveLength(2);
  });

  it("pages a section through every activity, keeping the shown page marked busy until the next arrives", async () => {
    const user = userEvent.setup();
    const later = activity(60, "Renewal call", { schedule_from: at(40) });
    show(page(OPEN_ROWS, 51, 2), page(DONE_ROWS), {
      [section("person=p-1", "open", 2)]: page([later], 51),
    });
    await screen.findByText("Pricing call");
    // The platform's count, not the rows on the page.
    const open = screen.getByRole("heading", { name: /^Open · 51/ }).closest("section")!;
    expect(within(open).getByText("1–50 of 51 activities")).toBeDefined();
    // History fits on one page: no bar.
    const history = screen.getByRole("heading", { name: /^History · 3/ }).closest("section")!;
    expect(within(history).queryByRole("button", { name: "Next" })).toBeNull();
    stallReads();
    await user.click(within(open).getByRole("button", { name: "Next" }));
    const busy = open.closest("[aria-busy]")!;
    await waitFor(() => expect(busy.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByText("Pricing call")).toBeDefined();
  });

  it("shows the next page of a section in place of the first", async () => {
    const user = userEvent.setup();
    const later = activity(60, "Renewal call", { schedule_from: at(40) });
    show(page(OPEN_ROWS, 51, 2), page(DONE_ROWS), {
      [section("person=p-1", "open", 2)]: {
        body: { count: 51, next_page: null, previous_page: 1, results: [later] },
      },
    });
    await screen.findByText("Pricing call");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Renewal call")).toBeDefined();
    expect(screen.queryByText("Pricing call")).toBeNull();
    expect(screen.getByText("51–51 of 51 activities")).toBeDefined();
    expect(rows(/^History · 3/)).toHaveLength(3);
  });

  it("links neither the deal nor the organization the timeline belongs to", async () => {
    const replies = {
      [section("deal=12", "open")]: page([byId(2)]),
      [section("deal=12", "history")]: page([]),
      [section("organization=o-1", "open")]: page([byId(2)]),
      [section("organization=o-1", "history")]: page([]),
    };
    renderWithProviders(<ActivityTimeline person="p-1" deal={12} />, {
      path: "/platform/acme/deals/12",
      params: { tenantKey: "acme" },
      replies,
    });
    await screen.findByText("Send the proposal");
    expect(screen.queryByRole("link", { name: "Deal #12" })).toBeNull();
    expect(screen.getByRole("link", { name: "View organization" })).toBeDefined();
    renderWithProviders(<ActivityTimeline organization="o-1" showDealLinks={false} />, {
      path: "/platform/acme/organizations/o-1",
      params: { tenantKey: "acme" },
      replies,
    });
    await waitFor(() => expect(screen.getAllByText("Send the proposal")).toHaveLength(2));
    expect(screen.getAllByRole("link", { name: "View organization" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Deal #12" })).toBeNull();
  });

  it("says when there is nothing yet", async () => {
    show(page([]));
    expect(await screen.findByText(/^No activity yet/)).toBeDefined();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("says why the timeline couldn't load, never that it is empty", async () => {
    show({ status: 500, body: { detail: "The CRM is down." } });
    expect(await screen.findByText("The CRM is down.")).toBeDefined();
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(screen.queryByText(/^No activity yet/)).toBeNull();
  });

  it("logs a note with Enter, then clears and folds the composer", async () => {
    const user = userEvent.setup();
    show(page([]), page([]), {
      [`POST ${CRM}/activities/`]: { status: 201, body: activity(9, "Called back") },
    });
    await screen.findByText(/^No activity yet/);
    const title = screen.getByRole("textbox", { name: "Activity title" });
    expect(screen.getByRole("button", { name: "Add" }).hasAttribute("disabled")).toBe(true);
    await user.type(title, "   {Enter}");
    expect(sent).toEqual([]);
    await user.type(title, "Called back {Enter}");
    await waitFor(() => expect(success).toHaveBeenCalledWith("Note added"));
    expect(sent).toEqual([
      'POST /activities/ {"title":"Called back","type":"note","person":"p-1","owner":7,"schedule_from":null,"is_done":true}',
    ]);
    expect((title as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("textbox", { name: "Details" })).toBeNull();
  });

  it("logs one activity however often Enter is pressed while the first is on its way", async () => {
    const user = userEvent.setup();
    show(page([]), page([]), { [`POST ${CRM}/activities/`]: { pending: true } });
    await screen.findByText(/^No activity yet/);
    const title = screen.getByRole("textbox", { name: "Activity title" });
    await user.type(title, "Called back{Enter}{Enter}");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Add" }).hasAttribute("disabled")).toBe(true);
  });

  it("schedules a call with details, a place and a reminder", async () => {
    const user = userEvent.setup();
    show(page([]), page([]), {
      [`POST ${CRM}/activities/`]: { status: 201, body: activity(9, "Demo") },
    });
    await screen.findByText(/^No activity yet/);
    await user.click(screen.getByRole("combobox", { name: "Activity type" }));
    await user.click(await screen.findByRole("option", { name: "Call" }));
    await user.click(screen.getByRole("textbox", { name: "Activity title" }));
    await user.keyboard("Demo");
    await user.type(screen.getByRole("textbox", { name: "Details" }), " Show the board ");
    const remind = screen.getByRole("checkbox", { name: /^Remind the owner/ });
    expect(remind.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("— needs a time")).toBeDefined();
    fireEvent.change(screen.getByLabelText("When"), { target: { value: "2099-01-05T10:00" } });
    await user.type(screen.getByRole("textbox", { name: "Location / link" }), " Office ");
    await user.click(remind);
    await user.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity logged"));
    const when = new Date("2099-01-05T10:00").toISOString();
    expect(sent).toEqual([
      `POST /activities/ {"title":"Demo","type":"call","comment":"Show the board","person":"p-1","owner":7,"schedule_from":"${when}","location":"Office","reminder_at":"${when}","is_done":false}`,
    ]);
  });

  it("logs a call given no time as done, now, so Activities lists it under Done", async () => {
    const user = userEvent.setup();
    show(page([]), page([]), {
      [`POST ${CRM}/activities/`]: { status: 201, body: activity(9, "Called Ada") },
    });
    await screen.findByText(/^No activity yet/);
    await user.click(screen.getByRole("combobox", { name: "Activity type" }));
    await user.click(await screen.findByRole("option", { name: "Call" }));
    const before = Date.now();
    await user.type(screen.getByRole("textbox", { name: "Activity title" }), "Called Ada{Enter}");
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity logged"));
    const body = JSON.parse((sent[0] as string).replace("POST /activities/ ", ""));
    expect(body).toMatchObject({ title: "Called Ada", type: "call", is_done: true });
    expect(Date.parse(body.schedule_from)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(body.schedule_from)).toBeLessThanOrEqual(Date.now());
  });

  it("keeps what was typed when the platform refuses a log, saying why", async () => {
    const user = userEvent.setup();
    show(page([]), page([]), {
      [`POST ${CRM}/activities/`]: { status: 400, body: { detail: "Title is too long." } },
    });
    await screen.findByText(/^No activity yet/);
    const title = screen.getByRole("textbox", { name: "Activity title" });
    await user.type(title, "Called back{Enter}");
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Title is too long."));
    expect((title as HTMLInputElement).value).toBe("Called back");
    expect(success).not.toHaveBeenCalled();
  });

  it("ticks open work done and done work open again", async () => {
    const user = userEvent.setup();
    show(page([byId(1)]), page([byId(6)]), {
      [`POST ${CRM}/activities/1/done/`]: { body: { ...byId(1), is_done: true } },
      [`PATCH ${CRM}/activities/6/`]: { body: { ...byId(6), is_done: false } },
    });
    await screen.findByText("Pricing call");
    await user.click(screen.getByRole("button", { name: "Mark as done" }));
    await user.click(screen.getByRole("button", { name: "Mark as not done" }));
    await waitFor(() =>
      expect(sent).toEqual([
        "POST /activities/1/done/ {}",
        'PATCH /activities/6/ {"is_done":false}',
      ]),
    );
    expect(failure).not.toHaveBeenCalled();
  });

  it("says why a tick didn't take", async () => {
    const user = userEvent.setup();
    show(page([byId(1)]), page([]), {
      [`POST ${CRM}/activities/1/done/`]: { status: 403, body: { detail: "Not yours to close." } },
    });
    await user.click(await screen.findByRole("button", { name: "Mark as done" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
  });

  it("deletes an activity once confirmed", async () => {
    const user = userEvent.setup();
    show(page([byId(1), byId(4)]), page([]), { [`DELETE ${CRM}/activities/1/`]: { status: 204 } });
    await screen.findByText("Pricing call");
    await user.click(within(row("Pricing call")).getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this activity?" });
    expect(
      within(dialog).getByText("“Pricing call” will be removed from the timeline."),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity deleted"));
    expect(sent).toEqual(["DELETE /activities/1/ "]);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the dialog open when a delete fails, saying why", async () => {
    const user = userEvent.setup();
    show(page([byId(1)]), page([]), { [`DELETE ${CRM}/activities/1/`]: { status: 500 } });
    await user.click(await screen.findByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this activity?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith(
        "The platform couldn’t do that, so nothing changed. Try again.",
      ),
    );
    expect(screen.getByRole("alertdialog", { name: "Delete this activity?" })).toBeDefined();
  });

  it("keeps the timeline on screen, marked busy, while it reloads", async () => {
    const user = userEvent.setup();
    show(page([byId(1)]), page([byId(6)]), {
      [`POST ${CRM}/activities/1/done/`]: { body: { ...byId(1), is_done: true } },
    });
    await screen.findByText("Pricing call");
    const timeline = screen.getByRole("heading", { name: /^Open/ }).closest("[aria-busy]")!;
    expect(timeline.getAttribute("aria-busy")).toBe("false");
    expect(timeline.contains(screen.getByRole("textbox", { name: "Activity title" }))).toBe(false);
    stallReads();
    await user.click(screen.getByRole("button", { name: "Mark as done" }));
    await waitFor(() => expect(timeline.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByText("Pricing call")).toBeDefined();
    expect(screen.getByText("Kick-off call")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("ActivityRow", () => {
  it("offers an edit and links the person where a list asks for them", async () => {
    const user = userEvent.setup();
    const edit = vi.fn<() => void>();
    renderWithProviders(
      <ul>
        <ActivityRow activity={byId(1)} showPersonLink onEdit={edit} />
        <ActivityRow activity={byId(7)} showPersonLink onEdit={edit} />
      </ul>,
      { path: "/platform/acme/activities", params: { tenantKey: "acme" } },
    );
    expect(screen.getAllByRole("link", { name: "View person" })[0].getAttribute("href")).toBe(
      "/platform/acme/people/p-1",
    );
    // The DM's stage-change note can't be edited.
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(edit).toHaveBeenCalledTimes(1);
  });
});

describe("ActivityTimeline for a role that can't write activities (FR-004)", () => {
  it("lists the activities with no composer, and no Done, Edit or delete on a row", async () => {
    renderWithProviders(<ActivityTimeline person="p-1" />, {
      path: "/platform/acme/people/p-1",
      params: { tenantKey: "acme", id: "p-1" },
      replies: { [OPEN]: page([activity(1, "Call Ada")]), [HISTORY]: page([]) },
      canWrite: () => false,
    });
    expect(await screen.findByText("Call Ada")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
  });
});
