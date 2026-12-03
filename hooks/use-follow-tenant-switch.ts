"use client";

import { useEffect } from "react";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { tenantHref } from "@/lib/iblai/tenant";

/** Another tab stored another platform's session: follow it to that platform's Home (FR-014). */
export function useFollowTenantSwitch(routeTenant: string) {
  useEffect(() => {
    if (!routeTenant) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LOCAL_STORAGE_KEYS.TENANT || !event.newValue) return;
      if (event.newValue === routeTenant) return;
      window.location.assign(tenantHref(event.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [routeTenant]);
}
