import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DndContextProps, DragEndEvent } from "@dnd-kit/core";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PipelinesTab } from "@/components/crm/settings/pipelines-tab";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

// jsdom has no layout to drag across: the tests drop through the stage list's own handler.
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
  pipeline: number,
  name: string,
  sort_order: number,
  probability?: number,
  outcome?: "won" | "lost",
) => ({
  id,
  pipeline,
  name,
  code: name.toLowerCase(),
  probability,
  sort_order,
  is_won: outcome === "won",
  is_lost: outcome === "lost",
  created_at: at,
  updated_at: at,
});
const page = (...results: object[]) => ({
  count: results.length,
  next_page: null,
  previous_page: null,
  results,
});
// Out of order, as the API may send them: the tab sorts by `sort_order`.
const SALES_STAGES = [
  stage(13, 1, "Won", 3, 100, "won"),
  stage(11, 1, "Lead", 1, 10),
  stage(14, 1, "Lost", 4, 0, "lost"),
  stage(12, 1, "Proposal", 2, 50),
];
const RENEWAL_STAGES = [stage(21, 2, "Discovery", 1), stage(22, 2, "Signed", 2, 90)];
const pipeline = (id: number, name: string, stages: object[], extra: object) => ({
  id,
  platform: 1,
  name,
  code: name.toLowerCase(),
  stages,
  created_at: at,
  updated_at: at,
  ...extra,
});
const SALES = pipeline(1, "Sales", SALES_STAGES, { is_default: true, rotten_days: 30 });
const RENEWALS = pipeline(2, "Renewals", RENEWAL_STAGES, { is_default: false });

const LIST = `GET ${CRM}/pipelines/?page=1&page_size=50`;
/** The default, asked for by itself: it may sit on another page of the list. */
const DEFAULT = `GET ${CRM}/pipelines/?is_default=true`;
const STAGES = (id: number) => `GET ${CRM}/pipelines/${id}/stages/?page_size=100`;
/** A stage's deal count, read before its outcome changes: `count` deals in it. */
const holding = (id: number, count = 0): Record<string, Reply> => ({
  [`GET ${CRM}/deals/?stage=${id}&page_size=1`]: {
    body: { count, next_page: null, previous_page: null, results: [] },
  },
});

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

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

beforeEach(() => {
  sent.length = 0;
});

/** The tab on a real platform: Sales (the default) and Renewals, with their stages. */
const show = (replies: Record<string, Reply> = {}) =>
  renderWithProviders(<PipelinesTab />, {
    path: "/platform/acme/settings",
    params: { tenantKey: "acme" },
    search: "tab=pipelines",
    replies: {
      [LIST]: { body: page(SALES, RENEWALS) },
      [DEFAULT]: { body: page(SALES) },
      [STAGES(1)]: { body: page(...SALES_STAGES) },
      [STAGES(2)]: { body: page(...RENEWAL_STAGES) },
      ...replies,
    },
  });

/** The stages as listed, by their drag handles. */
const stageNames = () =>
  screen
    .getAllByRole("button", { name: /^Reorder / })
    .map((b) => b.getAttribute("aria-label")?.replace("Reorder ", ""));

const listed = (name: string) =>
  within(screen.getByRole("complementary")).getByRole("button", { name: new RegExp(`^${name}`) });

async function openRenewals(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("button", { name: "Lead" });
  await user.click(listed("Renewals"));
  await screen.findByRole("button", { name: "Discovery" });
}

const drop = (active: number, over: number | null) =>
  act(async () =>
    dnd()?.onDragEnd?.({
      active: { id: active },
      over: over === null ? null : { id: over },
    } as unknown as DragEndEvent),
  );

describe("PipelinesTab", () => {
  it("shows the spinner alone until the pipelines arrive", () => {
    show({ [LIST]: { pending: true } });
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "New pipeline" })).toBeNull();
  });

  it("opens on the default pipeline, its stages in their order", async () => {
    const { container } = show();
    await screen.findByRole("button", { name: "Lead" });
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
    expect(container.querySelector("[aria-busy]")).toBeNull();
    expect(listed("Sales").textContent).toBe("SalesDefaultsales·4 stages");
    expect(listed("Sales").getAttribute("aria-current")).toBe("true");
    expect(listed("Renewals").textContent).toBe("Renewalsrenewals·2 stages");
    expect(listed("Renewals").getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Sales" })).toBeDefined();
    expect(screen.getByText("Default pipeline")).toBeDefined();
    expect(screen.getByRole("button", { name: "30" })).toBeDefined();
    // The default stays: another must take its place first.
    expect(screen.queryByRole("button", { name: "Make default" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(stageNames()).toEqual(["Lead", "Proposal", "Won", "Lost"]);
    expect(
      screen
        .getAllByRole("combobox")
        .map((c) => [
          c.getAttribute("aria-label"),
          c.querySelector('[data-slot="select-value"]')?.textContent,
        ]),
    ).toEqual([
      ["Outcome of Lead", "In flight"],
      ["Outcome of Proposal", "In flight"],
      ["Outcome of Won", "Won"],
      ["Outcome of Lost", "Lost"],
    ]);
    for (const p of ["10", "50", "100", "0"]) {
      expect(screen.getByRole("button", { name: p })).toBeDefined();
    }
  });

  it("shows the community platform's sample pipeline", async () => {
    renderWithProviders(<PipelinesTab />, {
      path: "/platform/main/settings",
      params: { tenantKey: "main" },
    });
    await screen.findByRole("button", { name: "Lead" });
    expect(listed("Sales").textContent).toBe("SalesDefaultsales·6 stages");
    expect(stageNames()).toEqual(["Lead", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  });

  it("opens another pipeline when it is picked", async () => {
    const user = userEvent.setup();
    show();
    await openRenewals(user);
    expect(listed("Renewals").getAttribute("aria-current")).toBe("true");
    expect(listed("Sales").getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Renewals" })).toBeDefined();
    expect(screen.queryByText("Default pipeline")).toBeNull();
    expect(screen.getByRole("button", { name: "Make default" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDefined();
    expect(stageNames()).toEqual(["Discovery", "Signed"]);
    // No probability is 0 %; no threshold is the 30-day default.
    expect(screen.getByRole("button", { name: "0" })).toBeDefined();
    expect(screen.getByRole("button", { name: "30" })).toBeDefined();
  });

  it("says why the pipelines didn't load, never that there are none", async () => {
    show({ [LIST]: { status: 500, body: { detail: "The CRM is down for maintenance." } } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
    expect(screen.queryByText("No pipelines yet")).toBeNull();
  });

  it("offers to create the first pipeline, as the default", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page() },
      [DEFAULT]: { body: page() },
      [`POST ${CRM}/pipelines/`]: {
        status: 201,
        body: pipeline(3, "New Business", [], { is_default: true }),
      },
    });
    expect(await screen.findByText("No pipelines yet")).toBeDefined();
    expect(
      screen.getByText(
        "A pipeline is the set of stages a deal moves through. Most platforms start with one.",
      ),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "New pipeline" }));
    const dialog = screen.getByRole("dialog", { name: "New pipeline" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "New Business");
    expect((within(dialog).getByRole("textbox", { name: "Code" }) as HTMLInputElement).value).toBe(
      "new-business",
    );
    const days = within(dialog).getByRole("spinbutton", { name: "Rotten after (days)" });
    expect((days as HTMLInputElement).value).toBe("30");
    await user.clear(days);
    await user.type(days, "14");
    await user.click(within(dialog).getByRole("switch", { name: "Make it the default pipeline" }));
    await user.click(within(dialog).getByRole("button", { name: "Create pipeline" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      [
        "POST /pipelines/",
        { name: "New Business", code: "new-business", rotten_days: 14, is_default: true },
      ],
    ]);
    expect(success).toHaveBeenCalledWith("Pipeline “New Business” created");
  });

  it("creates a pipeline beside the default, then hands it the default", async () => {
    const user = userEvent.setup();
    show({
      [`POST ${CRM}/pipelines/`]: { status: 201, body: pipeline(3, "Partners", [], {}) },
      [`PATCH ${CRM}/pipelines/1/`]: { body: SALES },
      [`PATCH ${CRM}/pipelines/3/`]: { body: pipeline(3, "Partners", [], {}) },
    });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "New pipeline" }));
    const dialog = screen.getByRole("dialog", { name: "New pipeline" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Partners");
    // An empty threshold keeps the 30-day default.
    await user.clear(within(dialog).getByRole("spinbutton", { name: "Rotten after (days)" }));
    await user.click(within(dialog).getByRole("switch", { name: "Make it the default pipeline" }));
    await user.click(within(dialog).getByRole("button", { name: "Create pipeline" }));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent).toEqual([
      [
        "POST /pipelines/",
        { name: "Partners", code: "partners", rotten_days: 30, is_default: false },
      ],
      ["PATCH /pipelines/1/", { is_default: false }],
      ["PATCH /pipelines/3/", { is_default: true }],
    ]);
    expect(success).toHaveBeenCalledWith("Pipeline “Partners” created");
    expect(failure).not.toHaveBeenCalled();
  });

  it("puts the default back when the new pipeline can't take it", async () => {
    const user = userEvent.setup();
    show({
      [`POST ${CRM}/pipelines/`]: { status: 201, body: pipeline(3, "Partners", [], {}) },
      [`PATCH ${CRM}/pipelines/1/`]: { body: SALES },
      [`PATCH ${CRM}/pipelines/3/`]: { status: 400, body: { detail: "Try again later." } },
    });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "New pipeline" }));
    const dialog = screen.getByRole("dialog", { name: "New pipeline" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Partners");
    const days = within(dialog).getByRole("spinbutton", { name: "Rotten after (days)" });
    await user.clear(days);
    await user.type(days, "-5");
    // A negative is refused in place, not clamped (set-11).
    expect(within(dialog).getByText("Enter a whole number of days; 0 means never.")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Create pipeline" }));
    expect(sent).toEqual([]);
    await user.clear(days);
    await user.type(days, "0");
    await user.click(within(dialog).getByRole("switch", { name: "Make it the default pipeline" }));
    await user.click(within(dialog).getByRole("button", { name: "Create pipeline" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Try again later."));
    expect(sent).toEqual([
      [
        "POST /pipelines/",
        { name: "Partners", code: "partners", rotten_days: 0, is_default: false },
      ],
      ["PATCH /pipelines/1/", { is_default: false }],
      ["PATCH /pipelines/3/", { is_default: true }],
      ["PATCH /pipelines/1/", { is_default: true }],
    ]);
  });

  it("keeps the new-pipeline form open when the platform refuses it", async () => {
    const user = userEvent.setup();
    show({
      [`POST ${CRM}/pipelines/`]: {
        status: 400,
        body: { detail: "A pipeline with this code already exists." },
      },
    });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "New pipeline" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Sales");
    await user.click(screen.getByRole("button", { name: "Create pipeline" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("A pipeline with this code already exists."),
    );
    expect(screen.getByRole("dialog", { name: "New pipeline" })).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });

  it("asks for a name and a code before creating, and keeps a typed code", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "New pipeline" }));
    const dialog = screen.getByRole("dialog", { name: "New pipeline" });
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    const code = within(dialog).getByRole("textbox", { name: "Code" });
    await user.click(within(dialog).getByRole("button", { name: "Create pipeline" }));
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(code.getAttribute("aria-invalid")).toBe("true");
    // Said in words, not only outlined in red (FR-083).
    expect(within(dialog).getByText("Enter a name.")).toBeDefined();
    expect(within(dialog).getByText("Enter a code.")).toBeDefined();
    // A typed code keeps its dashes and underscores, as typed (set-13).
    await user.type(code, "Key-Accounts_EU!-");
    await user.type(name, "Enterprise");
    expect((code as HTMLInputElement).value).toBe("key-accounts_eu-");
    expect((code as HTMLInputElement).maxLength).toBe(50);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([]);
  });

  it("renames the pipeline in place, trimmed", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/`]: { body: SALES } });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "Sales" }));
    const input = screen.getByRole("textbox", { name: "Pipeline name" });
    await user.clear(input);
    await user.type(input, " Enterprise sales {Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(sent).toEqual([["PATCH /pipelines/1/", { name: "Enterprise sales" }]]);
  });

  it("keeps a refused pipeline name open for another try, saying why", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/`]: { status: 403, body: {} } });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "Sales" }));
    await user.type(screen.getByRole("textbox", { name: "Pipeline name" }), " EU{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect((screen.getByRole("textbox", { name: "Pipeline name" }) as HTMLInputElement).value).toBe(
      "Sales EU",
    );
  });

  it("sets the rotten threshold in whole days, refusing anything else in place (set-11)", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/`]: { body: SALES } });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "30" }));
    const days = screen.getByRole("spinbutton", { name: "Rotten after" });
    // A fraction, a negative and a blank are each refused where they were typed, nothing sent.
    for (const typed of ["12.6", "-3", ""]) {
      await user.clear(days);
      if (typed) await user.type(days, typed);
      await user.keyboard("{Enter}");
      expect(screen.getByText("Enter a whole number of days; 0 means never.")).toBeDefined();
      expect(days.getAttribute("aria-invalid")).toBe("true");
    }
    expect(sent).toEqual([]);
    await user.clear(days);
    await user.type(days, "0{Enter}");
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
    expect(sent).toEqual([["PATCH /pipelines/1/", { rotten_days: 0 }]]);
  });

  it("makes another pipeline the default in place of the current one", async () => {
    const user = userEvent.setup();
    show({
      [`PATCH ${CRM}/pipelines/1/`]: { body: SALES },
      [`PATCH ${CRM}/pipelines/2/`]: { body: RENEWALS },
    });
    await openRenewals(user);
    await user.click(screen.getByRole("button", { name: "Make default" }));
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith("“Renewals” is now the default pipeline"),
    );
    expect(sent).toEqual([
      ["PATCH /pipelines/1/", { is_default: false }],
      ["PATCH /pipelines/2/", { is_default: true }],
    ]);
  });

  it("makes a pipeline the default when there is none", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page({ ...SALES, is_default: false }, RENEWALS) },
      [DEFAULT]: { body: page() },
      [`PATCH ${CRM}/pipelines/1/`]: { body: SALES },
    });
    await screen.findByRole("button", { name: "Lead" });
    expect(listed("Sales").getAttribute("aria-current")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Make default" }));
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith("“Sales” is now the default pipeline"),
    );
    expect(sent).toEqual([["PATCH /pipelines/1/", { is_default: true }]]);
  });

  it("puts the default back when the platform refuses the swap", async () => {
    const user = userEvent.setup();
    show({
      [`PATCH ${CRM}/pipelines/1/`]: { body: SALES },
      [`PATCH ${CRM}/pipelines/2/`]: { status: 403, body: {} },
    });
    await openRenewals(user);
    const make = screen.getByRole("button", { name: "Make default" });
    await user.click(make);
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(sent).toEqual([
      ["PATCH /pipelines/1/", { is_default: false }],
      ["PATCH /pipelines/2/", { is_default: true }],
      ["PATCH /pipelines/1/", { is_default: true }],
    ]);
    expect(success).not.toHaveBeenCalled();
    await waitFor(() => expect(make.hasAttribute("disabled")).toBe(false));
  });

  it("deletes a pipeline once confirmed, back on the default", async () => {
    const user = userEvent.setup();
    show({ [`DELETE ${CRM}/pipelines/2/`]: { status: 204 } });
    await openRenewals(user);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete “Renewals”?" });
    expect(
      within(confirm).getByText(
        "Every stage of this pipeline goes with it. Deals that still sit in this pipeline must be moved first.",
      ),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Delete pipeline" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sent).toEqual([["DELETE /pipelines/2/", undefined]]);
    expect(success).toHaveBeenCalledWith("Pipeline deleted");
    expect(listed("Sales").getAttribute("aria-current")).toBe("true");
  });

  it.each([
    [409, {}, "Deals still reference this pipeline — move them to another pipeline first."],
    [
      500,
      { detail: "Try again later." },
      "The platform couldn’t do that, so nothing changed. Try again.",
    ],
  ])("keeps the delete open when the platform answers %i", async (status, body, said) => {
    const user = userEvent.setup();
    show({ [`DELETE ${CRM}/pipelines/2/`]: { status, body } });
    await openRenewals(user);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete pipeline" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith(said));
    expect(screen.getByRole("alertdialog", { name: "Delete “Renewals”?" })).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });
});

describe("PipelinesTab's stages", () => {
  it("shows the spinner in the stages card alone while they load", async () => {
    show({ [STAGES(1)]: { pending: true } });
    const card = (await screen.findByRole("heading", { name: "Stages" })).closest(".rounded-xl");
    expect(within(card as HTMLElement).getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Sales" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Add stage" })).toBeDefined();
    expect(screen.queryAllByRole("button", { name: /^Reorder / })).toEqual([]);
  });

  it("says why the stages didn't load", async () => {
    show({ [STAGES(1)]: { status: 500, body: { detail: "Stages are unavailable." } } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("Stages are unavailable.")).toBeDefined();
  });

  it("says a pipeline has no stages yet, and adds the first at the start", async () => {
    const user = userEvent.setup();
    show({
      [STAGES(1)]: { body: page() },
      [`POST ${CRM}/pipelines/1/stages/`]: { status: 201, body: stage(15, 1, "Lead", 0) },
    });
    expect(
      await screen.findByText("No stages yet. Add the first one — deals need somewhere to sit."),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Add stage" }));
    const dialog = screen.getByRole("dialog", { name: "Add stage" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Lead");
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      [
        "POST /pipelines/1/stages/",
        {
          name: "Lead",
          code: "lead",
          probability: 50,
          sort_order: 0,
          is_won: false,
          is_lost: false,
        },
      ],
    ]);
  });

  it("keeps the pipelines and the stages while they reload after a change, marked busy", async () => {
    const user = userEvent.setup();
    const list: Reply = { body: page(SALES, RENEWALS) };
    const stages: Reply = { body: page(...SALES_STAGES) };
    const { container } = show({
      [LIST]: list,
      [STAGES(1)]: stages,
      [`PATCH ${CRM}/pipelines/1/stages/11/`]: { body: SALES_STAGES[1] },
    });
    await screen.findByRole("button", { name: "Lead" });
    const card = screen.getByRole("heading", { name: "Stages" });
    expect(card.closest("[aria-busy]")).toBeNull();
    list.pending = true;
    stages.pending = true;
    await user.click(screen.getByRole("button", { name: "Lead" }));
    await user.type(screen.getByRole("textbox", { name: "Stage name" }), "s{Enter}");
    await waitFor(() =>
      expect(card.closest("[aria-busy]")?.getAttribute("aria-busy")).toBe("true"),
    );
    expect(container.firstElementChild?.getAttribute("aria-busy")).toBe("true");
    expect(stageNames()).toEqual(["Lead", "Proposal", "Won", "Lost"]);
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
  });

  it("renames a stage in place, trimmed", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/stages/11/`]: { body: SALES_STAGES[1] } });
    await user.click(await screen.findByRole("button", { name: "Lead" }));
    const input = screen.getByRole("textbox", { name: "Stage name" });
    await user.clear(input);
    await user.type(input, " Prospect {Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(sent).toEqual([["PATCH /pipelines/1/stages/11/", { name: "Prospect" }]]);
  });

  it("keeps a refused stage name open for another try, saying why", async () => {
    const user = userEvent.setup();
    show({
      [`PATCH ${CRM}/pipelines/1/stages/11/`]: {
        status: 400,
        body: { detail: "A stage with this name already exists." },
      },
    });
    await user.click(await screen.findByRole("button", { name: "Lead" }));
    await user.type(screen.getByRole("textbox", { name: "Stage name" }), "s{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("A stage with this name already exists."),
    );
    expect((screen.getByRole("textbox", { name: "Stage name" }) as HTMLInputElement).value).toBe(
      "Leads",
    );
  });

  it("refuses a stage probability outside 0–100 in place (set-11)", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/stages/11/`]: { body: SALES_STAGES[1] } });
    await user.click(await screen.findByRole("button", { name: "10" }));
    const chance = screen.getByRole("spinbutton", { name: "Probability of Lead" });
    for (const typed of ["150", "-7", "33.5"]) {
      await user.clear(chance);
      await user.type(chance, `${typed}{Enter}`);
      expect(screen.getByText("Enter a whole number from 0 to 100.")).toBeDefined();
      expect(chance.getAttribute("aria-invalid")).toBe("true");
    }
    expect(sent).toEqual([]);
    await user.clear(chance);
    await user.type(chance, "100{Enter}");
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
    expect(sent).toEqual([["PATCH /pipelines/1/stages/11/", { probability: 100 }]]);
  });

  it("offers Won and Lost only where no other stage holds them", async () => {
    const user = userEvent.setup();
    show({ [`PATCH ${CRM}/pipelines/1/stages/13/`]: { body: SALES_STAGES[0] }, ...holding(13) });
    await user.click(await screen.findByRole("combobox", { name: "Outcome of Proposal" }));
    expect(
      screen.getAllByRole("option").map((o) => [o.textContent, o.getAttribute("aria-disabled")]),
    ).toEqual([
      ["In flight", null],
      ["Won", "true"],
      ["Lost", "true"],
    ]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("combobox", { name: "Outcome of Won" }));
    await user.click(screen.getByRole("option", { name: "In flight" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent).toEqual([["PATCH /pipelines/1/stages/13/", { is_won: false, is_lost: false }]]);
  });

  it("refuses a new outcome while the stage holds deals, saying how many to move first (set-12)", async () => {
    const user = userEvent.setup();
    show(holding(13, 3));
    await user.click(await screen.findByRole("combobox", { name: "Outcome of Won" }));
    await user.click(screen.getByRole("option", { name: "In flight" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Move this stage’s 3 deals to another stage first.",
    );
    expect(sent).toEqual([]);
    expect(screen.getByRole("combobox", { name: "Outcome of Won" }).textContent).toContain("Won");
  });

  it("closes a pipeline's stages as Won or Lost", async () => {
    const user = userEvent.setup();
    show({
      [`PATCH ${CRM}/pipelines/2/stages/22/`]: { body: RENEWAL_STAGES[1] },
      [`PATCH ${CRM}/pipelines/2/stages/21/`]: { status: 403, body: {} },
      ...holding(22),
      ...holding(21),
    });
    await openRenewals(user);
    await user.click(screen.getByRole("combobox", { name: "Outcome of Signed" }));
    await user.click(screen.getByRole("option", { name: "Won" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await user.click(screen.getByRole("combobox", { name: "Outcome of Discovery" }));
    await user.click(screen.getByRole("option", { name: "Lost" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(sent).toEqual([
      ["PATCH /pipelines/2/stages/22/", { is_won: true, is_lost: false }],
      ["PATCH /pipelines/2/stages/21/", { is_won: false, is_lost: true }],
    ]);
  });

  it("adds a stage at the end, refusing a probability outside 0–100", async () => {
    const user = userEvent.setup();
    show({ [`POST ${CRM}/pipelines/1/stages/`]: { status: 201, body: stage(15, 1, "Demo", 5) } });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "Add stage" }));
    const dialog = screen.getByRole("dialog", { name: "Add stage" });
    expect(
      within(dialog).getByText(
        "It is appended to the end of the pipeline — drag it where it belongs afterwards.",
      ),
    ).toBeDefined();
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Demo Booked");
    const probability = within(dialog).getByRole("spinbutton", { name: "Probability (%)" });
    expect((probability as HTMLInputElement).value).toBe("50");
    await user.clear(probability);
    await user.type(probability, "120");
    expect(within(dialog).getByText("Enter a whole number from 0 to 100.")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    expect(sent).toEqual([]);
    await user.clear(probability);
    await user.type(probability, "100");
    await user.click(within(dialog).getByRole("combobox", { name: "Stage outcome" }));
    expect(
      (await screen.findAllByRole("option")).map((o) => [
        o.textContent,
        o.getAttribute("aria-disabled"),
      ]),
    ).toEqual([
      ["In flight", null],
      ["Won", "true"],
      ["Lost", "true"],
    ]);
    await user.click(screen.getByRole("option", { name: "In flight" }));
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      [
        "POST /pipelines/1/stages/",
        {
          name: "Demo Booked",
          code: "demo-booked",
          probability: 100,
          sort_order: 5,
          is_won: false,
          is_lost: false,
        },
      ],
    ]);
    expect(success).toHaveBeenCalledWith("Stage added");
  });

  it("adds a closing stage with the code typed for it", async () => {
    const user = userEvent.setup();
    show({
      [`POST ${CRM}/pipelines/2/stages/`]: { status: 201, body: stage(23, 2, "Churned", 3) },
    });
    await openRenewals(user);
    await user.click(screen.getByRole("button", { name: "Add stage" }));
    const dialog = screen.getByRole("dialog", { name: "Add stage" });
    await user.type(within(dialog).getByRole("textbox", { name: "Code" }), "Gone!");
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Churned");
    const probability = within(dialog).getByRole("spinbutton", { name: "Probability (%)" });
    await user.clear(probability);
    // A blank is not a probability: it is refused, not read as 0.
    expect(within(dialog).getByText("Enter a whole number from 0 to 100.")).toBeDefined();
    await user.type(probability, "0");
    await user.click(within(dialog).getByRole("combobox", { name: "Stage outcome" }));
    await user.click(screen.getByRole("option", { name: "Lost" }));
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([
      [
        "POST /pipelines/2/stages/",
        {
          name: "Churned",
          code: "gone",
          probability: 0,
          sort_order: 3,
          is_won: false,
          is_lost: true,
        },
      ],
    ]);
  });

  it("asks for a stage's name and code, and cancels", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "Add stage" }));
    const dialog = screen.getByRole("dialog", { name: "Add stage" });
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    expect(within(dialog).getByRole("textbox", { name: "Name" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(within(dialog).getByRole("textbox", { name: "Code" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([]);
  });

  it("keeps the stage form open when the platform refuses it", async () => {
    const user = userEvent.setup();
    show({
      [`POST ${CRM}/pipelines/1/stages/`]: {
        status: 400,
        body: { detail: "A stage with this code already exists." },
      },
    });
    await screen.findByRole("button", { name: "Lead" });
    await user.click(screen.getByRole("button", { name: "Add stage" }));
    const dialog = screen.getByRole("dialog", { name: "Add stage" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Lead");
    await user.click(within(dialog).getByRole("button", { name: "Add stage" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("A stage with this code already exists."),
    );
    expect(screen.getByRole("dialog", { name: "Add stage" })).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });

  it("deletes a stage once confirmed", async () => {
    const user = userEvent.setup();
    show({ [`DELETE ${CRM}/pipelines/1/stages/11/`]: { status: 204 } });
    await user.click(await screen.findByRole("button", { name: "Delete stage Lead" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete stage “Lead”?" });
    expect(
      within(confirm).getByText("Deals sitting in this stage have to be moved before it can go."),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Delete stage" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sent).toEqual([["DELETE /pipelines/1/stages/11/", undefined]]);
    expect(success).toHaveBeenCalledWith("Stage deleted");
  });

  it.each([
    [409, {}, "Deals still sit in this stage — move them first."],
    [
      500,
      { detail: "Try again later." },
      "The platform couldn’t do that, so nothing changed. Try again.",
    ],
  ])("keeps a stage delete open when the platform answers %i", async (status, body, said) => {
    const user = userEvent.setup();
    show({ [`DELETE ${CRM}/pipelines/1/stages/11/`]: { status, body } });
    await user.click(await screen.findByRole("button", { name: "Delete stage Lead" }));
    await user.click(screen.getByRole("button", { name: "Delete stage" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith(said));
    expect(screen.getByRole("alertdialog", { name: "Delete stage “Lead”?" })).toBeDefined();
  });

  it("saves the order a drag leaves, showing it at once", async () => {
    show({ [`POST ${CRM}/pipelines/1/stages/reorder/`]: { body: SALES } });
    await screen.findByRole("button", { name: "Lead" });
    await drop(11, 12);
    expect(stageNames()).toEqual(["Proposal", "Lead", "Won", "Lost"]);
    await waitFor(() => expect(success).toHaveBeenCalledWith("Stage order saved"));
    expect(sent).toEqual([["POST /pipelines/1/stages/reorder/", { order: [12, 11, 13, 14] }]]);
  });

  it("puts the stages back when the platform refuses the order", async () => {
    show({
      [`POST ${CRM}/pipelines/1/stages/reorder/`]: { status: 400, body: { detail: "No." } },
    });
    await screen.findByRole("button", { name: "Lead" });
    await drop(14, 11);
    await waitFor(() => expect(failure).toHaveBeenCalledWith("No."));
    expect(stageNames()).toEqual(["Lead", "Proposal", "Won", "Lost"]);
  });

  it("ignores a drop in place, outside the list, or during a save", async () => {
    show({ [`POST ${CRM}/pipelines/1/stages/reorder/`]: { pending: true } });
    await screen.findByRole("button", { name: "Lead" });
    await drop(11, 11);
    await drop(11, null);
    await drop(11, 99);
    expect(sent).toEqual([]);
    await drop(11, 12);
    await drop(13, 14);
    expect(sent).toEqual([["POST /pipelines/1/stages/reorder/", { order: [12, 11, 13, 14] }]]);
    expect(stageNames()).toEqual(["Proposal", "Lead", "Won", "Lost"]);
  });
});
