import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DndContextProps, DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DealBoard } from "@/components/crm/deals/deal-board";
import type { Deal, DealBoard as Board, PipelineStage } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

// jsdom has no layout to drag across: the tests drag through the board's own handlers.
const rendered = vi.hoisted(() => vi.fn<(props: DndContextProps) => void>());
vi.mock("@dnd-kit/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@dnd-kit/core")>();
  const DndContext = (props: DndContextProps) => {
    rendered(props);
    return <actual.DndContext {...props} />;
  };
  return { ...actual, DndContext };
});
/** The drag handlers of the latest render. */
const dnd = () => rendered.mock.lastCall?.[0];

const at = "2026-01-05T12:00:00Z";
const stage = (
  id: number,
  name: string,
  probability: number,
  outcome?: "won" | "lost",
): PipelineStage => ({
  id,
  pipeline: 1,
  name,
  code: name.toLowerCase(),
  probability,
  sort_order: id,
  is_won: outcome === "won",
  is_lost: outcome === "lost",
  created_at: at,
  updated_at: at,
});
const LEAD = stage(11, "Lead", 10);
const PROPOSAL = stage(12, "Proposal", 50);
const WON = stage(13, "Won", 100, "won");
const LOST = stage(14, "Lost", 0, "lost");

const deal = (id: number, title: string, stageId: number, value: string, extra = {}): Deal => ({
  id,
  platform: 1,
  title,
  lead_value: value,
  currency: "USD",
  status: stageId === WON.id ? "won" : stageId === LOST.id ? "lost" : "open",
  is_stale: false,
  closed_at: null,
  person: `person-${id}`,
  person_name: `Person ${id}`,
  organization_name: null,
  pipeline: 1,
  stage: stageId,
  tags: [],
  created_at: at,
  updated_at: at,
  ...extra,
});
const ACME = deal(101, "Acme — Platform", LEAD.id, "48000.00", { organization_name: "Acme" });
const GLOBEX = deal(102, "Globex — Renewal", LEAD.id, "12000.00");
const INITECH = deal(103, "Initech — Pilot", WON.id, "27000.00");
const UMBRELLA = deal(104, "Umbrella — Audit", LOST.id, "9500.00");

/** The server's board for `deals`; Lead holds three more than it sends. */
function boardOf(deals: Deal[] = [ACME, GLOBEX, INITECH, UMBRELLA]): Board {
  const column = (s: PipelineStage, extra = {}) => {
    const rows = deals.filter((d) => d.stage === s.id);
    const total = rows.reduce((sum, d) => sum + Number(d.lead_value), 0);
    return {
      stage: s,
      count: rows.length,
      total_value: total.toFixed(2),
      weighted_value: "0.00",
      has_more: false,
      deals: rows,
      ...extra,
    };
  };
  return {
    pipeline: {
      id: 1,
      platform: 1,
      name: "Sales",
      code: "sales",
      is_default: true,
      rotten_days: 30,
      stages: [LEAD, PROPOSAL, WON, LOST],
      created_at: at,
      updated_at: at,
    },
    limit: 100,
    stages: [
      column(LEAD, { count: deals.filter((d) => d.stage === LEAD.id).length + 3, has_more: true }),
      column(PROPOSAL),
      column(WON),
      column(LOST),
    ],
  };
}

// Each write as the API received it; the render helper's stub answers it.
const sent: [string, unknown][] = [];
const answer = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const request = new Request(input, init);
  const body = await request.clone().text();
  if (request.method !== "GET") {
    sent.push([
      `${request.method} ${request.url.slice(CRM.length)}`,
      body ? JSON.parse(body) : undefined,
    ]);
  }
  return answer(request);
});

const failure = vi.spyOn(toast, "error");
const onShowStage = vi.fn<(stageId: number) => void>();

beforeEach(() => {
  sent.length = 0;
});

const MOVE = (id: number) => `POST ${CRM}/deals/${id}/move-stage/`;
const LOSE = (id: number) => `POST ${CRM}/deals/${id}/lost/`;

/** Home's overview, whose currency every column's total is in; none named here. */
const OVERVIEW = `GET ${CRM}/overview/?`;

const show = (
  props: { board?: Board; isLoading?: boolean } = { board: boardOf() },
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(<DealBoard {...props} onShowStage={onShowStage} />, {
    path: "/platform/acme/deals",
    params: { tenantKey: "acme" },
    replies: { [OVERVIEW]: { body: { deals: { currency: null } } }, ...replies },
  });

// `hidden`: a column under an open dialog is out of the accessibility tree, not off the board.
const column = (name: string) =>
  screen.getByRole("region", { name: `${name} stage`, hidden: true });
/** The titles of the cards a column shows. */
const cards = (name: string) =>
  within(column(name))
    .queryAllByText(/ — /)
    .map((title) => title.textContent);

async function moveFromMenu(user: ReturnType<typeof userEvent.setup>, title: string, to: string) {
  const card = screen.getByText(title).closest<HTMLElement>('[class*="group/card"]');
  await user.click(within(card!).getByRole("button", { name: "Move deal to another stage" }));
  await user.click(screen.getByRole("menuitem", { name: to }));
}

const dragging = (dealId?: number) => ({ data: { current: dealId ? { dealId } : undefined } });
const drop = (dealId: number | undefined, stageId?: number) =>
  act(() =>
    dnd()?.onDragEnd?.({
      active: dragging(dealId),
      over: stageId ? { data: { current: { stageId } } } : null,
    } as unknown as DragEndEvent),
  );

describe("DealBoard", () => {
  it("shows the spinner alone until the board arrives", () => {
    show({ isLoading: true });
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryAllByRole("region")).toEqual([]);
  });

  it("lays out a column per stage with its count, total and cards", async () => {
    const { container } = show();
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Lead stage",
      "Proposal stage",
      "Won stage",
      "Lost stage",
    ]);
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
    expect(container.querySelector("[aria-busy]")).toBeNull();
    const lead = within(column("Lead"));
    expect(lead.getByRole("heading", { name: "Lead" })).toBeDefined();
    expect(lead.getByText("10%")).toBeDefined();
    expect(lead.getByRole("button", { name: "What 10% means" })).toBeDefined();
    expect(lead.getByText("5")).toBeDefined();
    expect(lead.getByText("$60K")).toBeDefined();
    expect(cards("Lead")).toEqual(["Acme — Platform", "Globex — Renewal"]);
    expect(lead.getByText("Acme")).toBeDefined();
    expect(cards("Won")).toEqual(["Initech — Pilot"]);
    expect(within(column("Won")).getByText("$27K")).toBeDefined();
    expect(within(column("Lost")).getByText("$9.5K")).toBeDefined();
    // Won and Lost stages carry no win probability.
    expect(within(column("Won")).queryByText("100%")).toBeNull();
    await waitFor(() => expect(cards("Proposal")).toEqual([]));
  });

  it("invites a drop into an empty stage, its total in the default currency", () => {
    show();
    const proposal = within(column("Proposal"));
    expect(proposal.getByText("Drag a deal here to move it to Proposal")).toBeDefined();
    expect(proposal.getByText("$0")).toBeDefined();
  });

  it("totals every column in Home's currency, whatever its first card's (R8)", async () => {
    show(undefined, { [OVERVIEW]: { body: { deals: { currency: "EUR" } } } });
    expect(await within(column("Lead")).findByText("€60K")).toBeDefined();
    expect(within(column("Won")).getByText("€27K")).toBeDefined();
    expect(within(column("Proposal")).getByText("€0")).toBeDefined();
  });

  it("lists every deal of a stage the board cut short", async () => {
    const user = userEvent.setup();
    show();
    const more = within(column("Lead")).getByRole("button", { name: "3 more deals" });
    expect(more.getAttribute("title")).toBe("List every deal in Lead");
    expect(within(column("Proposal")).queryByRole("button", { name: /more deal/ })).toBeNull();
    await user.click(more);
    expect(onShowStage).toHaveBeenCalledWith(LEAD.id);
  });

  it.each([
    ["a pipeline without stages", { board: { ...boardOf(), stages: [] } }],
    ["no board and nothing loading", {}],
  ])("says the pipeline has no stages yet for %s", (_, props) => {
    show(props);
    // Not "an admin": CRM Managers set pipelines up too (FR-080).
    expect(
      screen.getByText("This pipeline has no stages yet. Stages are added in Settings."),
    ).toBeDefined();
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
  });

  it("keeps the board while it reloads, marked busy", () => {
    const { container } = show({ board: boardOf(), isLoading: true });
    expect(container.querySelector("[aria-busy]")?.contains(column("Lead"))).toBe(true);
    expect(container.querySelector("[aria-busy]")?.getAttribute("aria-busy")).toBe("true");
    expect(cards("Lead")).toEqual(["Acme — Platform", "Globex — Renewal"]);
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
  });

  it("moves a deal from its card's menu, at once", async () => {
    const user = userEvent.setup();
    show(undefined, { [MOVE(101)]: { body: { ...ACME, stage: PROPOSAL.id } } });
    const card = screen.getByText("Acme — Platform").closest<HTMLElement>('[class*="group/card"]');
    await user.click(within(card!).getByRole("button", { name: "Move deal to another stage" }));
    expect(screen.getByText("Move to…")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Proposal",
      "Won",
      "Lost",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Proposal" }));
    expect(cards("Proposal")).toEqual(["Acme — Platform"]);
    expect(cards("Lead")).toEqual(["Globex — Renewal"]);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent).toEqual([["POST /deals/101/move-stage/", { stage_id: PROPOSAL.id }]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(cards("Proposal")).toEqual(["Acme — Platform"]);
  });

  it.each([
    [{ detail: "This deal is locked." }, "This deal is locked."],
    [{}, "Could not move the deal"],
  ])("puts the deal back when the platform refuses the move (%j)", async (body, said) => {
    const user = userEvent.setup();
    show(undefined, { [MOVE(101)]: { status: 400, body } });
    await moveFromMenu(user, "Acme — Platform", "Proposal");
    await waitFor(() => expect(failure).toHaveBeenCalledWith(said));
    expect(cards("Lead")).toEqual(["Acme — Platform", "Globex — Renewal"]);
    expect(cards("Proposal")).toEqual([]);
  });

  it("asks why before a deal goes to a lost stage, and leaves it on Cancel", async () => {
    const user = userEvent.setup();
    show();
    await moveFromMenu(user, "Acme — Platform", "Lost");
    const dialog = screen.getByRole("dialog", { name: "Mark this deal lost?" });
    expect(cards("Lead")).toContain("Acme — Platform");
    expect(within(dialog).getByRole("button", { name: "Mark lost" }).hasAttribute("disabled")).toBe(
      true,
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cards("Lead")).toContain("Acme — Platform");
    expect(sent).toEqual([]);
  });

  it("closes a deal as lost with the reason given", async () => {
    const user = userEvent.setup();
    show(undefined, { [LOSE(101)]: { body: { ...ACME, stage: LOST.id, status: "lost" } } });
    await moveFromMenu(user, "Acme — Platform", "Lost");
    const dialog = screen.getByRole("dialog", { name: "Mark this deal lost?" });
    await user.click(within(dialog).getByRole("button", { name: "Price" }));
    await user.click(within(dialog).getByRole("button", { name: "Mark lost" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([["POST /deals/101/lost/", { lost_reason: "Price", stage_code: "lost" }]]);
    expect(cards("Lost")).toEqual(["Acme — Platform", "Umbrella — Audit"]);
  });

  it("keeps the lost dialog open, the deal back in place, when the platform refuses", async () => {
    const user = userEvent.setup();
    show(undefined, { [LOSE(101)]: { status: 400, body: { detail: "A reason is required." } } });
    await moveFromMenu(user, "Acme — Platform", "Lost");
    await user.type(screen.getByRole("textbox", { name: "Reason" }), "Went quiet");
    await user.click(screen.getByRole("button", { name: "Mark lost" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith("A reason is required."));
    expect(screen.getByRole("dialog", { name: "Mark this deal lost?" })).toBeDefined();
    expect(cards("Lead")).toContain("Acme — Platform");
    expect(cards("Lost")).toEqual(["Umbrella — Audit"]);
  });

  it("asks to confirm a move to a won stage", async () => {
    const user = userEvent.setup();
    show(undefined, { [MOVE(101)]: { body: { ...ACME, stage: WON.id, status: "won" } } });
    await moveFromMenu(user, "Acme — Platform", "Won");
    const confirm = screen.getByRole("alertdialog", { name: "Move to Won?" });
    expect(
      within(confirm).getByText("“Acme — Platform” moves to Won and closes as won."),
    ).toBeDefined();
    expect(cards("Lead")).toContain("Acme — Platform");
    await user.click(within(confirm).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sent).toEqual([["POST /deals/101/move-stage/", { stage_id: WON.id }]]);
    expect(cards("Won")).toEqual(["Acme — Platform", "Initech — Pilot"]);
  });

  it("leaves the deal where it was when the win is cancelled", async () => {
    const user = userEvent.setup();
    show();
    await moveFromMenu(user, "Acme — Platform", "Won");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(cards("Lead")).toContain("Acme — Platform");
    expect(sent).toEqual([]);
  });

  it("keeps the confirmation open when the platform refuses the win", async () => {
    const user = userEvent.setup();
    show(undefined, { [MOVE(101)]: { status: 403, body: { detail: "Not your deal." } } });
    await moveFromMenu(user, "Acme — Platform", "Won");
    await user.click(screen.getByRole("button", { name: "Move" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(screen.getByRole("alertdialog", { name: "Move to Won?" })).toBeDefined();
    expect(cards("Won")).toEqual(["Initech — Pilot"]);
  });

  it("asks to confirm reopening a closed deal", async () => {
    const user = userEvent.setup();
    show(undefined, { [MOVE(103)]: { body: { ...INITECH, stage: LEAD.id, status: "open" } } });
    await moveFromMenu(user, "Initech — Pilot", "Lead");
    const confirm = screen.getByRole("alertdialog", { name: "Reopen this deal?" });
    expect(
      within(confirm).getByText("The deal reopens in “Lead” and its closed date is cleared."),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sent).toEqual([["POST /deals/103/move-stage/", { stage_id: LEAD.id }]]);
    expect(cards("Lead")).toEqual(["Acme — Platform", "Globex — Renewal", "Initech — Pilot"]);
  });

  it("moves a deal dropped on another stage", async () => {
    show(undefined, { [MOVE(102)]: { body: { ...GLOBEX, stage: PROPOSAL.id } } });
    act(() => dnd()?.onDragStart?.({ active: dragging(102) } as unknown as DragStartEvent));
    await drop(102, PROPOSAL.id);
    expect(cards("Proposal")).toEqual(["Globex — Renewal"]);
    await waitFor(() =>
      expect(sent).toEqual([["POST /deals/102/move-stage/", { stage_id: PROPOSAL.id }]]),
    );
  });

  it("asks why before a dropped deal goes to a lost stage", async () => {
    show();
    await drop(101, LOST.id);
    expect(screen.getByRole("dialog", { name: "Mark this deal lost?" })).toBeDefined();
    expect(cards("Lead")).toContain("Acme — Platform");
    expect(sent).toEqual([]);
  });

  it("leaves everything in place for a drop nowhere, in place, or of nothing it knows", async () => {
    show();
    act(() => dnd()?.onDragStart?.({ active: dragging() } as unknown as DragStartEvent));
    act(() => dnd()?.onDragStart?.({ active: dragging(101) } as unknown as DragStartEvent));
    act(() => dnd()?.onDragCancel?.({} as never));
    await drop(101);
    await drop(101, LEAD.id);
    await drop(101, 99);
    await drop(999, PROPOSAL.id);
    await drop(undefined, PROPOSAL.id);
    expect(cards("Lead")).toEqual(["Acme — Platform", "Globex — Renewal"]);
    expect(cards("Proposal")).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(sent).toEqual([]);
  });

  it("follows the board again once it agrees with a move", async () => {
    const user = userEvent.setup();
    const { rerender } = show(undefined, {
      [MOVE(101)]: { body: { ...ACME, stage: PROPOSAL.id } },
      [MOVE(102)]: { body: { ...GLOBEX, stage: PROPOSAL.id } },
    });
    const again = (deals: Deal[]) =>
      rerender(<DealBoard board={boardOf(deals)} onShowStage={onShowStage} />);
    await moveFromMenu(user, "Acme — Platform", "Proposal");
    await moveFromMenu(user, "Globex — Renewal", "Proposal");
    await waitFor(() => expect(sent).toHaveLength(2));
    // The refetch moved one deal so far: the other keeps its move.
    again([{ ...ACME, stage: PROPOSAL.id }, GLOBEX, INITECH, UMBRELLA]);
    expect(cards("Proposal")).toEqual(["Globex — Renewal", "Acme — Platform"]);
    // A board that still disagrees keeps it too.
    again([{ ...ACME, stage: PROPOSAL.id }, { ...GLOBEX }, INITECH, UMBRELLA]);
    expect(cards("Proposal")).toEqual(["Globex — Renewal", "Acme — Platform"]);
    // Gone from the board, or back in Lead, the deal shows where the board puts it.
    again([{ ...ACME, stage: PROPOSAL.id }, INITECH, UMBRELLA]);
    again([{ ...ACME, stage: PROPOSAL.id }, GLOBEX, INITECH, UMBRELLA]);
    expect(cards("Lead")).toEqual(["Globex — Renewal"]);
  });
});
