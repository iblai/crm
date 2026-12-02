"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/loading-screen";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { ownOrg } from "@/lib/iblai/house-journeys";
import { readStoredTenantKey, readTenants, tenantHref } from "@/lib/iblai/tenant";

/**
 * The app root opens the user's platform (FR-013), keeping the query and hash:
 * the remembered one while they still belong to it and it is not the
 * community one, else their first other platform, else the community one.
 * With no platforms stored the SDK signs in again, without a platform.
 */
export function TenantRedirect() {
  const router = useRouter();
  const tenants = readTenants();
  const target = tenants.length ? ownOrg(readStoredTenantKey(), tenants) : null;

  useEffect(() => {
    if (target) {
      router.replace(`${tenantHref(target)}${window.location.search}${window.location.hash}`);
    } else {
      void redirectToAuthSpa(undefined, undefined, true);
    }
  }, [target, router]);

  return <LoadingScreen />;
}
