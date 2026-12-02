import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { DealsMiniTable } from "@/components/crm/people/deals-mini-table";
import { crmApi } from "@/lib/crm/api";
import { formatDate } from "@/lib/crm/format";
import type { Deal } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../utils/render";

const T = "2026-11-02T10:00:00Z";
const deal = (id: number, title: string, over: Partial<Deal> = {}): Deal => ({
  id,
  platform: 1,
  title,
  lead_value: "21000.00",
  currency: "USD",
  status: "open",
  is_stale: false,
  expected_close_date: "2026-12-24",
  closed_at: null,
  person: "p-1",
  person_name: "Ada Lovelace",
  organization_name: null,
  pipeline: 1,
  stage: 12,
  tags: [],
  created_at: T,
  updated_at: T,
  ...over,
});
const ROWS = [
  deal(101, "Annual renewal"),
  deal(102, "Partner program", {
    status: "won",
    lead_value: "1250.50",
    stage: 99,
    expected_close_date: null,
  }),
];

const DEALS = `GET ${CRM}/deals/?person=p-1&page=1&page_size=50`;
const page = (
  results: Deal[],
  count = results.length,
  next: number | null = null,
  previous: number | null = null,
): Reply => ({ body: { count, next_page: next, previous_page: previous, results } });

const show = (
  deals: Reply,
  props: Parameters<typeof DealsMiniTable>[0] = { person: "p-1" },
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(<DealsMiniTable {...props} />, {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme", id: "p-1" },
    replies: { [DEALS]: deals, ...replies },
  });

const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

/** From here on every read hangs, as a reload still on its way. */
function stallReads() {
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
  onTestFinished(() => spy.mockRestore());
}

describe("DealsMiniTable", () => {
  it("shows the spinner in a frame of its own while the deals load", () => {
    const { container } = show({ pending: true });
    expect(screen.getByRole("status", { name: "Loading…" }).classList.contains("h-48")).toBe(true);
    expect(screen.queryByRole("table")).toBeNull();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("lists the deals with their status, value, stage and expected close", async () => {
    show(page(ROWS));
    expect(await screen.findByText("Annual renewal")).toBeDefined();
    expect(screen.getByText("2 deals")).toBeDefined();
    const [, renewal, partner] = screen.getAllByRole("row");
    // The platform names no stage on a deal row, and no capped pipeline list stands in (FR-043).
    expect(cells(renewal)).toEqual([
      "Annual renewal",
      "Open",
      "$21,000",
      "Stage #12",
      formatDate("2026-12-24"),
    ]);
    expect(cells(partner)).toEqual(["Partner program", "Won", "$1,250.50", "Stage #99", "—"]);
    expect(within(renewal).getByRole("link", { name: "Annual renewal" }).getAttribute("href")).toBe(
      "/platform/acme/deals/101",
    );
    // One page holds them all: no paging.
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });

  it("pages through every deal the platform holds, counted by the platform", async () => {
    const user = userEvent.setup();
    const last = deal(158, "Fleet expansion", { stage: 11 });
    show(page(ROWS, 51, 2), undefined, {
      [`GET ${CRM}/deals/?person=p-1&page=2&page_size=50`]: page([last], 51, null, 1),
    });
    expect(await screen.findByText("51 deals")).toBeDefined();
    expect(screen.getByText("1–50 of 51 deals")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Fleet expansion")).toBeDefined();
    expect(screen.queryByText("Annual renewal")).toBeNull();
    expect(screen.getByText("51–51 of 51 deals")).toBeDefined();
    expect(screen.getByText("Page 2 of 2")).toBeDefined();
  });

  it("opens a deal from its row, by click or Enter, and starts a new one for the person", async () => {
    const user = userEvent.setup();
    show(page(ROWS));
    const [, renewal, partner] = await screen.findAllByRole("row");
    await user.click(within(renewal).getByText("Stage #12"));
    expect(router.push).toHaveBeenLastCalledWith("/platform/acme/deals/101");
    fireEvent.keyDown(partner, { key: "Enter" });
    expect(router.push).toHaveBeenLastCalledWith("/platform/acme/deals/102");
    fireEvent.keyDown(partner, { key: "ArrowDown" });
    expect(router.push).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "New deal" }));
    expect(router.push).toHaveBeenLastCalledWith("/platform/acme/deals?new=1&person=p-1");
  });

  it("leaves a click on a deal's title to its link, without the row's push", async () => {
    const user = userEvent.setup();
    show(page(ROWS));
    const link = await screen.findByRole("link", { name: "Annual renewal" });
    // jsdom can't follow a link; a browser does.
    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("invites the first deal when there is none, in the caller's words", async () => {
    const user = userEvent.setup();
    show(page([]), { person: "p-1", emptyDescription: "Ada has no deals yet." });
    expect(await screen.findByText("No deals yet")).toBeDefined();
    expect(screen.getByText("Ada has no deals yet.")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "New deal" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals?new=1&person=p-1");
  });

  it("starts an organization's first deal for that organization", async () => {
    const user = userEvent.setup();
    renderWithProviders(<DealsMiniTable organization="o-1" />, {
      path: "/platform/acme/organizations/o-1",
      params: { tenantKey: "acme", id: "o-1" },
      replies: { [`GET ${CRM}/deals/?organization=o-1&page=1&page_size=50`]: page([]) },
    });
    expect(
      await screen.findByText("Open a deal to start tracking this relationship’s pipeline."),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "New deal" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals?new=1&organization=o-1");
  });

  it("says why the deals couldn't load, never that there are none", async () => {
    show({ status: 403 });
    expect(await screen.findByText("You don’t have permission to do that")).toBeDefined();
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(screen.queryByText("No deals yet")).toBeNull();
  });

  it("keeps the deals on screen, marked busy, while they reload", async () => {
    const { store } = show(page(ROWS));
    await screen.findByText("Annual renewal");
    const table = screen.getByRole("table").closest("[aria-busy]")!;
    expect(table.getAttribute("aria-busy")).toBe("false");
    stallReads();
    act(() => {
      store.dispatch(crmApi.util.invalidateTags([{ type: "Deal", id: "LIST" }]));
    });
    await vi.waitFor(() => expect(table.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByText("Annual renewal")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps the deals on screen when they fail to reload", async () => {
    const reply = page(ROWS);
    const { store } = show(reply);
    await screen.findByText("Annual renewal");
    Object.assign(reply, { status: 500, body: { detail: "Deals offline." } });
    act(() => {
      store.dispatch(crmApi.util.invalidateTags([{ type: "Deal", id: "LIST" }]));
    });
    await vi.waitFor(() =>
      expect(
        Object.values(store.getState().crmApi.queries).some((q) => q?.status === "rejected"),
      ).toBe(true),
    );
    expect(screen.getByText("Annual renewal")).toBeDefined();
    expect(screen.queryByText("Couldn’t load this")).toBeNull();
  });
});
