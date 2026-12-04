"use client";

import { useTenantMetadata } from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";

/** The id of this platform's Lead finder agent, from the platform's own metadata; "" when it has none. */
export function useLeadFinder() {
  const { tenantKey } = useSession();
  const { metadata } = useTenantMetadata({ org: tenantKey });
  const agent = (metadata as Record<string, unknown> | null | undefined)?.crm_lead_finder_agent;
  return typeof agent === "string" ? agent : "";
}
