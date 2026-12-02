import { addDays, endOfDay, endOfWeek, startOfDay, startOfWeek } from "date-fns";
import type { Activity, ActivityListParams, ActivityType } from "./types";

export type Range = "all" | "overdue" | "today" | "week" | "next7";

export const RANGE_OPTIONS: readonly Range[] = ["overdue", "today", "week", "next7", "all"];

/** The Activities page's sections, most urgent first; there is no Unscheduled one (FR-060). */
export type Section = "overdue" | "today" | "upcoming" | "done";

export const SECTIONS: readonly Section[] = ["overdue", "today", "upcoming", "done"];

/** A span of `schedule_from`, in milliseconds; an open end is unbounded. */
type Span = { gte?: number; lte?: number };

/** Each section's span, by the user's local day (R6). */
function sectionSpan(section: Section, now: Date): Span {
  const today = startOfDay(now).getTime();
  switch (section) {
    case "overdue":
      return { lte: today - 1 };
    case "today":
      return { gte: today, lte: endOfDay(now).getTime() };
    case "upcoming":
      return { gte: startOfDay(addDays(now, 1)).getTime() };
    default:
      return {};
  }
}

/** The quick range's span (FR-061): Overdue and Today are those sections' own. */
function rangeSpan(range: Range, now: Date): Span {
  switch (range) {
    case "overdue":
    case "today":
      return sectionSpan(range, now);
    case "week":
      return {
        gte: startOfWeek(now, { weekStartsOn: 1 }).getTime(),
        lte: endOfWeek(now, { weekStartsOn: 1 }).getTime(),
      };
    case "next7":
      return { gte: now.getTime(), lte: endOfDay(addDays(now, 7)).getTime() };
    default:
      return {};
  }
}

/**
 * A section's own query (contracts/platform-api.md, "How the app asks"): the open sections most
 * urgent first, Done by last change, the bounds sent in UTC. Null when the range leaves the
 * section nothing: the Overdue range is the Overdue section alone.
 */
export function sectionParams(
  section: Section,
  { range = "all", owner, type }: { range?: Range; owner?: number; type?: ActivityType },
  now = new Date(),
): ActivityListParams | null {
  if (range === "overdue" && section !== "overdue") return null;
  const a = sectionSpan(section, now);
  const b = rangeSpan(range, now);
  const gte = Math.max(a.gte ?? -Infinity, b.gte ?? -Infinity);
  const lte = Math.min(a.lte ?? Infinity, b.lte ?? Infinity);
  if (gte > lte) return null;
  return {
    owner,
    type,
    is_done: section === "done",
    schedule_from__gte: Number.isFinite(gte) ? new Date(gte).toISOString() : undefined,
    schedule_from__lte: Number.isFinite(lte) ? new Date(lte).toISOString() : undefined,
    ordering: section === "done" ? "-updated_at" : "schedule_from",
  };
}

/** The note the DM writes itself on a stage move: shown, never edited. */
export function isAutoStageNote(activity: Pick<Activity, "type" | "title">) {
  return activity.type === "note" && activity.title === "Stage changed";
}
