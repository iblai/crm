import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { UserMenu } from "@/components/crm/user-menu";
import { renderWithProviders, router } from "../../utils/render";

/** The props the SDK's dropdown was last given. */
const dropdown = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
const auth = vi.hoisted(() => ({
  handleLogout: vi.fn<() => void>(),
  openOrganizationChooser: vi.fn<(key: string) => void>(),
}));

vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  UserProfileDropdown: (props: Record<string, unknown>) => {
    dropdown.props = props;
    return <button>profile</button>;
  },
}));
vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantMetadata: () => ({ metadata: {}, metadataLoaded: true }),
}));
vi.mock("@/lib/iblai/auth-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...auth,
}));

const show = (isAdmin: boolean) =>
  renderWithProviders(
    <AdminModeProvider isAdmin={isAdmin} tenantKey="acme">
      <UserMenu />
    </AdminModeProvider>,
    { path: "/platform/acme", params: { tenantKey: "acme" } },
  );

const call = (name: string, ...args: unknown[]) =>
  (dropdown.props[name] as (...a: unknown[]) => void)(...args);

beforeEach(() => {
  localStorage.setItem(
    "tenants",
    JSON.stringify([
      { key: "acme", is_admin: true, platform_name: "Acme" },
      { key: "a1b2c3d4e5f6", is_admin: false },
    ]),
  );
});

describe("UserMenu", () => {
  it("offers Account to an admin in Admin mode", () => {
    show(true);
    expect(dropdown.props.showAccountTab).toBe(true);
    expect(dropdown.props.userIsAdmin).toBe(true);
  });

  it("gives an admin in User mode the member's menu, with no Account (nav-17)", () => {
    localStorage.setItem("crm:user-mode:acme", "1");
    show(true);
    expect(dropdown.props.showAccountTab).toBe(false);
    expect(dropdown.props.userIsAdmin).toBe(false);
  });

  it("names an unnamed platform for the switcher, which shows with two platforms", () => {
    show(false);
    const names = (dropdown.props.userTenants as { platform_name?: string }[]).map(
      (t) => t.platform_name,
    );
    expect(names[0]).toBe("Acme");
    expect(names[1]).toMatch(/^Platform /);
    expect(dropdown.props.showTenantSwitcher).toBe(true);
    expect(dropdown.props.showAccountTab).toBe(false);
  });

  it("stores an updated platform, the current one too, and refreshes", () => {
    show(true);
    call("onTenantUpdate", { key: "acme", platform_name: "Acme Inc" });
    expect(JSON.parse(localStorage.getItem("tenants")!)[0].platform_name).toBe("Acme Inc");
    expect(JSON.parse(localStorage.getItem("current_tenant")!).platform_name).toBe("Acme Inc");
    localStorage.setItem("tenants", "{broken");
    call("onTenantUpdate", { key: "acme" });
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("signs out, opens the organization chooser, and opens only web help links", async () => {
    show(true);
    await userEvent.click(screen.getByRole("button", { name: "profile" }));
    call("onLogout");
    call("onAccountDeleted");
    expect(auth.handleLogout).toHaveBeenCalledTimes(2);
    call("onOrganizationsClick");
    expect(auth.openOrganizationChooser).toHaveBeenCalledWith("acme");
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    call("onHelpClick", "mailto:help@example.com");
    call("onHelpClick", "https://help.example");
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("https://help.example", "_blank", "noopener");
  });
});
