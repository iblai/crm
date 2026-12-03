import { describe, expect, it } from "vitest";
import { currencies, isDealValue, reopenStage, stageTransition } from "../lib/crm/deals";
import type { HistoryEntry, PipelineStage } from "../lib/crm/types";

const open = { id: 1 };
const nextOpen = { id: 2 };
const won = { id: 3, is_won: true };
const lost = { id: 4, is_lost: true };

describe("stageTransition", () => {
  it("does nothing for the stage the deal is already in", () => {
    expect(stageTransition({ stage: 1, status: "open" }, open)).toBe("none");
    expect(stageTransition({ stage: 4, status: "lost" }, lost)).toBe("none");
  });

  it("moves an open deal between open stages without asking", () => {
    expect(stageTransition({ stage: 1, status: "open" }, nextOpen)).toBe("move");
  });

  it("asks for a reason before any lost stage, open or closed", () => {
    expect(stageTransition({ stage: 1, status: "open" }, lost)).toBe("lost");
    expect(stageTransition({ stage: 3, status: "won" }, lost)).toBe("lost");
  });

  it("asks to confirm a won stage, open or closed", () => {
    expect(stageTransition({ stage: 1, status: "open" }, won)).toBe("won");
    expect(stageTransition({ stage: 4, status: "lost" }, won)).toBe("won");
  });

  it("treats a closed deal dropped on an open stage as a reopen", () => {
    expect(stageTransition({ stage: 3, status: "won" }, open)).toBe("reopen");
    expect(stageTransition({ stage: 4, status: "lost" }, nextOpen)).toBe("reopen");
  });
});

describe("isDealValue (FR-055)", () => {
  it("takes 0 or more, with at most twelve whole digits", () => {
    for (const ok of ["0", "2500", "2500.5", ".5", "123456789012", " 12 "])
      expect(isDealValue(ok)).toBe(true);
    for (const bad of ["", "-5", "1234567890123", "1e5", "abc", "1.2.3"])
      expect(isDealValue(bad)).toBe(false);
  });
});

describe("reopenStage (FR-056)", () => {
  const s = (id: number) => ({ id, name: `S${id}` }) as PipelineStage;
  const change = (from: string, to: string, timestamp: string): HistoryEntry => ({
    id: 1,
    timestamp,
    action: "update",
    actor_username: null,
    changes: { stage: [from, to] },
  });
  const open = [s(1), s(2)];

  it("takes the stage the newest change into the current one came from", () => {
    const history = [
      change("1", "9", "2026-11-01T00:00:00Z"),
      change("2", "9", "2026-11-02T00:00:00Z"),
    ];
    expect(reopenStage(open, history, 9)?.id).toBe(2);
  });

  it("falls back to the first open stage when that stage is gone or closed, or nothing says", () => {
    expect(reopenStage(open, [change("7", "9", "2026-11-01T00:00:00Z")], 9)?.id).toBe(1);
    expect(reopenStage(open, undefined, 9)?.id).toBe(1);
    expect(reopenStage([], [], 9)).toBeUndefined();
  });
});

describe("currencies (FR-056)", () => {
  it("puts the configured default first, once, and keeps a deal's own currency", () => {
    const list = currencies("EUR");
    expect(list[0]).toBe("EUR");
    expect(list.filter((c) => c === "EUR")).toHaveLength(1);
    expect(currencies("USD", "NOK").at(-1)).toBe("NOK");
    expect(currencies("USD", "GBP")).toEqual(currencies("USD"));
    expect(currencies("USD", null)).toEqual(currencies("USD"));
  });
});
