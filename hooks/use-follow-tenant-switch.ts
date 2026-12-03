"use client";

import { useEffect } from "react";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { tenantHref } from "@/lib/iblai/tenant";

/** Another tab finished signing in on another platform: follow it to that platform's Home (FR-014). */
export function useFollowTenantSwitch(routeTenant: string) {
  useEffect(() => {
    if (!routeTenant) return;
    // The new token marks a finished sign-in; `tenant` alone is written when a switch only starts.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LOCAL_STORAGE_KEYS.DM_TOKEN || !event.newValue) return;
      const tenant = localStorage.getItem(LOCAL_STORAGE_KEYS.TENANT);
      if (tenant && tenant !== routeTenant) window.location.assign(tenantHref(tenant));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [routeTenant]);
}
