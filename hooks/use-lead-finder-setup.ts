"use client";

import { useEffect } from "react";
import { useCurrentTenant, useUserTenants, type Tenant } from "@iblai/iblai-js/web-utils";
import { useLeadFinder } from "@/hooks/use-lead-finder";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { setUpLeadFinder } from "@/lib/crm/lead-finder-setup";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import config from "@/lib/iblai/config";

/** Set once a session has asked for this platform's Lead finder, so a failure is not retried in a loop. */
export const LEAD_FINDER_SETUP_TRIED = "crm_lead_finder_setup";

/**
 * When the deployment asks for it, an admin's platform with no Lead finder gets one the first
 * time they open the CRM, and Find leads shows without a reload.
 */
export function useLeadFinderSetup() {
  const { tenantKey, username, isAdmin } = useSession();
  const sample = useSampleMode();
  const agent = useLeadFinder();
  const { saveUserTenants } = useUserTenants();
  const { saveCurrentTenant } = useCurrentTenant();
  const wanted =
    config.leadFinderSetup() && isAdmin && !sample && !!tenantKey && !!username && !agent;

  useEffect(() => {
    if (!wanted) return;
    const tried = `${LEAD_FINDER_SETUP_TRIED}:${tenantKey}`;
    if (sessionStorage.getItem(tried)) return;
    sessionStorage.setItem(tried, "1");
    const token = localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN) ?? "";
    setUpLeadFinder({ org: tenantKey, username, token })
      .then((id) => {
        const named = <T extends Tenant | null>(t: T): T =>
          t && t.key === tenantKey
            ? { ...t, metadata: { ...t.metadata, crm_lead_finder_agent: id } }
            : t;
        saveUserTenants((list) => (list ?? []).map(named));
        saveCurrentTenant((current) => named(current));
      })
      .catch((error: unknown) => console.warn("[lead finder] setup failed:", error));
  }, [wanted, tenantKey, username, saveUserTenants, saveCurrentTenant]);
}
