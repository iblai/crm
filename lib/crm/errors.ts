import type { CrmApiError } from "./types";

/** The DRF messages the CRM meets, by `fieldErrors` key; any other reads as the DM wrote it. */
const KNOWN_MESSAGES = [
  [/^Enter a valid email address\.$/, "invalidEmail"],
  [/^Enter a valid URL\.$/, "invalidUrl"],
  [/ already exists /, "taken"],
  [/^Ensure this field has no more than \d+ characters\.$/, "tooLong"],
  [/^This field (may not be blank|is required|may not be null)\.$/, "required"],
  [/^A valid (integer|number) is required\.$/, "number"],
  [/^Stage does not belong to the supplied pipeline\.$/, "stagePipeline"],
] as const;

export type FieldErrorKey = (typeof KNOWN_MESSAGES)[number][1];

/** The user's words for a field error: its field's label, and a translated message. */
export interface ErrorWords {
  label: (field: string) => string | undefined;
  message: (key: FieldErrorKey, values: { max: string }) => string;
}

// The DM's messages are English only; `ErrorWordsInstaller` sets the locale's words.
let words: ErrorWords | undefined;
export function setErrorWords(next?: ErrorWords) {
  words = next;
}

function fieldError(field: string, messages: string[]): string {
  if (!words) return `${field}: ${messages.join(" ")}`;
  const { label, message } = words;
  const text = messages
    .map((m) => {
      const known = KNOWN_MESSAGES.find(([pattern]) => pattern.test(m));
      return known ? message(known[1], { max: m.match(/\d+/)?.[0] ?? "" }) : m;
    })
    .join(" ");
  const name = label(field);
  return name ? `${name}: ${text}` : text;
}

/** Every message in a DRF error value, however nested: lists, index-keyed objects, lists of objects. */
const messagesOf = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(messagesOf)
      : value && typeof value === "object"
        ? Object.values(value).flatMap(messagesOf)
        : value == null
          ? []
          : [String(value)];

/** The DM's error body → one human line; "" when it says nothing usable (HTML, empty). */
export function detailFromBody(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const d = data as Record<string, unknown>;
  if (typeof d.detail === "string") return d.detail;
  if (Array.isArray(d.detail)) return messagesOf(d.detail).join(" ");
  if (typeof d.message === "string") return d.message;
  if (typeof d.error === "string") return d.error;
  // DRF field errors: { field: ["msg"] }
  const first = Object.entries(d)[0];
  if (!first) return "";
  const [field, value] = first;
  const messages = messagesOf(value);
  return messages.length ? fieldError(field, messages) : "";
}

/** A 409's `protected_by: {deals: n}` — how many records still point at this one. */
export function protectedCount(err: unknown): number {
  const data = (err as { data?: { protected_by?: Record<string, number> } } | null)?.data;
  return Object.values(data?.protected_by ?? {}).reduce((sum, n) => sum + n, 0);
}

/** The DM's own words for a failure, or the caller's translated fallback. */
export function errorMessage(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as Partial<CrmApiError> & { error?: string; message?: string };
  if (typeof e.detail === "string" && e.detail) return e.detail;
  if (typeof e.error === "string" && e.error) return e.error;
  if (typeof e.message === "string" && e.message) return e.message;
  return fallback;
}

export function errorStatus(err: unknown): number | string | undefined {
  if (!err || typeof err !== "object") return undefined;
  return (err as Partial<CrmApiError>).status;
}

/** The catalog's words for the failures no field explains (FR-113). */
export interface FailureWords {
  forbidden: string;
  network: string;
  /** A write's 5xx: the platform failed, so nothing changed. */
  platform?: string;
  protectedBy: (count: number) => string;
}

/**
 * A failed request in the user's words (FR-113): one permission message, one for no connection,
 * one for a write the platform failed (5xx), the deals that still reference a record, else the DM's own
 * words or `fallback`. A sample write
 * says nothing: the upgrade dialog answers it (FR-100).
 */
export function failureText(err: unknown, fallback: string, words: FailureWords): string | null {
  const status = errorStatus(err);
  if (status === "SAMPLE") return null;
  if (status === 403) return words.forbidden;
  if (status === "FETCH_ERROR") return words.network;
  const http =
    typeof status === "number" ? status : (err as Partial<CrmApiError> | null)?.originalStatus;
  if (words.platform && http && http >= 500) return words.platform;
  const count = status === 409 ? protectedCount(err) : 0;
  return count > 0 ? words.protectedBy(count) : errorMessage(err, fallback);
}

const NOTICES = { "400": "badRequest", "403": "forbidden", "404": "notFound" } as const;
/** The error page's message for a code; any other code reads as a generic error. */
export const errorNotice = (code: string) =>
  Object.hasOwn(NOTICES, code) ? NOTICES[code as keyof typeof NOTICES] : undefined;
