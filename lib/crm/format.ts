import { isPast, isToday, isTomorrow, parseISO } from "date-fns";
import type { PipelineStage, TagChip } from "./types";

/** `locale` defaults to English, so the browser's never reaches a date or an amount (FR-112). */
export function formatCurrency(
  value: string | number | null | undefined,
  currency = "USD",
  locale = "en",
) {
  const n = typeof value === "string" ? parseFloat(value) : (value ?? 0);
  if (!Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function formatCompactCurrency(value: number, currency = "USD", locale = "en") {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency || "USD",
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(0)}`;
  }
}

export function toDate(value?: string | null): Date | null {
  if (!value) return null;
  try {
    const d = parseISO(value);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

export function formatDate(
  value?: string | null,
  locale = "en",
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  const d = toDate(value);
  return d ? new Intl.DateTimeFormat(locale, options).format(d) : "—";
}

export function formatDateTime(value?: string | null, locale = "en") {
  return formatDate(value, locale, { dateStyle: "medium", timeStyle: "short" });
}

export function formatTime(value?: string | null, locale = "en") {
  return formatDate(value, locale, { timeStyle: "short" });
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

/** "3 days ago", "in 2 hours", "now". */
export function formatRelative(value?: string | null, locale = "en", now: Date = new Date()) {
  const d = toDate(value);
  if (!d) return "—";
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.trunc(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

/** The DM's audit log writes a time in UTC without a zone: `2026-10-30 18:38:05.243985`. */
const AUDIT_STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

/** The address's parts in the order they are read. */
const ADDRESS_ORDER = ["street", "city", "state", "postal_code", "country"];

/** A list or object column as the DM's audit writes it, JSON or Python's repr: its items, else null. */
function listItems(value: string): string[] | null {
  if (!/^(\[[\s\S]*\]|\{[\s\S]*\})$/.test(value.trim())) return null;
  const python = value
    .replace(/'/g, '"')
    .replace(/\bNone\b/g, "null")
    .replace(/\bTrue\b/g, "true")
    .replace(/\bFalse\b/g, "false");
  const filled = (values: unknown[]) => values.filter((v) => v != null && v !== "").map(String);
  for (const text of [value, python]) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        // A labelled entry reads as on the record: "label: value".
        return parsed.map((item) =>
          item && typeof item === "object" ? filled(Object.values(item)).join(": ") : String(item),
        );
      }
      if (parsed && typeof parsed === "object") {
        // An address reads as written on a letter; any other key follows.
        const entries = Object.entries(parsed);
        const rank = (key: string) =>
          ADDRESS_ORDER.includes(key) ? ADDRESS_ORDER.indexOf(key) : ADDRESS_ORDER.length;
        return filled(entries.sort(([a], [b]) => rank(a) - rank(b)).map(([, v]) => v));
      }
      return null;
    } catch {
      // Not this form: try the next, else it reads as written.
    }
  }
  return null;
}

/** One side of a history change as the record shows it; `name` reads codes and ids, `null` is empty. */
export function formatHistoryValue(
  value: string,
  locale: string,
  name?: (value: string) => string | undefined,
) {
  // The DM renders a null as the string "None".
  if (!value || value === "None") return null;
  if (AUDIT_STAMP.test(value)) return formatDateTime(`${value}Z`, locale);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value, locale);
  const items = listItems(value);
  if (items) return items.length ? items.join(", ") : null;
  return name?.(value) ?? value;
}

export type ScheduleKind = "unscheduled" | "today" | "tomorrow" | "overdue" | "date";

/** Where a scheduled activity stands; the caller words it (`activities.schedule.*`). */
export function scheduleState(
  value?: string | null,
  done = false,
): { kind: ScheduleKind; date: Date | null } {
  const d = toDate(value);
  if (!d) return { kind: "unscheduled", date: null };
  if (isToday(d)) return { kind: "today", date: d };
  if (isTomorrow(d)) return { kind: "tomorrow", date: d };
  if (!done && isPast(d)) return { kind: "overdue", date: d };
  return { kind: "date", date: d };
}

/** A string's whole characters: an emoji, or a letter with its accents, is one. */
export const graphemes = (s: string) =>
  [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map((g) => g.segment);

/** Whole characters from the first and last words that start with a letter, else any (FR-046). */
export function initials(name?: string | null) {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const lettered = words.filter((w) => /^\p{L}/u.test(w));
  const parts = lettered.length ? lettered : words;
  if (parts.length === 0) return "?";
  if (parts.length === 1) return graphemes(parts[0]).slice(0, 2).join("").toUpperCase();
  return (graphemes(parts[0])[0] + graphemes(parts[parts.length - 1])[0]).toUpperCase();
}

// Each carries white initials at 4.5:1 or more (WCAG AA).
const AVATAR_PALETTE = [
  "#0058cc",
  "#0369a1",
  "#7c3aed",
  "#db2777",
  "#c2410c",
  "#047857",
  "#0e7490",
  "#4f46e5",
];

/** Stable brand-palette color for an entity, from its id or name. */
export function avatarColor(seed?: string | number | null) {
  const s = String(seed ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

/** Readable text color (black/white) for a hex background. */
export function contrastText(hex?: string) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return "#111827";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#111827" : "#ffffff";
}

/** Soft chip styling for a tag: its colour tints the chip, and the text stays the page's, readable on any tint. */
export function tagStyle(tag: Pick<TagChip, "color">) {
  const color = tag.color && /^#[0-9a-f]{6}$/i.test(tag.color) ? tag.color : "#888888";
  return { backgroundColor: `${color}1f`, borderColor: `${color}55` };
}

export function sortStages<T extends Pick<PipelineStage, "sort_order" | "id">>(stages: T[]) {
  return [...stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
}

export function truncate(s: string | undefined | null, max = 60) {
  if (!s) return "";
  // Whole characters: a toast never shows half an emoji.
  const chars = graphemes(s);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : s;
}

/** An open deal whose expected close date has passed. */
export function isOverdue(
  expectedCloseDate?: string | null,
  status?: string,
  now: Date = new Date(),
) {
  if (status && status !== "open") return false;
  const d = toDate(expectedCloseDate);
  return !!d && d.getTime() < now.getTime();
}

/** An address the platform takes: one @, a dot in the domain, no spaces (FR-034). */
export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** A phone the platform takes: at least one digit (FR-035). */
export const isPhone = (value: string) => /\d/.test(value);
