import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { TopBar } from "@/components/crm/top-bar";
import { renderWithProviders, router } from "../../utils/render";

const seen = vi.hoisted(() => ({
  bell: null as null | Record<string, unknown>,
  badge: null as null | Record<string, unknown>,
  sidebar: { toggleSidebar: vi.fn<() => void>(), isMobile: false },
}));

vi.mock("@iblai/iblai-js/web-containers", async (importOriginal) => {
  const { useState } = await import("react");
  return {
    ...(await importOriginal<object>()),
    // The SDK's bell: a click opens its menu, and View all leaves it open.
    NotificationDropdown: (props: { onViewNotifications?: (id?: string) => void }) => {
      seen.bell = props;
      const [open, setOpen] = useState(false);
      return open ? (
        <button onClick={() => props.onViewNotifications?.()}>View all</button>
      ) : (
        <button onClick={() => setOpen(true)}>bell</button>
      );
    },
  };
});
vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSidebar: () => seen.sidebar,
}));
vi.mock("@/components/crm/user-menu", () => ({ UserMenu: () => <button>profile</button> }));
vi.mock("@/components/house/credit-badge", () => ({
  CreditBadge: (props: Record<string, unknown>) => {
    seen.badge = props;
    return null;
  },
}));

function show({ admin = true, user = "ann" } = {}) {
  localStorage.setItem("tenants", JSON.stringify([{ key: "acme", is_admin: admin }]));
  if (user) localStorage.setItem("userData", JSON.stringify({ user_nicename: user }));
  return renderWithProviders(
    <AdminModeProvider isAdmin={admin} tenantKey="acme">
      <TopBar />
    </AdminModeProvider>,
    { path: "/platform/acme/people", params: { tenantKey: "acme" } },
  );
}

beforeEach(() => {
  Object.assign(seen, { bell: null, badge: null });
  seen.sidebar = { toggleSidebar: vi.fn<() => void>(), isMobile: false };
});

describe("TopBar", () => {
  it("leaves the toggle to the sidebar's own on a desktop, and shows the breadcrumb, the Admin switch, the bell and the profile, in order (nav-18)", () => {
    show();
    expect(screen.queryByRole("button", { name: "Toggle sidebar" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toContain("People");
    const order = ["Admin mode", "bell", "profile"].map((name) =>
      screen.getByRole(name === "Admin mode" ? "switch" : "button", { name }),
    );
    for (let i = 1; i < order.length; i++)
      expect(order[i - 1].compareDocumentPosition(order[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("opens a notification, or the inbox, from the bell", () => {
    show();
    expect(seen.bell).toMatchObject({ org: "acme", userId: "ann", isAdmin: true });
    const open = (seen.bell as Record<string, unknown>).onViewNotifications as (
      id?: string,
    ) => void;
    act(() => open("n1"));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/notifications/n1");
    act(() => open());
    expect(router.push).toHaveBeenLastCalledWith("/platform/acme/notifications/");
  });

  it("closes the bell's menu once View all has gone to the inbox, which the SDK leaves open", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "bell" }));
    await userEvent.click(screen.getByRole("button", { name: "View all" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/notifications/");
    expect(screen.getByRole("button", { name: "bell" })).toBeDefined();
  });

  it("shows the credit badge's admin view only to an admin in Admin mode", async () => {
    show();
    expect(seen.badge).toMatchObject({ org: "acme", isLiveAdmin: true });
    await userEvent.click(screen.getByRole("switch", { name: "Admin mode" }));
    expect(seen.badge).toMatchObject({ isLiveAdmin: false });
  });

  it("gives the bell a member's view in User mode, as the Notifications page does (FR-096)", async () => {
    show();
    expect(seen.bell).toMatchObject({ isAdmin: true });
    await userEvent.click(screen.getByRole("switch", { name: "Admin mode" }));
    expect(seen.bell).toMatchObject({ isAdmin: false });
  });

  it("gives a member the member's bell", () => {
    show({ admin: false });
    expect(seen.bell).toMatchObject({ org: "acme", userId: "ann", isAdmin: false });
  });

  it("has no bell before the user is known, and a toggle on a phone that opens the sheet", async () => {
    seen.sidebar.isMobile = true;
    show({ admin: false, user: "" });
    expect(seen.bell).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(seen.sidebar.toggleSidebar).toHaveBeenCalledOnce();
  });
});
