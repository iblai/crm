import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import DealDetailPage from "@/app/platform/[tenantKey]/deals/[id]/page";
import { BreadcrumbProvider, Breadcrumbs } from "@/components/crm/breadcrumbs";
import type { Deal, Pipeline, PipelineStage } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../../utils/render";

// cmdk (the tag and record pickers) measures its list and scrolls to the picked row; jsdom
// does neither.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = () => {};

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** Every request the page sends, as `METHOD /path/ body`, the CRM base cut off. */
const sent: string[] = [];
/** Requests left unanswered from now on, by `"METHOD url"`: a reload held in flight. */
const held = new Set<string>();
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const body = await request.clone().text();
  sent.push(`${request.method} ${request.url.replace(CRM, "")}${body ? ` ${body}` : ""}`);
  if (held.has(`${request.method} ${request.url}`)) return new Promise<Response>(() => {});
  return answer(request);
});

// The sample's first deal: Alder Health's patient portal, in Negotiation, starred.
const PORTAL = "101";
const NOAH = "5a3e0001-0000-4000-8000-000000000002";
const ALDER = "5a3e0002-0000-4000-8000-000000000001";

const ID = 7;
const RECORD = `${CRM}/deals/${ID}/`;
const HISTORY = `GET ${RECORD}history/`;
const AT = "2026-11-01T10:00:00Z";
const EMPTY = { count: 0, next_page: null, previous_page: null, results: [] };

const stage = (
  id: number,
  name: string,
  probability: number,
  extra: Partial<PipelineStage> = {},
): PipelineStage => ({
  id,
  pipeline: 1,
  code: name.toLowerCase(),
  name,
  probability,
  sort_order: id,
  created_at: AT,
  updated_at: AT,
  ...extra,
});
const SALES: Pipeline = {
  id: 1,
  platform: 1,
  name: "Sales",
  code: "sales",
  is_default: true,
  stages: [
    stage(1, "Lead", 10),
    stage(2, "Proposal", 50),
    stage(3, "Won", 100, { is_won: true }),
    stage(4, "Lost", 0, { is_lost: true }),
  ],
  created_at: AT,
  updated_at: AT,
};
const RENEWALS: Pipeline = {
  ...SALES,
  id: 2,
  name: "Renewals",
  code: "renewals",
  is_default: false,
  stages: [stage(21, "Renew", 60, { pipeline: 2 }), stage(22, "Renewed", 100, { is_won: true })],
};
const source = (id: number, name: string) => ({
  id,
  platform: 1,
  name,
  code: name.toLowerCase(),
  created_at: AT,
  updated_at: AT,
});

const fleet = (over: Partial<Deal> = {}): Deal => ({
  id: ID,
  platform: 1,
  title: "Fleet renewal",
  description: "",
  lead_value: "1200.00",
  currency: "USD",
  status: "open",
  is_stale: false,
  expected_close_date: "2099-01-15",
  closed_at: null,
  person: "p-1",
  person_name: "Grace Hopper",
  organization: "o-1",
  organization_name: "Navy",
  pipeline: 1,
  stage: 2,
  source: 1,
  owner: null,
  tags: [{ id: 3, name: "Fleet", color: "#0058cc" }],
  created_at: AT,
  updated_at: AT,
  ...over,
});
const WON = { status: "won", stage: 3, closed_at: "2026-11-30T16:00:00Z" } as const;

/** The Pipeline and Source pickers' first pages, read once a picker opens, never as a lookup. */
const LOOKUPS: Record<string, Reply> = {
  [`GET ${CRM}/pipelines/`]: { body: { ...EMPTY, count: 2, results: [SALES, RENEWALS] } },
  [`GET ${CRM}/lead-sources/?page_size=100`]: {
    body: { ...EMPTY, count: 2, results: [source(1, "Website"), source(2, "Referral")] },
  },
};
/** What a loaded deal also asks for: its pipeline, its star, the owners and its timeline. */
const AROUND: Record<string, Reply> = {
  ...LOOKUPS,
  [`GET ${CRM}/pipelines/1/`]: { body: SALES },
  // The deal's source, named by the platform.
  [`GET ${CRM}/lead-sources/1/`]: { body: source(1, "Website") },
  [`GET ${CRM}/favorites/?page_size=100&deal=${ID}`]: { body: EMPTY },
  [`GET ${CRM}/members/`]: { body: EMPTY },
  [`GET ${CRM}/activities/?deal=${ID}&is_done=false&ordering=schedule_from&page=1&page_size=50`]: {
    body: EMPTY,
  },
  [`GET ${CRM}/activities/?deal=${ID}&is_done=true&ordering=-updated_at&page=1&page_size=50`]: {
    body: EMPTY,
  },
};

const page = (
  <BreadcrumbProvider>
    <Breadcrumbs />
    <main>
      <DealDetailPage />
    </main>
  </BreadcrumbProvider>
);

/** The page on the community platform, whose sample answers every read. */
const showSample = (id = PORTAL) =>
  renderWithProviders(page, {
    path: `/platform/main/deals/${id}`,
    params: { tenantKey: "main", id },
  });

/** The page on a platform of its own, given what it asks for. */
const show = (replies: Record<string, Reply>, id = String(ID)) =>
  renderWithProviders(page, {
    path: `/platform/acme/deals/${id}`,
    params: { tenantKey: "acme", id },
    replies,
  });

/** The fleet deal, loaded, with these writes answered. */
async function showFleet(over: Partial<Deal> = {}, replies: Record<string, Reply> = {}) {
  const view = show({ [`GET ${RECORD}`]: { body: fleet(over) }, ...AROUND, ...replies });
  await screen.findByRole("button", { name: "Add to favorites" });
  return view;
}

const patched = (body: object) => `PATCH /deals/${ID}/ ${JSON.stringify(body)}`;

beforeEach(() => {
  sent.length = 0;
  held.clear();
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

// The last cleanup can leave a closing dialog's animation frame pending; let it run before jsdom
// closes, or it throws into a closed window.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("DealDetailPage", () => {
  it("shows the spinner alone, named for screen readers, until the deal arrives", () => {
    show({ [`GET ${RECORD}`]: { pending: true }, ...LOOKUPS });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(main.textContent).toBe("");
    expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toContain("Deal");
  });

  it.each([`GET ${CRM}/pipelines/1/`])(
    "keeps the spinner until %s arrives, so the stage pills never pop in",
    async (held) => {
      show({ [`GET ${RECORD}`]: { body: fleet() }, ...AROUND, [held]: { pending: true } });
      // The deal is here: the top bar already names it.
      const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(await within(crumbs).findByText("Fleet renewal")).toBeDefined();
      const main = screen.getByRole("main");
      expect(within(main).getByRole("status", { name: "Loading…" })).toBeDefined();
      expect(main.textContent).toBe("");
    },
  );

  it("never shows the stages of the pipeline a deal just left", async () => {
    const user = userEvent.setup({ delay: null });
    const record: Reply = { body: fleet() };
    await showFleet(
      {},
      {
        [`GET ${RECORD}`]: record,
        [`PATCH ${RECORD}`]: { body: fleet({ pipeline: 2, stage: 21 }) },
        [`GET ${CRM}/pipelines/2/`]: { pending: true },
      },
    );
    // The reload after the save finds the deal in Renewals.
    Object.assign(record, { body: fleet({ pipeline: 2, stage: 21 }) });
    await user.click(screen.getByRole("combobox", { name: "Pipeline" }));
    // Another pipeline's first open stage; the pills move it on from there.
    await user.click(await screen.findByRole("option", { name: "Renewals" }));
    expect(await screen.findByText("Stage #21")).toBeDefined();
    expect(screen.getAllByText("Pipeline #2").length).toBeGreaterThan(0);
    expect(screen.queryByRole("navigation", { name: "Pipeline stage" })).toBeNull();
  });

  it("names the pipeline and stage by id when the platform can’t read the deal’s pipeline", async () => {
    await showFleet({}, { [`GET ${CRM}/pipelines/1/`]: { status: 500 } });
    expect(screen.getAllByText("Pipeline #1")).toHaveLength(2);
    expect(screen.getByText("Stage #2")).toBeDefined();
    expect(screen.queryByRole("navigation", { name: "Pipeline stage" })).toBeNull();
  });

  it("lays out the deal: header, stage pills, fields, tabs and actions", async () => {
    showSample();
    const title = "Alder Health — Patient portal rollout";
    expect(await screen.findByRole("button", { name: title })).toBeDefined();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Deals" }).getAttribute("href")).toBe(
      "/platform/main/deals",
    );
    expect(crumbs.textContent).toContain(title);

    expect(screen.getByText("Open")).toBeDefined();
    expect(screen.getAllByText("$48,000")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Noah Fischer" }).getAttribute("href")).toBe(
      `/platform/main/people/${NOAH}`,
    );
    expect(screen.getByRole("link", { name: "Alder Health" }).getAttribute("href")).toBe(
      `/platform/main/organizations/${ALDER}`,
    );
    expect(screen.getAllByText("Sales")).toHaveLength(2);
    expect(screen.getByText(/^Closes /)).toBeDefined();

    const pills = screen.getByRole("navigation", { name: "Pipeline stage" });
    expect(within(pills).getByRole("button", { current: "step" }).textContent).toBe(
      "Negotiation 75%",
    );
    expect(within(pills).getAllByRole("button")).toHaveLength(6);

    expect(screen.getByRole("button", { name: "Noah Fischer" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Open person" }).getAttribute("href")).toBe(
      `/platform/main/people/${NOAH}`,
    );
    expect(screen.getByRole("link", { name: "Open organization" })).toBeDefined();
    // The current pill, and the Stage row.
    expect(screen.getAllByText("Negotiation")).toHaveLength(2);
    expect(screen.getByRole("combobox", { name: "Currency" }).textContent).toContain("USD");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Source" }).textContent).toContain("Referral"),
    );
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toContain("Ann Lee");
    expect(screen.getByRole("button", { name: "Remove tag Priority" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Patient portal rollout for Alder Health." }),
    ).toBeDefined();

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Activity",
      "History",
    ]);
    expect(await screen.findByText("Contract walkthrough")).toBeDefined();

    expect(screen.getByRole("button", { name: "Remove from favorites" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Mark won" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Mark lost" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete deal" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
  });

  it("opens the deal’s history", async () => {
    const user = userEvent.setup({ delay: null });
    showSample();
    await user.click(await screen.findByRole("tab", { name: "History" }));
    expect(await screen.findByText(/created this record/)).toBeDefined();
  });

  it("shows when and why a lost deal closed, offering to reopen it", async () => {
    showSample("110");
    expect(
      await screen.findByRole("button", { name: "Bluewater Logistics — Customs integration" }),
    ).toBeDefined();
    expect(
      screen.getByRole("heading", { level: 1, name: "Bluewater Logistics — Customs integration" }),
    ).toBeDefined();
    expect(screen.getByText("Lost reason")).toBeDefined();
    expect(screen.getByText("Chose an in-house build")).toBeDefined();
    expect(screen.getByText("Closed at")).toBeDefined();
    expect(screen.getByText("Closed lost")).toBeDefined();
    expect(screen.getByRole("button", { name: "Reopen" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Mark won" })).toBeNull();
  });

  it("says a deal id that isn’t a number names no deal, without asking for one", async () => {
    const user = userEvent.setup({ delay: null });
    show(LOOKUPS, "abc");
    expect(screen.getByText("Deal not found")).toBeDefined();
    expect(
      screen.getByText("This deal may have been deleted, or it belongs to another platform."),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Back to deals" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals");
    expect(sent.filter((line) => line.includes("/deals/"))).toEqual([]);
  });

  it("says an unknown deal isn’t found", async () => {
    showSample("999");
    expect(await screen.findByText("Deal not found")).toBeDefined();
    expect(screen.getByRole("button", { name: "Back to deals" })).toBeDefined();
  });

  it("says why the deal couldn’t load, rather than an empty page", async () => {
    show({
      [`GET ${RECORD}`]: { status: 500, body: { detail: "The CRM is down for maintenance." } },
      ...LOOKUPS,
    });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
  });

  it("keeps the deal on screen, marked busy, while it reloads after a save", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    const region = screen.getByRole("main").firstElementChild!;
    expect(region.getAttribute("aria-busy")).toBe("false");
    held.add(`GET ${RECORD}`);
    await user.click(screen.getByRole("button", { name: "Fleet renewal" }));
    await user.type(screen.getByRole("textbox", { name: "Title" }), " 2027{Enter}");
    await waitFor(() => expect(region.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByRole("button", { name: "Fleet renewal" })).toBeDefined();
  });

  it("marks an open deal overdue once its close date has passed", async () => {
    await showFleet({ expected_close_date: "2020-01-15" });
    expect(screen.getByText("Overdue · Jan 15, 2020")).toBeDefined();
  });

  it.each([
    ["Title", "Fleet renewal", " Fleet renewal 2027 ", { title: "Fleet renewal 2027" }],
    ["Value", "$1,200", "2500", { lead_value: "2500" }],
    ["Expected close", "Jan 15, 2099", "", { expected_close_date: null }],
  ])("saves the %s field as the API takes it", async (field, open, text, body) => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    await user.click(screen.getByRole("button", { name: open }));
    await user.clear(screen.getByLabelText(field));
    if (text) await user.paste(text);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByLabelText(field)).toBeNull());
    expect(sent).toContain(patched(body));
  });

  it.each([
    ["cleared", "", "This can’t be empty."],
    ["negative", "-5", "Enter 0 or more, with at most twelve digits before the point."],
    [
      "13 digits long",
      "1234567890123",
      "Enter 0 or more, with at most twelve digits before the point.",
    ],
  ])("refuses a Value %s where it is typed, sending nothing (deal-23)", async (_, text, why) => {
    const user = userEvent.setup({ delay: null });
    await showFleet();
    await user.click(screen.getByRole("button", { name: "$1,200" }));
    await user.clear(screen.getByLabelText("Value"));
    if (text) await user.paste(text);
    await user.keyboard("{Enter}");
    expect(await screen.findByText(why)).toBeDefined();
    expect(screen.getByLabelText("Value")).toBeDefined();
    expect(sent.filter((s) => s.startsWith("PATCH"))).toEqual([]);
  });

  it("saves a new close date", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    await user.click(screen.getByRole("button", { name: "Jan 15, 2099" }));
    const input = screen.getByLabelText("Expected close");
    await user.clear(input);
    await user.type(input, "2099-02-01{Enter}");
    await waitFor(() => expect(sent).toContain(patched({ expected_close_date: "2099-02-01" })));
  });

  it("saves the description once Ctrl+Enter ends it", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    await user.click(screen.getByRole("button", { name: "Add a description" }));
    await user.paste("Two trucks");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(sent).toContain(patched({ description: "Two trucks" })));
  });

  it.each([
    ["Currency", "EUR", { currency: "EUR" }],
    ["Source", "Referral", { source: 2 }],
    ["Source", "No source", { source: null }],
    ["Owner", "Ann Lee (me)", { owner: 7 }],
    ["Pipeline", "Renewals", { pipeline: 2, stage: 21 }],
  ])("saves the %s picked: %s", async (field, option, body) => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    await user.click(screen.getByRole("combobox", { name: field }));
    await user.click(await screen.findByRole("option", { name: option }));
    await waitFor(() => expect(sent).toContain(patched(body)));
  });

  it.each([
    ["o-1", { person: "p-9", organization: "o-2" }],
    [null, { person: "p-9" }],
  ])(
    "saves another person, with their organization when the deal has one (%s)",
    async (organization, body) => {
      const user = userEvent.setup({ delay: null });
      await showFleet(
        { organization, organization_name: organization ? "Navy" : null },
        {
          [`PATCH ${RECORD}`]: { body: fleet() },
          [`GET ${CRM}/search/?q=Ada&limit=10`]: {
            body: {
              q: "Ada",
              persons: [{ id: "p-9", name: "Ada Lovelace", organization: "o-2" }],
              organizations: [],
            },
          },
        },
      );
      await user.click(screen.getByRole("button", { name: "Grace Hopper" }));
      await user.click(await screen.findByPlaceholderText("Type to search…"));
      await user.paste("Ada");
      // The option's name starts with the avatar's initials.
      await user.click(await screen.findByRole("option", { name: /Ada Lovelace$/ }));
      await waitFor(() => expect(sent).toContain(patched(body)));
    },
  );

  it("takes the deal off its organization", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`PATCH ${RECORD}`]: { body: fleet() } });
    await user.click(screen.getByRole("button", { name: "Navy" }));
    await user.click(await screen.findByRole("option", { name: "No organization" }));
    await waitFor(() => expect(sent).toContain(patched({ organization: null })));
  });

  it("attaches a tag and removes one", async () => {
    const user = userEvent.setup({ delay: null });
    const urgent = { id: 4, name: "Urgent", color: "#dc2626" };
    await showFleet(
      {},
      {
        [`GET ${CRM}/tags/?page_size=100`]: {
          body: { ...EMPTY, count: 2, results: [fleet().tags[0], urgent] },
        },
        [`POST ${CRM}/deals/${ID}/tags/`]: { status: 201, body: { assignment_id: 9, tag: urgent } },
        [`DELETE ${CRM}/deals/${ID}/tags/3/`]: { status: 204 },
      },
    );
    await user.click(screen.getByRole("button", { name: "Add", expanded: false }));
    await user.click(await screen.findByRole("option", { name: "Urgent" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove tag Fleet" }));
    await waitFor(() =>
      expect(sent).toEqual(
        expect.arrayContaining([
          `POST /deals/${ID}/tags/ {"tag_id":4}`,
          `DELETE /deals/${ID}/tags/3/`,
        ]),
      ),
    );
    expect(failure).not.toHaveBeenCalled();
  });

  it("stars the deal into Favorites", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${CRM}/favorites/`]: { status: 201, body: { id: 1, deal: ID } } });
    await user.click(screen.getByRole("button", { name: "Add to favorites" }));
    await waitFor(() => expect(sent).toContain(`POST /favorites/ {"deal":${ID}}`));
  });

  it("moves the deal to an open stage at once, and stays put on its own stage", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${RECORD}move-stage/`]: { body: fleet({ stage: 1 }) } });
    await user.click(screen.getByRole("button", { name: "Proposal 50%: current stage" }));
    await user.click(screen.getByRole("button", { name: "Lead 10%: move this deal here" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Moved to Lead"));
    expect(sent.filter((line) => line.startsWith("POST"))).toEqual([
      `POST /deals/${ID}/move-stage/ {"stage_id":1}`,
    ]);
  });

  it("asks before its pills close the deal as won", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${RECORD}move-stage/`]: { body: fleet(WON) } });
    await user.click(screen.getByRole("button", { name: "Won: close this deal as won" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Move to Won?" });
    expect(
      within(dialog).getByText("“Fleet renewal” moves to Won and closes as won."),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Moved to Won"));
    expect(sent).toContain(`POST /deals/${ID}/move-stage/ {"stage_id":3}`);
  });

  it("asks why before its pills close the deal as lost", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${RECORD}lost/`]: { body: fleet({ status: "lost" }) } });
    await user.click(screen.getByRole("button", { name: "Lost: close this deal as lost" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark this deal lost?" });
    await user.click(within(dialog).getByRole("button", { name: "Price" }));
    await user.click(within(dialog).getByRole("button", { name: "Mark lost" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Deal marked lost"));
    expect(sent).toContain(`POST /deals/${ID}/lost/ {"lost_reason":"Price","stage_code":"lost"}`);
  });

  it("marks the deal won once confirmed", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${RECORD}won/`]: { body: fleet(WON) } });
    await user.click(screen.getByRole("button", { name: "Mark won" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Mark this deal won?" });
    expect(within(dialog).getByText("“Fleet renewal” closes as won at $1,200.")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Mark won" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Deal won 🎉"));
    expect(sent).toContain(`POST /deals/${ID}/won/ {}`);
  });

  it("marks the deal lost with the reason given", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`POST ${RECORD}lost/`]: { body: fleet({ status: "lost" }) } });
    await user.click(screen.getByRole("button", { name: "Mark lost" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark this deal lost?" });
    await user.click(within(dialog).getByRole("textbox", { name: "Reason" }));
    await user.paste("Went with a competitor");
    await user.click(within(dialog).getByRole("button", { name: "Mark lost" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Deal marked lost"));
    expect(sent).toContain(`POST /deals/${ID}/lost/ {"lost_reason":"Went with a competitor"}`);
  });

  it("reopens a closed deal in the stage it left, named in the question (deal-24)", async () => {
    const user = userEvent.setup({ delay: null });
    const closed = (from: string, at: string) => ({
      id: Number(from),
      timestamp: at,
      action: "update",
      actor_username: null,
      changes: { stage: [from, "3"] },
    });
    await showFleet(WON, {
      [`POST ${RECORD}move-stage/`]: { body: fleet() },
      // An older close from Lead, then the one that counts, from Proposal.
      [HISTORY]: {
        body: [closed("1", "2026-11-01T10:00:00Z"), closed("2", "2026-11-20T10:00:00Z")],
      },
    });
    await user.click(screen.getByRole("button", { name: "Reopen" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Reopen this deal?" });
    expect(
      within(dialog).getByText("The deal reopens in “Proposal” and its closed date is cleared."),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(sent).toContain(`POST /deals/${ID}/move-stage/ {"stage_id":2}`));
  });

  it("keeps Reopen off until the history names the stage the deal left (deal-24)", async () => {
    await showFleet(WON, { [HISTORY]: { pending: true } });
    expect(screen.getByRole("button", { name: "Reopen" }).hasAttribute("disabled")).toBe(true);
  });

  it("reopens a closed deal in its pipeline’s first open stage when its history names none", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet(WON, {
      [`POST ${RECORD}move-stage/`]: { body: fleet() },
      [HISTORY]: { body: [] },
    });
    expect(screen.getByText("Closed won")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Mark won" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reopen" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Reopen this deal?" });
    expect(
      within(dialog).getByText("The deal reopens in “Lead” and its closed date is cleared."),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Deal reopened"));
    expect(sent).toContain(`POST /deals/${ID}/move-stage/ {"stage_id":1}`);
  });

  it("deletes the deal once confirmed, then goes back to Deals", async () => {
    const user = userEvent.setup({ delay: null });
    await showFleet({}, { [`DELETE ${RECORD}`]: { status: 204 } });
    await user.click(screen.getByRole("button", { name: "Delete deal" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this deal?" });
    expect(
      within(dialog).getByText("“Fleet renewal” and its activity will be permanently removed."),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/deals"));
    expect(success).toHaveBeenCalledWith("Deal deleted");
  });

  describe("when the platform refuses", () => {
    it("keeps the edit open, saying why", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet(
        {},
        { [`PATCH ${RECORD}`]: { status: 400, body: { detail: "Enter a positive value." } } },
      );
      await user.click(screen.getByRole("button", { name: "$1,200" }));
      await user.clear(screen.getByLabelText("Value"));
      await user.paste("2500");
      await user.keyboard("{Enter}");
      await waitFor(() => expect(failure).toHaveBeenCalledWith("Enter a positive value."));
      expect((screen.getByLabelText("Value") as HTMLInputElement).value).toBe("2500");
    });

    it("says the deal couldn’t move", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet({}, { [`POST ${RECORD}move-stage/`]: { status: 500 } });
      await user.click(screen.getByRole("button", { name: "Lead 10%: move this deal here" }));
      await waitFor(() =>
        expect(failure).toHaveBeenCalledWith(
          "The platform couldn’t do that, so nothing changed. Try again.",
        ),
      );
      expect(success).not.toHaveBeenCalled();
    });

    it("keeps the reopen question open when the platform refuses it, saying why (FR-053)", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet(WON, {
        [`POST ${RECORD}move-stage/`]: { status: 400, body: { detail: "The stage is closed." } },
        [HISTORY]: { body: [] },
      });
      await user.click(screen.getByRole("button", { name: "Reopen" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Reopen this deal?" });
      await user.click(within(dialog).getByRole("button", { name: "Reopen" }));
      await waitFor(() => expect(failure).toHaveBeenCalledWith("The stage is closed."));
      expect(screen.getByRole("alertdialog", { name: "Reopen this deal?" })).toBeDefined();
      expect(success).not.toHaveBeenCalled();
    });

    it("keeps the won dialog open, saying why", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet({}, { [`POST ${RECORD}won/`]: { status: 502 } });
      await user.click(screen.getByRole("button", { name: "Mark won" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Mark this deal won?" });
      await user.click(within(dialog).getByRole("button", { name: "Mark won" }));
      await waitFor(() =>
        expect(failure).toHaveBeenCalledWith(
          "The platform couldn’t do that, so nothing changed. Try again.",
        ),
      );
      expect(screen.getByRole("alertdialog", { name: "Mark this deal won?" })).toBeDefined();
    });

    it("keeps the lost dialog open, saying why", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet(
        {},
        { [`POST ${RECORD}lost/`]: { status: 400, body: { detail: "The deal is closed." } } },
      );
      await user.click(screen.getByRole("button", { name: "Mark lost" }));
      const dialog = await screen.findByRole("dialog", { name: "Mark this deal lost?" });
      await user.click(within(dialog).getByRole("button", { name: "No budget" }));
      await user.click(within(dialog).getByRole("button", { name: "Mark lost" }));
      await waitFor(() => expect(failure).toHaveBeenCalledWith("The deal is closed."));
      expect(screen.getByRole("dialog", { name: "Mark this deal lost?" })).toBeDefined();
    });

    it("keeps the deal, saying the delete failed", async () => {
      const user = userEvent.setup({ delay: null });
      await showFleet({}, { [`DELETE ${RECORD}`]: { status: 500 } });
      await user.click(screen.getByRole("button", { name: "Delete deal" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Delete this deal?" });
      await user.click(within(dialog).getByRole("button", { name: "Delete" }));
      await waitFor(() =>
        expect(failure).toHaveBeenCalledWith(
          "The platform couldn’t do that, so nothing changed. Try again.",
        ),
      );
      expect(router.push).not.toHaveBeenCalled();
    });
  });
});

describe("DealDetailPage for a CRM Viewer (FR-004, mem-09)", () => {
  it("shows the stages and fields with the star, and nothing to close, move, edit or delete", async () => {
    renderWithProviders(page, {
      path: `/platform/acme/deals/${ID}`,
      params: { tenantKey: "acme", id: String(ID) },
      replies: { [`GET ${RECORD}`]: { body: fleet() }, ...AROUND },
      canWrite: () => false,
    });
    await screen.findByRole("button", { name: "Add to favorites" });
    for (const name of ["Mark won", "Mark lost", "Delete deal"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.queryByRole("button", { name: /move this deal here/ })).toBeNull();
    const stages = within(screen.getByRole("navigation", { name: /stage/i })).getAllByRole(
      "button",
    );
    expect(stages.every((s) => (s as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect((screen.getByRole("combobox", { name: "Pipeline" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
