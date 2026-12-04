import type { Tag } from "./types";

/**
 * A search is kept as a tag on the people it found. Tags have no metadata filter, so the name's
 * prefix is what lists them, through the platform's own search.
 */
export const SEARCH_PREFIX = "Leads: ";
/** A tag's name holds 64 characters, the prefix included. */
export const COURSE_MAX = 64 - SEARCH_PREFIX.length;

export type LeadSearchResult = {
  course: string;
  /** Everyone the agent answered with. */
  found: number;
  /** Saved as new people, already in People, and refused by the platform. */
  saved: number;
  already: number;
  failed: number;
};

/** What a search found, or null for any other tag. */
export function searchResult(tag?: Tag): LeadSearchResult | null {
  const result = tag?.metadata?.lead_search;
  return result ? (result as LeadSearchResult) : null;
}
