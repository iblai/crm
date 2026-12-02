/** `New Business Pipeline` → `new-business-pipeline`: a code generated from a name. */
export function slugify(value: string, max = 50): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

/** A code as typed: lowercase letters, digits, dashes and underscores, kept as typed (FR-083). */
export function codeOf(value: string, max = 50): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, max);
}

/** A whole number up to `max`, or null for anything else, a blank included (FR-081, FR-082). */
export function wholeNumber(value: string, max = Infinity): number | null {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n <= max ? n : null;
}
