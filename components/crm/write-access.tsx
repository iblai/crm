"use client";

import type { ReactNode } from "react";
import { useSelector } from "react-redux";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useSession } from "@/hooks/use-session";
import { WriteAccess } from "@/components/crm/write-access-context";
import { canWriteCrm, type CrmWrite } from "@/lib/crm/permissions";
import { usePermissionsLoaded } from "@/providers/iblai-providers";

/**
 * Hides each control the user's role may not use (FR-004). The admin flag covers the community
 * platform, where every control shows; a member's flags are unknown, so nothing writes, until they
 * arrive. The platform still checks every write.
 */
export function WriteAccessProvider({ children }: { children: ReactNode }) {
  const { isAdmin } = useAdminMode();
  const { tenantKey } = useSession();
  const permissions = useSelector(selectRbacPermissions);
  const loaded = usePermissionsLoaded();
  const can = (what: CrmWrite) =>
    (isAdmin || loaded) && canWriteCrm(permissions, tenantKey, what, isAdmin);
  return <WriteAccess.Provider value={can}>{children}</WriteAccess.Provider>;
}

export { WriteAccess, useCanWrite } from "@/components/crm/write-access-context";
