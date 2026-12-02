"use client";

import { useDebounced } from "@/hooks/use-debounced";
import { useListMembersQuery } from "@/lib/crm/api";

/**
 * The platform's first page of members matching `query` (`members/?query=`), so one beyond it is
 * found by typing, never looked up in a list (FR-043). Emails come back only for callers who may
 * list the platform's users.
 */
export function useMembers(query: string, { skip = false }: { skip?: boolean } = {}) {
  const q = useDebounced(query.trim(), 250);
  const { currentData, isFetching, error } = useListMembersQuery(q ? { query: q } : undefined, {
    skip,
  });
  return { members: currentData?.results ?? [], isFetching, error };
}
