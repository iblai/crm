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

/** The DM's error body → one human line; "" when it says nothing usable (HTML, empty). */
export function detailFromBody(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const d = data as Record<string, unknown>;
  if (typeof d.detail === "string") return d.detail;
  if (Array.isArray(d.detail)) return d.detail.join(" ");
  if (typeof d.message === "string") return d.message;
  if (typeof d.error === "string") return d.error;
  // DRF field errors: { field: ["msg"] }
  const first = Object.entries(d)[0];
  if (!first) return "";
  const [field, msgs] = first;
  return fieldError(field, Array.isArray(msgs) ? msgs.map(String) : [String(msgs)]);
}

/** A 409's `protected_by: {deals: n}` — how many records still point at this one. */
export function protectedCount(err: unknown): number {
  const data = (err as { data?: { protected_by?: Record<string, number> } } | null)?.data;
  return Object.values(data?.protected_by ?? {}).reduce((sum, n) => sum + n, 0);
}

const NOTICES = { "400": "badRequest", "403": "forbidden", "404": "notFound" } as const;
/** The error page's message for a code; any other code reads as a generic error. */
export const errorNotice = (code: string) =>
  Object.hasOwn(NOTICES, code) ? NOTICES[code as keyof typeof NOTICES] : undefined;
