"use client";

import { useParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { NotificationDisplay } from "@iblai/iblai-js/web-containers";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { PageHeader } from "@/components/crm/page-header";
import { useSession } from "@/hooks/use-session";

export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const params = useParams<{ id?: string[] }>();
  const notificationId = params?.id?.[0];
  const { tenantKey, username } = useSession();
  const { isAdmin, adminMode } = useAdminMode();
  const permissions = useSelector(selectRbacPermissions);

  return (
    <>
      <PageHeader icon={<Bell />} title={t("title")} description={t("description")} />
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Alerts and sending follow the platform's flags; an admin in User mode gets neither.
            Remounts on a mode switch, so an open Alerts panel cannot outlive its tab. */}
        <NotificationDisplay
          key={String(adminMode)}
          org={tenantKey}
          userId={username}
          // `isAdmin` only moves an admin with an empty inbox to Alerts; the inbox opens first (FR-096).
          isAdmin={false}
          enableRbac
          rbacPermissions={isAdmin && !adminMode ? {} : permissions}
          selectedNotificationId={notificationId}
          className="min-h-0 flex-1"
        />
      </div>
    </>
  );
}
