import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DealDialog } from "@/components/crm/deals/deal-dialog";
import type { Pipeline, PipelineStage } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../utils/render";

// cmdk, under the person picker, scrolls its options into view; jsdom can't.
Element.prototype.scrollIntoView = vi.fn<() => void>();

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const openChange = vi.fn<(open: boolean) => void>();

/** The JSON each create sent; the render helper's `fetch` still answers. */
const sent: unknown[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method === "POST") sent.push(await request.clone().json());
  return answer(request);
});

const AT = "2026-11-01T10:00:00Z";
const stage = (id: number, name: string, more: Partial<PipelineStage> = {}) =>
  ({
    id,
    pipeline: 1,
    code: name,
    name,
    sort_order: id,
    created_at: AT,
    updated_at: AT,
    ...more,
  }) as PipelineStage;
const pipeline = (id: number, name: string, stages: PipelineStage[]): Pipeline => ({
  id,
  platform: 1,
  name,
  code: name.toLowerCase(),
  is_default: id === 1,
  stages,
  created_at: AT,
  updated_at: AT,
});
const SALES = pipeline(1, "Sales", [
  stage(12, "Proposal"),
  stage(11, "Lead"),
  stage(13, "Won", { is_won: true }),
]);
const CLOSED = pipeline(3, "Archive", [stage(31, "Done", { is_won: true })]);
const page = (results: object[], count = results.length): Reply => ({
  body: { count, next_page: null, previous_page: null, results },
});
const DEFAULTS = `GET ${CRM}/pipelines/?is_default=true`;
const ANY = `GET ${CRM}/pipelines/?page_size=1`;
const ADA = {
  id: "p-1",
  name: "Ada Lovelace",
  primary_email: "ada@x.example",
  organization: "o-1",
};

const show = (
  props: Partial<Parameters<typeof DealDialog>[0]> = {},
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(<DealDialog open onOpenChange={openChange} {...props} />, {
    path: "/platform/acme/deals",
    params: { tenantKey: "acme" },
    replies: {
      [`GET ${CRM}/pipelines/1/`]: { body: SALES },
      [`GET ${CRM}/pipelines/3/`]: { body: CLOSED },
      [`GET ${CRM}/search/?q=Ada&limit=10`]: {
        body: { q: "Ada", persons: [ADA], organizations: [], deals: [] },
      },
      // The pickers name what was picked, and the organization the person brought along.
      [`GET ${CRM}/persons/p-1/`]: { body: ADA },
      [`GET ${CRM}/organizations/o-1/`]: { body: { id: "o-1", name: "Navy" } },
      [`GET ${CRM}/lead-sources/2/`]: { body: { id: 2, name: "Referral" } },
      ...replies,
    },
  });

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
  sent.length = 0;
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

const create = () => screen.getByRole("button", { name: "Create deal" });
const combobox = (name: string) => screen.getByRole("combobox", { name });

async function pickAda() {
  await user.click(screen.getByRole("button", { name: "Search for a person…" }));
  await user.click(screen.getByPlaceholderText("Type to search…"));
  await user.paste("Ada");
  await user.click(await screen.findByRole("option", { name: /Ada Lovelace/ }));
}

describe("DealDialog", () => {
  it("starts in the page's pipeline, on its first open stage", async () => {
    show({ defaultPipeline: 1 });
    await waitFor(() => expect(combobox("Pipeline").textContent).toBe("Sales"));
    await waitFor(() => expect(combobox("Stage").textContent).toContain("Lead"));
    await user.click(combobox("Stage"));
    // Open stages only: a deal never starts won or lost.
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "Lead",
      "Proposal",
    ]);
    expect(create().hasAttribute("disabled")).toBe(true);
  });

  it("starts in the platform's default pipeline when the page names none", async () => {
    show({}, { [DEFAULTS]: page([SALES]), [ANY]: page([SALES], 2) });
    await waitFor(() => expect(combobox("Pipeline").textContent).toBe("Sales"));
  });

  it("says the platform has no default pipeline, and picks none in its place (FR-057)", async () => {
    show({}, { [DEFAULTS]: page([]), [ANY]: page([SALES], 2) });
    expect(
      await screen.findByText("This platform has no default pipeline: pick one."),
    ).toBeDefined();
    expect(combobox("Pipeline").textContent).toBe("Select…");
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Fleet");
    await pickAda();
    expect(create().hasAttribute("disabled")).toBe(true);
  });

  it("keeps Create disabled, saying why, in a pipeline with no open stage", async () => {
    show({ defaultPipeline: 3 });
    expect(
      await screen.findByText("This pipeline has no open stage to start a deal in."),
    ).toBeDefined();
    expect(create().hasAttribute("disabled")).toBe(true);
  });

  it.each(["-5", "1234567890123"])("refuses %s as a value in place, sending nothing", async (v) => {
    show({ defaultPipeline: 1 });
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Fleet");
    await pickAda();
    await waitFor(() => expect(create().hasAttribute("disabled")).toBe(false));
    const value = screen.getByRole("spinbutton", { name: "Value" });
    await user.type(value, v);
    expect(
      screen.getByText("Enter 0 or more, with at most twelve digits before the point."),
    ).toBeDefined();
    expect(value.getAttribute("aria-invalid")).toBe("true");
    expect(create().hasAttribute("disabled")).toBe(true);
    expect(sent).toEqual([]);
  });

  it("creates the deal once, the person's organization along, and opens it", async () => {
    show(
      { defaultPipeline: 1 },
      {
        [`POST ${CRM}/deals/`]: { status: 201, body: { id: 41, title: "Fleet" } },
        [`GET ${CRM}/lead-sources/?page_size=100`]: page([{ id: 2, name: "Referral" }]),
      },
    );
    await user.type(screen.getByRole("textbox", { name: "Title" }), " Fleet ");
    await pickAda();
    await user.type(screen.getByRole("spinbutton", { name: "Value" }), "2500.5");
    await user.click(combobox("Source"));
    await user.click(await screen.findByRole("option", { name: "Referral" }));
    await waitFor(() => expect(create().hasAttribute("disabled")).toBe(false));
    await user.dblClick(create());
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/deals/41"));
    expect(sent).toEqual([
      {
        title: "Fleet",
        person: "p-1",
        organization: "o-1",
        pipeline: 1,
        stage: 11,
        lead_value: "2500.5",
        currency: "USD",
        source: 2,
        expected_close_date: null,
        owner: 7,
      },
    ]);
    expect(success).toHaveBeenCalledWith("Deal “Fleet” created");
  });

  it("sends another organization, pipeline, close date and description when they change", async () => {
    const PARTNERS = pipeline(5, "Partners", [stage(51, "Intro")]);
    const HARBOUR = { id: "o-2", name: "Harbour Co" };
    show(
      { defaultPipeline: 1 },
      {
        [`GET ${CRM}/search/?q=Harbour&limit=10`]: {
          body: { q: "Harbour", persons: [], organizations: [HARBOUR], deals: [] },
        },
        [`GET ${CRM}/organizations/o-2/`]: { body: HARBOUR },
        [`GET ${CRM}/pipelines/`]: page([SALES, PARTNERS]),
        [`GET ${CRM}/pipelines/5/`]: { body: PARTNERS },
        [`POST ${CRM}/deals/`]: { status: 201, body: { id: 42, title: "Fleet" } },
      },
    );
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Fleet");
    await pickAda();
    await user.click(screen.getByRole("button", { name: "Navy" }));
    await user.click(screen.getByPlaceholderText("Type to search…"));
    await user.paste("Harbour");
    await user.click(await screen.findByRole("option", { name: /Harbour Co/ }));
    await user.click(combobox("Pipeline"));
    await user.click(await screen.findByRole("option", { name: "Partners" }));
    await waitFor(() => expect(combobox("Stage").textContent).toContain("Intro"));
    await user.type(screen.getByLabelText("Expected close"), "2099-03-01");
    await user.type(screen.getByLabelText("Description"), "Three ships");
    await user.click(create());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      organization: "o-2",
      pipeline: 5,
      stage: 51,
      expected_close_date: "2099-03-01",
      description: "Three ships",
    });
  });

  it("closes on Cancel without sending", async () => {
    show({ defaultPipeline: 1 });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(openChange).toHaveBeenCalledWith(false);
    expect(sent).toEqual([]);
  });

  it("keeps the form when the platform refuses, saying why", async () => {
    show(
      { defaultPipeline: 1 },
      { [`POST ${CRM}/deals/`]: { status: 400, body: { detail: "Stage is closed." } } },
    );
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Fleet");
    await pickAda();
    await waitFor(() => expect(create().hasAttribute("disabled")).toBe(false));
    await user.click(create());
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Stage is closed."));
    expect(openChange).not.toHaveBeenCalledWith(false);
  });
});
