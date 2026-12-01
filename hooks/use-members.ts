"use client";

import { useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useListMembersQuery } from "@/lib/crm/api";
import type { PlatformMember } from "@/lib/crm/types";

/**
 * The organization's members — for owner pickers and for showing who owns a
 * record. Any CRM role reads their names (`GET /members/`); emails come back
 * only for callers who may list the organization's users. The community
 * organization answers from the sample.
 */
export function useMembers(tenantKey: string, options?: { skip?: boolean; query?: string }) {
  const { data, isLoading, isError } = useListMembersQuery(
    { query: options?.query },
    { skip: !tenantKey || options?.skip },
  );
  const members = useMemo<PlatformMember[]>(() => data?.results ?? [], [data]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  return { members, byId, isLoading, isError };
}

/** A member's display name, or a translated placeholder. */
export function useMemberLabel() {
  const t = useTranslations("shell.members");
  return useCallback(
    (member?: PlatformMember | null, fallbackId?: number | null) => {
      if (member) {
        return (
          member.name || member.username || member.email || t("user", { id: String(member.id) })
        );
      }
      if (fallbackId) return t("userId", { id: String(fallbackId) });
      return t("unassigned");
    },
    [t],
  );
}
