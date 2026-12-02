import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import DealsPage from "@/app/platform/[tenantKey]/deals/page";
import type { Deal, DealBoard, Pipeline, PipelineStage } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../utils/render";

// cmdk, under the record pickers, measures its list; jsdom can't.
Element.prototype.scrollIntoView = vi.fn<() => void>();

const AT = "2026-11-01T10:00:00Z";
const EMPTY = { count: 0, next_page: null, previous_page: null, results: [] };
const list = <T,>(results: T[], count = results.length, next: number | null = null): Reply => ({
  body: { count, next_page: next, previous_page: null, results },
});

const stage = (id: number, name: string, extra: Partial<PipelineStage> = {}): PipelineStage => ({
  id,
  pipeline: 1,
  code: name.toLowerCase(),
  name,
  probability: 10,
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
  stages: [stage(11, "Lead"), stage(12, "Won", { is_won: true, probability: 100 })],
  created_at: AT,
  updated_at: AT,
};
const RENEWALS: Pipeline = {
  ...SALES,
  id: 2,
  name: "Renewals",
  code: "renewals",
  is_default: false,
  stages: [stage(21, "Renew", { pipeline: 2 })],
};
const deal = (id: number, over: Partial<Deal> = {}): Deal => ({
  id,
  platform: 1,
  title: `Deal ${id}`,
  lead_value: "100.00",
  currency: "USD",
  status: "open",
  is_stale: false,
  closed_at: null,
  person: "p-1",
  person_name: "Grace Hopper",
  organization_name: null,
  pipeline: 1,
  stage: 11,
  source: 1,
  owner: 7,
  tags: [],
  created_at: AT,
  updated_at: AT,
  ...over,
});
/** The Lead column holds two deals but shows one: the board's newest per stage. */
const board = (pipeline: Pipeline, leadCount = 2): DealBoard => ({
  pipeline,
  limit: 100,
  stages: pipeline.stages.map((s, i) => ({
    stage: s,
    count: i === 0 ? leadCount : 0,
    total_value: "0.00",
    weighted_value: "0.00",
    has_more: i === 0 && leadCount > 1,
    deals: i === 0 && leadCount ? [deal(1, { pipeline: pipeline.id, stage: s.id })] : [],
  })),
});

/** The default pipeline asked for by itself, and whether there are any (FR-057). */
const DEFAULTS = `GET ${CRM}/pipelines/?is_default=true`;
const ANY = `GET ${CRM}/pipelines/?page_size=1`;
const LOOKUPS: Record<string, Reply> = {
  [DEFAULTS]: list([SALES]),
  [ANY]: list([SALES], 2),
  [`GET ${CRM}/pipelines/1/`]: { body: SALES },
  [`GET ${CRM}/pipelines/2/`]: { body: RENEWALS },
  [`GET ${CRM}/pipelines/`]: list([SALES, RENEWALS]),
  [`GET ${CRM}/views/?object_type=deals&page=1&page_size=20`]: { body: EMPTY },
  [`GET ${CRM}/overview/?`]: { body: { deals: { currency: "USD" } } },
};
const BOARD = (pipeline = 1) => `GET ${CRM}/deals/board/?pipeline=${pipeline}&limit=100`;
const TABLE = (query: string) => `GET ${CRM}/deals/?${query}`;
const PAGE_ONE = TABLE("pipeline=1&page=1&page_size=50");

/** The page on a platform of its own, answering its lookups and `replies`. */
const show = (replies: Record<string, Reply>, search = "") =>
  renderWithProviders(<DealsPage />, {
    path: "/platform/acme/deals",
    params: { tenantKey: "acme" },
    search,
    replies: { ...LOOKUPS, ...replies },
  });

const table = () => screen.findByRole("table");
const row = (title: string) =>
  within(screen.getByRole("link", { name: title }).closest("tr")!)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

beforeEach(() => {
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

// A closing dialog's animation frame can outlive the last cleanup; let it run before jsdom closes.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("DealsPage", () => {
  it("opens on the default pipeline's board and remembers the layout on the device", async () => {
    show({ [BOARD()]: { body: board(SALES) } });
    expect(await screen.findByRole("region", { name: "Lead stage" })).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Pipeline" }).textContent).toContain("Sales");
    expect(localStorage.getItem("crm.deals.view")).toBe("kanban");
  });

  it("lists a stage the board cut short, naming stages by the loaded pipeline and sources by id", async () => {
    const user = userEvent.setup();
    show({
      [BOARD()]: { body: board(SALES) },
      [TABLE("stage=11&pipeline=1&page=1&page_size=50")]: list([
        deal(1),
        deal(2, { stage: 99, source: null, owner: null }),
      ]),
    });
    await user.click(await screen.findByRole("button", { name: "1 more deal" }));
    await table();
    // The platform names no owner or source, nor a stage outside the loaded pipeline (FR-043).
    expect(row("Deal 1").slice(1, 2)).toEqual(["Lead"]);
    expect(row("Deal 1")).toEqual(expect.arrayContaining(["User #7", "Source #1"]));
    expect(row("Deal 2")).toEqual(expect.arrayContaining(["Stage #99", "Unassigned", "—"]));
    expect(localStorage.getItem("crm.deals.view")).toBe("table");
  });

  it("shows another pipeline's board when it is picked", async () => {
    const user = userEvent.setup();
    show({ [BOARD()]: { body: board(SALES) }, [BOARD(2)]: { body: board(RENEWALS) } });
    await screen.findByRole("region", { name: "Lead stage" });
    await user.click(screen.getByRole("combobox", { name: "Pipeline" }));
    await user.click(await screen.findByRole("option", { name: "Renewals" }));
    expect(await screen.findByRole("region", { name: "Renew stage" })).toBeDefined();
  });

  it("pages the table, the layout the device remembers", async () => {
    localStorage.setItem("crm.deals.view", "table");
    const user = userEvent.setup();
    show({
      [PAGE_ONE]: list([deal(1)], 51, 2),
      [TABLE("pipeline=1&page=2&page_size=50")]: list([deal(51)], 51),
    });
    expect(await screen.findByText("1–50 of 51 deals")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("link", { name: "Deal 51" })).toBeDefined();
  });

  it("searches the table, says when nothing matches and clears the search", async () => {
    localStorage.setItem("crm.deals.view", "table");
    const user = userEvent.setup();
    show({
      [PAGE_ONE]: list([deal(1)]),
      [TABLE("pipeline=1&search=zzz&page=1&page_size=50")]: list([]),
    });
    await screen.findByRole("link", { name: "Deal 1" });
    await user.type(
      screen.getByRole("textbox", { name: "Search deals by title and description" }),
      "zzz",
    );
    expect(await screen.findByText("No deals match these filters.")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(await screen.findByRole("link", { name: "Deal 1" })).toBeDefined();
  });

  it("says there is no pipeline yet", async () => {
    show({ [DEFAULTS]: { body: EMPTY }, [ANY]: { body: EMPTY } });
    expect(
      await screen.findByText("No pipeline yet. Pipelines are set up in Settings."),
    ).toBeDefined();
  });

  it("says the platform has no default pipeline, and picks none in its place (FR-057)", async () => {
    const user = userEvent.setup();
    show({ [DEFAULTS]: { body: EMPTY }, [BOARD(2)]: { body: board(RENEWALS) } });
    expect(await screen.findByText("This platform has no default pipeline")).toBeDefined();
    expect(
      screen.getByText("Pick a pipeline above, or make one the default in Settings."),
    ).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Pipeline" }).textContent).toBe("Select…");
    // Picking one shows its board.
    await user.click(screen.getByRole("combobox", { name: "Pipeline" }));
    await user.click(await screen.findByRole("option", { name: "Renewals" }));
    expect(await screen.findByRole("region", { name: "Renew stage" })).toBeDefined();
  });

  it("drops a stage filter for another pipeline, and never shows the last pipeline's deals while loading", async () => {
    const user = userEvent.setup();
    show({
      [BOARD()]: { body: board(SALES) },
      [TABLE("stage=11&pipeline=1&page=1&page_size=50")]: list([deal(1)]),
      [TABLE("pipeline=2&page=1&page_size=50")]: { pending: true },
    });
    await user.click(await screen.findByRole("button", { name: "1 more deal" }));
    await screen.findByRole("link", { name: "Deal 1" });
    expect(screen.getByRole("combobox", { name: "Stage" })).toBeDefined();
    await user.click(screen.getByRole("combobox", { name: "Pipeline" }));
    await user.click(await screen.findByRole("option", { name: "Renewals" }));
    // The stage chip went with the pipeline; Sales's deal never stands in for Renewals's.
    await vi.waitFor(() => expect(screen.queryByRole("combobox", { name: "Stage" })).toBeNull());
    expect(screen.queryByRole("link", { name: "Deal 1" })).toBeNull();
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
  });

  it("says why the deals couldn’t load", async () => {
    show({ [BOARD()]: { status: 500, body: { detail: "The board is down." } } });
    expect(await screen.findByText("The board is down.")).toBeDefined();
  });

  it("invites the first deal, opening New deal from there and from the header", async () => {
    const user = userEvent.setup();
    show({ [BOARD()]: { body: board(SALES, 0) } });
    expect(await screen.findByText("No deals yet")).toBeDefined();
    const [header, empty] = screen.getAllByRole("button", { name: "New deal" });
    await user.click(empty);
    expect(await screen.findByRole("dialog", { name: "New deal" })).toBeDefined();
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(header);
    expect(await screen.findByRole("dialog", { name: "New deal" })).toBeDefined();
  });

  it("opens New deal for the person and organization ?new=1 names, then drops them", async () => {
    // The community platform's sample answers every read: Ava Thompson of Alder Health.
    const ava = "5a3e0001-0000-4000-8000-000000000001";
    renderWithProviders(<DealsPage />, {
      path: "/platform/main/deals",
      params: { tenantKey: "main" },
      search: `new=1&person=${ava}`,
    });
    const dialog = await screen.findByRole("dialog", { name: "New deal" });
    expect(await within(dialog).findByRole("button", { name: "Ava Thompson" })).toBeDefined();
    expect(router.replace).toHaveBeenCalledWith("/platform/main/deals");
  });

  it("brings a saved view's layout, and keeps it back on All", async () => {
    localStorage.setItem("crm.deals.view", "table");
    const user = userEvent.setup();
    const closing = {
      id: 3,
      platform: 1,
      object_type: "deals",
      name: "Closing soon",
      type: "kanban",
      columns: [],
      filters: [],
      sorts: [],
      group_by: "stage",
      created_at: AT,
      updated_at: AT,
    };
    show({
      [PAGE_ONE]: list([deal(1)]),
      [`GET ${CRM}/views/?object_type=deals&page=1&page_size=20`]: list([closing]),
      [BOARD()]: { body: board(SALES) },
    });
    await screen.findByRole("link", { name: "Deal 1" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Closing soon" }));
    expect(await screen.findByRole("region", { name: "Lead stage" })).toBeDefined();
    await user.click(screen.getByRole("button", { name: /Closing soon/ }));
    await user.click(await screen.findByRole("menuitem", { name: "All" }));
    expect(await screen.findByRole("button", { name: "All" })).toBeDefined();
    expect(screen.getByRole("region", { name: "Lead stage" })).toBeDefined();
    expect(localStorage.getItem("crm.deals.view")).toBe("kanban");
  });
});
