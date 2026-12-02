import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DealsTable } from "@/components/crm/deals/deals-table";
import { formatDate } from "@/lib/crm/format";
import type { Deal, PipelineStage } from "@/lib/crm/types";
import { renderWithProviders, router } from "../../../utils/render";

const CREATED = "2026-03-04T12:00:00Z";

const stage = (id: number, name: string, more: Partial<PipelineStage> = {}): PipelineStage => ({
  id,
  pipeline: 1,
  code: name.toLowerCase(),
  name,
  created_at: CREATED,
  updated_at: CREATED,
  ...more,
});
/** The loaded pipeline's stages. */
const stages = [
  stage(11, "Lead"),
  stage(15, "Won", { is_won: true }),
  stage(16, "Lost", { is_lost: true }),
];

const deal = (id: number, title: string, more: Partial<Deal> = {}): Deal => ({
  id,
  platform: 1,
  title,
  status: "open",
  is_stale: false,
  closed_at: null,
  person: "p1",
  person_name: "Noah Fischer",
  organization_name: null,
  pipeline: 1,
  stage: 11,
  tags: [],
  created_at: CREATED,
  updated_at: CREATED,
  ...more,
});

const portal = deal(101, "Patient portal rollout", {
  lead_value: "48000.00",
  currency: "USD",
  organization: "o1",
  organization_name: "Alder Health",
  owner: 7,
  source: 1,
  expected_close_date: "2020-01-15",
  tags: [
    { id: 1, name: "Enterprise", color: "#7c3aed" },
    { id: 2, name: "Priority", color: "#dc2626" },
    { id: 3, name: "Partner", color: "#0891b2" },
  ],
});
const renewal = deal(102, "Annual renewal", {
  status: "won",
  stage: 15,
  lead_value: "1250.50",
  currency: "EUR",
  expected_close_date: "2999-01-15",
});
const customs = deal(103, "Customs integration", { status: "lost", stage: 16 });
const moved = deal(104, "Moved deal", { stage: 99 });

// No member list is read: the platform names no owner, stage or source on a deal (FR-043).
const show = (props: Partial<ComponentProps<typeof DealsTable>>) =>
  renderWithProviders(<DealsTable deals={[]} stages={stages} {...props} />, {
    path: "/platform/acme/deals",
    params: { tenantKey: "acme" },
  });

const cells = (row: HTMLElement) => within(row).getAllByRole("cell");

// jsdom can't follow a link: cancel the navigation a link's click would start.
const stay = (e: Event) => e.preventDefault();
beforeEach(() => window.addEventListener("click", stay, true));
afterEach(() => window.removeEventListener("click", stay, true));

describe("DealsTable", () => {
  it("is the spinner alone while the first page loads, and keeps rows it already has", () => {
    const { rerender } = show({ isLoading: true });
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();

    rerender(<DealsTable deals={[customs]} isLoading stages={stages} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("link", { name: "Customs integration" })).toBeDefined();
  });

  it("lists each deal across the view's columns, naming what the platform doesn't as FR-043 says", () => {
    show({ deals: [portal, renewal, customs, moved] });
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Title",
      "Stage",
      "Status",
      "Value",
      "Person",
      "Organization",
      "Owner",
      "Source",
      "Expected close",
      "Tags",
      "Created",
    ]);
    const [, first, second, third, fourth] = screen.getAllByRole("row");

    expect(
      within(first).getByRole("link", { name: "Patient portal rollout" }).getAttribute("href"),
    ).toBe("/platform/acme/deals/101");
    const [, , , , person, , , , close] = cells(first);
    expect(within(person).getByText("Noah Fischer")).toBeDefined();
    expect(close.className).toContain("text-rose-600");
    expect(
      cells(first)
        .slice(1)
        .map((td) => td.textContent),
    ).toEqual([
      "Lead",
      "Open",
      "$48,000",
      person.textContent,
      "Alder Health",
      "User #7",
      "Source #1",
      formatDate("2020-01-15"),
      "EnterprisePriority+1",
      formatDate(CREATED),
    ]);

    const won = cells(second);
    expect(won.map((td) => td.textContent).slice(1, 4)).toEqual(["Won", "Won", "€1,250.50"]);
    expect(won.map((td) => td.textContent).slice(5, 10)).toEqual([
      "—",
      "Unassigned",
      "—",
      formatDate("2999-01-15"),
      "—",
    ]);
    expect(won[8].className).not.toContain("text-rose-600");

    expect(cells(third)[1].textContent).toBe("Lost");
    expect(cells(third)[8].textContent).toBe("—");
    // A stage outside the loaded pipeline.
    expect(cells(fourth)[1].textContent).toBe("Stage #99");
  });

  it("names every stage by its id while no pipeline is loaded", () => {
    renderWithProviders(<DealsTable deals={[portal]} />, {
      path: "/platform/acme/deals",
      params: { tenantKey: "acme" },
    });
    expect(cells(screen.getAllByRole("row")[1])[1].textContent).toBe("Stage #11");
  });

  it("shows the view's columns in its order, skipping fields it has no column for", () => {
    show({ deals: [customs], columns: ["lead_value", "title", "probability"] });
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Value",
      "Title",
    ]);
  });

  it("opens the deal from anywhere on the row, and its title link only once", async () => {
    const user = userEvent.setup();
    show({ deals: [portal] });
    const row = screen.getAllByRole("row")[1];

    await user.click(within(row).getByRole("link", { name: "Patient portal rollout" }));
    expect(router.push).not.toHaveBeenCalled();

    await user.click(within(row).getByText("Source #1"));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals/101");
  });
});
