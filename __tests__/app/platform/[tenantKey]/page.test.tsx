import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import HomePage from "@/app/platform/[tenantKey]/page";
import { sectionParams, type Section } from "@/lib/crm/activities";
import type { Activity, Deal, Overview, Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

// recharts sizes its charts through a ResizeObserver, which jsdom lacks: report a chart's box.
vi.stubGlobal(
  "ResizeObserver",
  class {
    constructor(private readonly report: (entries: object[]) => void) {}
    observe() {
      this.report([{ contentRect: { width: 640, height: 224 } }]);
    }
    unobserve() {}
    disconnect() {}
  },
);

const OVERVIEW = `GET ${CRM}/overview/?`;
const PEOPLE = `GET ${CRM}/persons/?active=true&ordering=-created_at&page_size=5`;
const DEALS = `GET ${CRM}/deals/?ordering=-created_at&page_size=5`;
const UP_NEXT = `GET ${CRM}/activities/?is_done=false&ordering=schedule_from&page_size=6`;

// Monday 2026-11-02 15:00 UTC: the day Home counts by, in the browser's zone.
const NOW = new Date("2026-11-02T15:00:00Z");
/** The Activities page's own section query, counted with one row (R6). */
const counted = (section: Section) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...sectionParams(section, {}, NOW), page_size: 1 }))
    if (value !== undefined) query.set(key, String(value));
  return `GET ${CRM}/activities/?${query}`;
};
const DUE = counted("today");
const LATE = counted("overdue");
const count = (n: number): Reply => ({
  body: { count: n, next_page: n > 1 ? 2 : null, previous_page: null, results: [] },
});

const T = "2026-11-02T10:00:00Z";
const page = (results: object[]): Reply => ({
  body: { count: results.length, next_page: null, previous_page: null, results },
});
const stage = (id: number, name: string, extra: object = {}) => ({
  stage: {
    id,
    pipeline: 1,
    code: name.toLowerCase(),
    name,
    created_at: T,
    updated_at: T,
    ...extra,
  },
  count: 2,
  total_value: "22200.00",
  weighted_value: "2220.00",
});

const overview = (deals: Partial<NonNullable<Overview["deals"]>> = {}): Overview => ({
  persons: { count: 24 },
  organizations: { count: 8 },
  deals: {
    pipeline: {
      id: 1,
      platform: 1,
      name: "Sales",
      code: "sales",
      stages: [],
      created_at: T,
      updated_at: T,
    },
    currency: "USD",
    open_count: 11,
    pipeline_value: "287700.00",
    weighted_value: "120000.00",
    won_this_month_count: 2,
    won_this_month_value: "48000.00",
    lost_this_month_count: 0,
    lost_this_month_value: "0.00",
    by_stage: [stage(11, "Lead"), stage(12, "Proposal"), stage(15, "Won", { is_won: true })],
    won_lost_by_month: [
      {
        month: "2026-11",
        won_count: 2,
        won_value: "48000.00",
        lost_count: 1,
        lost_value: "9500.00",
      },
    ],
    ...deals,
  },
  // The overview's UTC-day counts, which Home never shows (R6).
  activities: { open_count: 5, due_today: 9, overdue: 9 },
});

const ada: Person = {
  id: "p-1",
  platform: 1,
  name: "Ada Lovelace",
  job_title: "Analyst",
  platform_user: null,
  lifecycle_stage: "customer",
  active: true,
  tags: [],
  created_at: T,
  updated_at: T,
};
const renewal: Deal = {
  id: 101,
  platform: 1,
  title: "Annual renewal",
  lead_value: "21000.00",
  currency: "USD",
  status: "open",
  is_stale: false,
  closed_at: null,
  person: "p-1",
  person_name: "Ada Lovelace",
  organization_name: null,
  pipeline: 1,
  stage: 11,
  tags: [],
  created_at: T,
  updated_at: T,
};
const call: Activity = {
  id: 301,
  platform: 1,
  title: "Pricing call",
  type: "call",
  schedule_from: "2099-01-05T10:00:00Z",
  is_done: false,
  done_at: null,
  person: "p-1",
  owner: null,
  reminder_sent: false,
  created_at: T,
  updated_at: T,
};

/** Every read still on its way. */
const STALLED: Record<string, Reply> = {
  [OVERVIEW]: { pending: true },
  [PEOPLE]: { pending: true },
  [DEALS]: { pending: true },
  [UP_NEXT]: { pending: true },
  [DUE]: { pending: true },
  [LATE]: { pending: true },
};

/** Every read answered: the overview and the three lists. */
const LOADED: Record<string, Reply> = {
  [OVERVIEW]: { body: overview() },
  [PEOPLE]: page([ada]),
  [DEALS]: page([renewal]),
  [UP_NEXT]: page([call]),
  [DUE]: count(2),
  [LATE]: count(1),
};

const show = (replies: Record<string, Reply>) =>
  renderWithProviders(<HomePage />, {
    path: "/platform/acme",
    params: { tenantKey: "acme" },
    replies,
  });

/** A dashboard panel, by its title. */
const panel = (title: string) =>
  screen.getByRole("heading", { name: new RegExp(`^${title}`) }).closest("section")!;
const spinner = { name: "Loading…" };
/** A figure's value and hint, by its label. */
const figure = (label: string) => {
  const value = screen.getByText(label).closest("p")!.nextElementSibling!;
  return [value.textContent, value.nextElementSibling?.textContent];
};

/** From here on every read hangs, as a reload still on its way. */
function stallReads() {
  const answer = globalThis.fetch;
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, init) =>
      new Request(input, init).method === "GET" ? new Promise(() => {}) : answer(input, init),
    );
  onTestFinished(() => spy.mockRestore());
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_fullname: "Ann Lee" }),
  );
});
afterEach(() => {
  vi.useRealTimers();
});

describe("HomePage", () => {
  it("greets the user and offers the period and the three ways to start", () => {
    show(STALLED);
    expect(screen.getByRole("heading", { name: "Home" })).toBeDefined();
    expect(screen.getByText("Welcome back, Ann Lee")).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Period" }).textContent).toMatch(/^This month/);
    const link = (name: string) => screen.getByRole("button", { name }).getAttribute("href");
    expect(link("New person")).toBe("/platform/acme/people?new=1");
    expect(link("Log activity")).toBe("/platform/acme/activities?new=1");
    expect(link("New deal")).toBe("/platform/acme/deals?new=1");
  });

  it("shows each region's spinner in its own frame while its data loads", () => {
    const { container } = show(STALLED);
    expect(screen.getAllByRole("status", spinner)).toHaveLength(6);
    for (const title of [
      "Deals by stage",
      "Won vs lost",
      "Up next",
      "Recently added people",
      "Recent deals",
    ]) {
      expect(within(panel(title)).getByRole("status", spinner)).toBeDefined();
    }
    // The figures' frame stands where their grid will, outside any panel.
    const [figures] = screen.getAllByRole("status", spinner);
    expect(figures.closest("section")).toBeNull();
    expect(screen.queryByText("Open deals")).toBeNull();
    // The charts' frames keep the charts' height.
    expect(
      within(panel("Won vs lost")).getByRole("status", spinner).classList.contains("h-56"),
    ).toBe(true);
    expect(screen.getByText("Default pipeline")).toBeDefined();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("shows the figures and charts once the overview answers, while a slower list still loads", async () => {
    show({ ...STALLED, [OVERVIEW]: { body: overview() }, [DUE]: count(2), [LATE]: count(1) });
    expect(await screen.findByText("Open deals")).toBeDefined();
    expect(figure("Open deals")).toEqual(["11", "in every pipeline"]);
    expect(figure("Pipeline value")).toEqual(["$287.7K", "$287,700"]);
    expect(figure("Weighted")).toEqual(["$120K", "by stage probability"]);
    expect(figure("Won · This month")).toEqual(["2", "$48,000"]);
    expect(figure("People")).toEqual(["24", "contacts on record"]);
    expect(figure("Due today")).toEqual(["2", "1 overdue item"]);
    expect(screen.getByText("Sales")).toBeDefined();
    // The open stages, not the won one; the months' closed deals.
    expect(within(panel("Deals by stage")).getByText("Proposal")).toBeDefined();
    expect(within(panel("Deals by stage")).queryByText("Won")).toBeNull();
    expect(within(panel("Won vs lost")).getByText("Nov")).toBeDefined();
    expect(screen.getAllByRole("status", spinner)).toHaveLength(3);
    for (const title of ["Up next", "Recently added people", "Recent deals"]) {
      expect(within(panel(title)).getByRole("status", spinner)).toBeDefined();
    }
  });

  it("fills the lists, each row and panel linking where it leads", async () => {
    show(LOADED);
    expect(await screen.findByText("Pricing call")).toBeDefined();
    expect(screen.queryByRole("status", spinner)).toBeNull();
    const href = (scope: HTMLElement, name: string | RegExp) =>
      within(scope).getByRole("link", { name }).getAttribute("href");
    expect(href(panel("Recently added people"), /Ada Lovelace/)).toBe("/platform/acme/people/p-1");
    expect(href(panel("Recent deals"), /Annual renewal/)).toBe("/platform/acme/deals/101");
    expect(within(panel("Recent deals")).getByText("$21,000")).toBeDefined();
    expect(href(panel("Up next"), "View person")).toBe("/platform/acme/people/p-1");
    expect(href(panel("Deals by stage"), "Open board")).toBe("/platform/acme/deals");
    expect(href(panel("Up next"), "View all")).toBe("/platform/acme/activities?scope=everyone");
    expect(href(panel("Recently added people"), "View all")).toBe("/platform/acme/people");
    expect(href(panel("Recent deals"), "View all")).toBe("/platform/acme/deals");
  });

  it("says inside its own panel when a list is empty or failed to load", async () => {
    show({
      [OVERVIEW]: { body: overview({ pipeline: null, by_stage: [], won_lost_by_month: [] }) },
      [PEOPLE]: page([]),
      [DEALS]: { status: 500, body: { detail: "Deals are down." } },
      [UP_NEXT]: { status: 403 },
      [DUE]: { status: 403 },
      [LATE]: { status: 403 },
    });
    expect(await screen.findByText("No people yet.")).toBeDefined();
    // Activities this user may not list: Due today reads "—", and claims nothing about overdue.
    expect(figure("Due today")).toEqual(["—", undefined]);
    expect(within(panel("Recent deals")).getByText("Couldn’t load this")).toBeDefined();
    expect(within(panel("Recent deals")).getByText("Deals are down.")).toBeDefined();
    expect(
      within(panel("Up next")).getByText("You don’t have permission to do that"),
    ).toBeDefined();
    expect(screen.getByText("No default pipeline — set one in Settings.")).toBeDefined();
    expect(screen.getByText("No open deals in this pipeline yet.")).toBeDefined();
    expect(screen.getByText("Nothing closed in the last six months.")).toBeDefined();
  });

  it("says so when nothing is scheduled", async () => {
    show({ ...LOADED, [UP_NEXT]: page([]) });
    expect(await screen.findByText("Nothing scheduled. You are all caught up.")).toBeDefined();
  });

  it("shows why the dashboard couldn't load instead of any figure", async () => {
    localStorage.clear();
    show({ ...LOADED, [OVERVIEW]: { status: 500, body: { detail: "The CRM is down." } } });
    expect(await screen.findByText("The CRM is down.")).toBeDefined();
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("Welcome back")).toBeDefined();
    expect(screen.queryByText("Open deals")).toBeNull();
  });

  it("welcomes an empty platform with the first steps", async () => {
    show({
      ...LOADED,
      [OVERVIEW]: {
        body: {
          ...overview({ open_count: 0 }),
          persons: { count: 0 },
          organizations: { count: 0 },
        },
      },
    });
    expect(await screen.findByText("Your CRM is ready")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add a person" }).getAttribute("href")).toBe(
      "/platform/acme/people?new=1",
    );
    expect(screen.queryByText("Pipeline value")).toBeNull();
  });

  it("reloads the figures and charts in their frames for another period, keeping the lists", async () => {
    const user = userEvent.setup();
    show({ ...LOADED, [`GET ${CRM}/overview/?date_filter=7d`]: { pending: true } });
    await screen.findByText("Pricing call");
    await user.click(screen.getByRole("combobox", { name: "Period" }));
    await user.click(await screen.findByRole("option", { name: "Last 7 days" }));
    await waitFor(() => expect(screen.getAllByRole("status", spinner)).toHaveLength(3));
    expect(within(panel("Deals by stage")).getByRole("status", spinner)).toBeDefined();
    expect(within(panel("Won vs lost")).getByRole("status", spinner)).toBeDefined();
    expect(screen.queryByText("Open deals")).toBeNull();
    expect(screen.getByText("Pricing call")).toBeDefined();
    expect(screen.getByText("Ada Lovelace")).toBeDefined();
  });

  it("names the chosen period on its won figure", async () => {
    const user = userEvent.setup();
    show({
      ...LOADED,
      [`GET ${CRM}/overview/?date_filter=7d`]: {
        body: { ...overview(), period_deals_won: 4, period_deals_won_value: "64000.00" },
      },
      [`GET ${CRM}/overview/?date_filter=today`]: { body: overview() },
    });
    await screen.findByText("Won · This month");
    await user.click(screen.getByRole("combobox", { name: "Period" }));
    await user.click(await screen.findByRole("option", { name: "Last 7 days" }));
    await screen.findByText("Won · Last 7 days");
    expect(figure("Won · Last 7 days")).toEqual(["4", "$64,000"]);
    // An answer without the period's wins reads as a dash.
    await user.click(screen.getByRole("combobox", { name: "Period" }));
    await user.click(await screen.findByRole("option", { name: "Today" }));
    await screen.findByText("Won · Today");
    expect(figure("Won · Today")).toEqual(["—", "—"]);
  });

  it("keeps the figures and charts on screen, marked busy, while they reload", async () => {
    const user = userEvent.setup();
    show({ ...LOADED, [`POST ${CRM}/activities/301/done/`]: { body: { ...call, is_done: true } } });
    await screen.findByText("Pricing call");
    const figures = screen.getByText("Open deals").closest("[aria-busy]")!;
    const charts = panel("Deals by stage").closest("[aria-busy]")!;
    expect(figures.getAttribute("aria-busy")).toBe("false");
    expect(charts.getAttribute("aria-busy")).toBe("false");
    stallReads();
    // Ticking off the call changes the overview, which reloads.
    await user.click(screen.getByRole("button", { name: "Mark as done" }));
    await waitFor(() => expect(figures.getAttribute("aria-busy")).toBe("true"));
    expect(charts.getAttribute("aria-busy")).toBe("true");
    expect(figure("Open deals")).toEqual(["11", "in every pipeline"]);
    expect(within(panel("Deals by stage")).getByText("Proposal")).toBeDefined();
    expect(screen.queryByRole("status", spinner)).toBeNull();
  });
});
