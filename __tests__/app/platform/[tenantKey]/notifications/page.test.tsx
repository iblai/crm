import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import NotificationsPage from "@/app/platform/[tenantKey]/notifications/[[...id]]/page";
import { renderWithProviders } from "../../../../utils/render";

const seen = vi.hoisted(() => ({ inbox: null as null | Record<string, unknown> }));

vi.mock("@iblai/iblai-js/web-containers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  NotificationDisplay: (props: Record<string, unknown>) => {
    seen.inbox = props;
    return <div>inbox</div>;
  },
}));

function show({
  admin = true,
  userMode = false,
  id,
}: { admin?: boolean; userMode?: boolean; id?: string } = {}) {
  if (userMode) localStorage.setItem("crm:user-mode:acme", "1");
  localStorage.setItem("userData", JSON.stringify({ user_nicename: "ann" }));
  return renderWithProviders(
    <AdminModeProvider isAdmin={admin} tenantKey="acme">
      <NotificationsPage />
    </AdminModeProvider>,
    {
      path: `/platform/acme/notifications${id ? `/${id}` : ""}`,
      params: { tenantKey: "acme", ...(id ? { id: [id] } : {}) },
    },
  );
}

beforeEach(() => {
  seen.inbox = null;
  localStorage.clear();
});

describe("NotificationsPage", () => {
  it("opens an admin's inbox on the Inbox, with the platform's permissions (FR-096)", () => {
    show();
    expect(screen.getByRole("heading", { name: "Notifications" })).toBeDefined();
    expect(seen.inbox).toMatchObject({
      org: "acme",
      userId: "ann",
      isAdmin: false,
      enableRbac: true,
    });
    expect(seen.inbox?.rbacPermissions).not.toBeUndefined();
  });

  it("gives an admin in User mode no send permissions", () => {
    show({ userMode: true });
    expect(seen.inbox).toMatchObject({ isAdmin: false, rbacPermissions: {} });
  });

  it("opens at the notification the address names", () => {
    show({ admin: false, id: "n-7" });
    expect(seen.inbox).toMatchObject({ isAdmin: false, selectedNotificationId: "n-7" });
  });
});
