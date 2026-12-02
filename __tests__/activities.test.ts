import { describe, expect, it } from "vitest";
import { isAutoStageNote, sectionParams } from "../lib/crm/activities";

// Wednesday 2026-10-07 15:00 local.
const now = new Date(2026, 9, 7, 15, 0);
const iso = (...args: [number, number, number, number?, number?, number?, number?]) =>
  new Date(...args).toISOString();
const startOfToday = iso(2026, 9, 7);
const endOfToday = iso(2026, 9, 7, 23, 59, 59, 999);
const beforeToday = iso(2026, 9, 6, 23, 59, 59, 999);
const startOfTomorrow = iso(2026, 9, 8);

describe("sectionParams", () => {
  it("asks for each section by the user's own day, most urgent first, Done by last change", () => {
    expect(sectionParams("overdue", {}, now)).toEqual({
      owner: undefined,
      type: undefined,
      is_done: false,
      schedule_from__gte: undefined,
      schedule_from__lte: beforeToday,
      ordering: "schedule_from",
    });
    expect(sectionParams("today", {}, now)).toMatchObject({
      is_done: false,
      schedule_from__gte: startOfToday,
      schedule_from__lte: endOfToday,
      ordering: "schedule_from",
    });
    expect(sectionParams("upcoming", {}, now)).toMatchObject({
      is_done: false,
      schedule_from__gte: startOfTomorrow,
      schedule_from__lte: undefined,
    });
    // Done is every finished activity, notes logged done without a start included.
    expect(sectionParams("done", {}, now)).toMatchObject({
      is_done: true,
      schedule_from__gte: undefined,
      schedule_from__lte: undefined,
      ordering: "-updated_at",
    });
  });

  it("carries the owner and the type to every section", () => {
    expect(sectionParams("done", { owner: 7, type: "call" }, now)).toMatchObject({
      owner: 7,
      type: "call",
    });
  });

  it("is the Overdue section alone under the Overdue range", () => {
    expect(sectionParams("overdue", { range: "overdue" }, now)).toEqual(
      sectionParams("overdue", {}, now),
    );
    for (const section of ["today", "upcoming", "done"] as const)
      expect(sectionParams(section, { range: "overdue" }, now)).toBeNull();
  });

  it("keeps each section inside Today's range, dropping the sections outside it", () => {
    expect(sectionParams("today", { range: "today" }, now)).toEqual(
      sectionParams("today", {}, now),
    );
    expect(sectionParams("overdue", { range: "today" }, now)).toBeNull();
    expect(sectionParams("upcoming", { range: "today" }, now)).toBeNull();
    expect(sectionParams("done", { range: "today" }, now)).toMatchObject({
      schedule_from__gte: startOfToday,
      schedule_from__lte: endOfToday,
    });
  });

  it("cuts each section to this week, Monday to Sunday", () => {
    expect(sectionParams("overdue", { range: "week" }, now)).toMatchObject({
      schedule_from__gte: iso(2026, 9, 5),
      schedule_from__lte: beforeToday,
    });
    expect(sectionParams("upcoming", { range: "week" }, now)).toMatchObject({
      schedule_from__gte: startOfTomorrow,
      schedule_from__lte: iso(2026, 9, 11, 23, 59, 59, 999),
    });
  });

  it("cuts each section to the next seven days, from now", () => {
    expect(sectionParams("overdue", { range: "next7" }, now)).toBeNull();
    expect(sectionParams("today", { range: "next7" }, now)).toMatchObject({
      schedule_from__gte: now.toISOString(),
      schedule_from__lte: endOfToday,
    });
    expect(sectionParams("upcoming", { range: "next7" }, now)).toMatchObject({
      schedule_from__gte: startOfTomorrow,
      schedule_from__lte: iso(2026, 9, 14, 23, 59, 59, 999),
    });
  });
});

describe("isAutoStageNote", () => {
  it("recognises the DM's own stage-change note and nothing else", () => {
    expect(isAutoStageNote({ type: "note", title: "Stage changed" })).toBe(true);
    expect(isAutoStageNote({ type: "note", title: "Stage changed?" })).toBe(false);
    expect(isAutoStageNote({ type: "task", title: "Stage changed" })).toBe(false);
  });
});
