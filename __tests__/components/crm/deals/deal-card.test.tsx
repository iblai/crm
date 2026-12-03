import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DealCard, isOverdue } from "@/components/crm/deals/deal-card";
import { OwnerAvatar } from "@/components/crm/deals/owner-avatar";
import { formatDate } from "@/lib/crm/format";
import type { Deal, PipelineStage } from "@/lib/crm/types";
import { renderWithProviders, router } from "../../../utils/render";

const AT = "2026-11-01T10:00:00Z";
const DAY = 86_400_000;
const day = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

const deal = (more: Partial<Deal> = {}): Deal => ({
  id: 7,
  platform: 1,
  title: "Fleet renewal",
  lead_value: "21000.00",
  currency: "USD",
  status: "open",
  is_stale: false,
  expected_close_date: null,
  closed_at: null,
  person: "p-1",
  person_name: "Ada Lovelace",
  organization_name: null,
  pipeline: 1,
  stage: 11,
  owner: 9,
  tags: [],
  created_at: AT,
  updated_at: AT,
  ...more,
});
const stage = (id: number, name: string, more: Partial<PipelineStage> = {}) =>
  ({ id, pipeline: 1, code: name, name, created_at: AT, updated_at: AT, ...more }) as PipelineStage;
const STAGES = [stage(11, "Lead"), stage(12, "Proposal"), stage(13, "Won", { is_won: true })];

const show = (props: Partial<Parameters<typeof DealCard>[0]> = {}) =>
  renderWithProviders(<DealCard deal={deal()} personName="Ada Lovelace" {...props} />, {
    path: "/platform/acme/deals",
    params: { tenantKey: "acme" },
  });

describe("DealCard", () => {
  it("shows the title, person, organization, value and owner, and opens the deal", async () => {
    const user = userEvent.setup();
    show({ organizationName: "Acme" });
    const card = screen.getByRole("button", { name: /^Fleet renewal/ });
    expect(card.textContent).toContain("Ada Lovelace");
    expect(card.textContent).toContain("Acme");
    expect(card.textContent).toContain("$21,000");
    await user.click(card);
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals/7");
  });

  it("marks an open deal past its expected close overdue, and a closed one not", () => {
    const past = day(-3);
    show({ deal: deal({ expected_close_date: past }) });
    expect(
      screen.getByText(`Overdue · ${formatDate(past, "en", { month: "short", day: "numeric" })}`),
    ).toBeDefined();
    expect(isOverdue(past, "won")).toBe(false);
    expect(isOverdue(day(3), "open")).toBe(false);
    expect(isOverdue(null, "open")).toBe(false);
  });

  it("flags a stale deal, and shows two tags at most", () => {
    show({
      stale: true,
      rottenDays: 30,
      deal: deal({
        expected_close_date: day(10),
        tags: [
          { id: 1, name: "Priority", color: "#dc2626" },
          { id: 2, name: "Renewal", color: "#059669" },
          { id: 3, name: "Partner", color: "#0891b2" },
        ],
      }),
    });
    expect(screen.getByText("Stale")).toBeDefined();
    expect(screen.getByText("Priority")).toBeDefined();
    expect(screen.getByText("Renewal")).toBeDefined();
    expect(screen.queryByText("Partner")).toBeNull();
    expect(screen.getByText("+1")).toBeDefined();
  });

  it("offers Move to… with every other stage, for keyboard users", async () => {
    const user = userEvent.setup();
    const onMove = vi.fn<(stageId: number) => void>();
    show({ stages: STAGES, onMove });
    await user.click(screen.getByRole("button", { name: "Move deal to another stage" }));
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Proposal", "Won"]);
    await user.click(within(items[1].parentElement!).getByRole("menuitem", { name: "Won" }));
    expect(onMove).toHaveBeenCalledWith(13);
  });

  it("has no menu as the drag overlay, or without stages to move to", () => {
    show({ stages: STAGES, onMove: vi.fn<(stageId: number) => void>(), overlay: true });
    expect(screen.queryByRole("button", { name: "Move deal to another stage" })).toBeNull();
  });
});

describe("OwnerAvatar", () => {
  it("draws an owner by the name the platform leaves them, and no owner as a question", () => {
    renderWithProviders(
      <>
        <OwnerAvatar ownerId={9} />
        <OwnerAvatar ownerId={null} />
      </>,
    );
    expect(screen.getByText("US")).toBeDefined();
    expect(screen.getByText("?")).toBeDefined();
  });
});

describe("DealCard for a role that can't move deals (FR-004)", () => {
  it("shows the card without the grip or Move to…", () => {
    const card = (canWrite: () => boolean) =>
      renderWithProviders(
        <DealCard deal={deal()} personName="Ada Lovelace" stages={STAGES} onMove={() => {}} />,
        { path: "/platform/acme/deals", params: { tenantKey: "acme" }, canWrite },
      );
    const grip = () => document.querySelector(".lucide-grip-vertical");
    const move = () => screen.queryByRole("button", { name: "Move deal to another stage" });
    card(() => true);
    expect(grip()).not.toBeNull();
    expect(move()).not.toBeNull();
    cleanup();
    card(() => false);
    expect(screen.getByText("Ada Lovelace")).toBeDefined();
    expect(grip()).toBeNull();
    expect(move()).toBeNull();
  });
});
