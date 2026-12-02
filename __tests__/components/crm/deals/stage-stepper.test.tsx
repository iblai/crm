import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StageStepper } from "@/components/crm/deals/stage-stepper";
import type { Pipeline, PipelineStage } from "@/lib/crm/types";
import { renderWithProviders } from "../../../utils/render";

const AT = "2026-11-01T10:00:00Z";
const stage = (id: number, name: string, sort_order: number, more: Partial<PipelineStage> = {}) =>
  ({
    id,
    pipeline: 1,
    code: name.toLowerCase(),
    name,
    sort_order,
    created_at: AT,
    updated_at: AT,
    ...more,
  }) as PipelineStage;
// Won before Lost, as the platform's default pipeline orders them; given out of order on purpose.
const SALES: Pipeline = {
  id: 1,
  platform: 1,
  name: "Sales",
  code: "sales",
  stages: [
    stage(14, "Lost", 3, { is_lost: true }),
    stage(11, "Lead", 0, { probability: 10 }),
    stage(13, "Won", 2, { is_won: true }),
    stage(12, "Proposal", 1),
  ],
  created_at: AT,
  updated_at: AT,
};

const show = (
  current: number,
  status: "open" | "won" | "lost",
  onSelect = vi.fn<(stage: PipelineStage) => void>(),
) =>
  renderWithProviders(
    <StageStepper pipeline={SALES} currentStageId={current} status={status} onSelect={onSelect} />,
  );

const pills = () =>
  within(screen.getByRole("navigation", { name: "Pipeline stage" })).getAllByRole("button");
const done = () =>
  pills()
    .filter((pill) => pill.querySelector(".lucide-check"))
    .map((pill) => pill.textContent);

describe("StageStepper", () => {
  it("shows the stages in order, the current one marked, the ones before it done", () => {
    show(12, "open");
    expect(pills().map((pill) => pill.textContent)).toEqual([
      "Lead 10%",
      "Proposal",
      "Won",
      "Lost",
    ]);
    expect(screen.getByRole("button", { current: "step" }).textContent).toBe("Proposal");
    expect(done()).toEqual(["Lead 10%"]);
    expect(screen.getByRole("button", { name: "Won: close this deal as won" })).toBeDefined();
    expect(screen.queryByText("Closed won")).toBeNull();
  });

  it("never checks Won for a deal lost after it: it never passed through Won", () => {
    show(14, "lost");
    expect(done()).toEqual(["Lead 10%", "Proposal"]);
    expect(screen.getByText("Closed lost")).toBeDefined();
  });

  it("marks a won deal's earlier stages done, and says it closed won", () => {
    show(13, "won");
    expect(done()).toEqual(["Lead 10%", "Proposal"]);
    expect(screen.getByText("Closed won")).toBeDefined();
  });

  it("names every pill by what it shows, then what it does (WCAG 2.5.3)", () => {
    show(11, "open");
    for (const pill of pills()) {
      expect(pill.getAttribute("aria-label")?.startsWith(`${pill.textContent}: `)).toBe(true);
    }
    expect(screen.getByRole("button", { name: "Lead 10%: current stage" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Lost: close this deal as lost" })).toBeDefined();
  });

  it("hands the stage picked to the caller, and is quiet without stages", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn<(stage: PipelineStage) => void>();
    const { unmount } = show(11, "open", onSelect);
    await user.click(screen.getByRole("button", { name: "Proposal: move this deal here" }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
    unmount();
    const { container } = renderWithProviders(
      <StageStepper pipeline={{ ...SALES, stages: [] }} status="open" onSelect={onSelect} />,
    );
    expect(container.textContent).toBe("");
  });
});
