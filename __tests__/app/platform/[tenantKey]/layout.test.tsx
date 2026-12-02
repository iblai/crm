import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TenantLayout from "@/app/platform/[tenantKey]/layout";
import { useAdminMode } from "@/components/crm/admin-mode";
import config from "@/lib/iblai/config";
import { renderWithProviders } from "../../../utils/render";

type Props = Record<string, unknown> & { children?: ReactNode };

// Each stub shows its name and keeps the props it was last given.
const { seen, stub } = vi.hoisted(() => {
  const seen = new Map<string, Props>();
  const stub = (name: string) =>
    function Stub({ children, ...props }: Props) {
      seen.set(name, props);
      return <div data-testid={name}>{children}</div>;
    };
  return { seen, stub };
});

vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  SidebarProvider: stub("SidebarProvider"),
  SidebarInset: stub("SidebarInset"),
}));
vi.mock("@/components/crm/app-sidebar", () => ({ AppSidebar: stub("AppSidebar") }));
vi.mock("@/components/crm/top-bar", () => ({ TopBar: stub("TopBar") }));
vi.mock("@/components/crm/account-sheet", () => ({
  AccountSheetProvider: stub("AccountSheetProvider"),
}));
vi.mock("@/components/crm/command-palette", () => ({
  CommandPaletteProvider: stub("CommandPaletteProvider"),
}));
vi.mock("@/components/house/first-run-gate", () => ({ FirstRunGate: stub("FirstRunGate") }));
vi.mock("@/components/house/organization-preview", () => ({
  OrganizationPreview: stub("OrganizationPreview"),
}));
vi.mock("@/components/house/sample-notice", () => ({ SampleNotice: stub("SampleNotice") }));
vi.mock("@/components/house/upgrade-modal", () => ({ UpgradeModal: stub("UpgradeModal") }));

/** The page, saying how admin mode sees it. */
function Page() {
  return <p>{useAdminMode().isAdmin ? "page as admin" : "page as member"}</p>;
}

function visit(org: string, tenants: object[], stored = org) {
  localStorage.setItem("tenant", stored);
  localStorage.setItem("tenants", JSON.stringify(tenants));
  return renderWithProviders(
    <TenantLayout>
      <Page />
    </TenantLayout>,
    { path: `/platform/${org}`, params: { tenantKey: org } },
  );
}

beforeEach(() => seen.clear());

afterEach(() => {
  for (const name of ["theme", "sidebar_state"]) document.cookie = `${name}=; path=/; max-age=0`;
});

describe("TenantLayout", () => {
  it("waits on the loading screen until the URL names a platform", () => {
    renderWithProviders(
      <TenantLayout>
        <Page />
      </TenantLayout>,
      { path: "/platform" },
    );
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByText(/^page/)).toBeNull();
  });

  it("previews a platform the user doesn't belong to, without the shell", () => {
    visit("globex", [{ key: "acme" }], "acme");
    expect(screen.getByTestId("OrganizationPreview")).toBeDefined();
    expect(seen.get("OrganizationPreview")).toEqual({ org: "globex", app: config.iblPlatform() });
    expect(screen.queryByTestId("AppSidebar")).toBeNull();
    expect(screen.queryByText(/^page/)).toBeNull();
  });

  it("puts a member's page in the shell's main region, behind the first-run gate", () => {
    visit("acme", [{ key: "acme" }]);
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(within(main).getByTestId("FirstRunGate")).toBeDefined();
    expect(within(main).getByText("page as member")).toBeDefined();
    expect(seen.get("FirstRunGate")).toEqual({
      org: "acme",
      isAdmin: false,
      onboardingPath: "/platform/acme/onboarding",
    });
    expect(seen.get("UpgradeModal")).toEqual({ org: "acme", app: config.iblPlatform() });
    expect(screen.getByTestId("AppSidebar")).toBeDefined();
    expect(screen.getByTestId("TopBar")).toBeDefined();
    expect(screen.queryByTestId("SampleNotice")).toBeNull();
  });

  it("gives an admin admin mode, and tells the first-run gate", () => {
    visit("acme", [{ key: "acme", is_admin: true }]);
    expect(screen.getByText("page as admin")).toBeDefined();
    expect(seen.get("FirstRunGate")).toMatchObject({ isAdmin: true });
  });

  it("shows everyone the community platform's sample as its admin, the SDK their own role", () => {
    const main = config.mainTenantKey();
    visit(main, [{ key: main }]);
    expect(screen.getByTestId("SampleNotice")).toBeDefined();
    expect(screen.getByText("page as admin")).toBeDefined();
    expect(seen.get("FirstRunGate")).toMatchObject({ org: main, isAdmin: false });
  });

  it("runs onboarding outside the shell, full screen, the upgrade dialog still mounted (FR-103)", () => {
    localStorage.setItem("tenant", "acme");
    localStorage.setItem("tenants", JSON.stringify([{ key: "acme", is_admin: true }]));
    renderWithProviders(
      <TenantLayout>
        <p>onboarding</p>
      </TenantLayout>,
      {
        path: "/platform/acme/onboarding/agent-1",
        params: { tenantKey: "acme", agentId: ["agent-1"] },
      },
    );
    expect(screen.getByText("onboarding")).toBeDefined();
    for (const part of ["SidebarProvider", "AppSidebar", "TopBar", "FirstRunGate", "SampleNotice"])
      expect(screen.queryByTestId(part)).toBeNull();
    expect(screen.queryByRole("main")).toBeNull();
    expect(seen.get("UpgradeModal")).toEqual({ org: "acme", app: config.iblPlatform() });
  });

  it("opens the sidebar as the SDK's cookie left it, and open when it says nothing", () => {
    visit("acme", [{ key: "acme" }]);
    expect(seen.get("SidebarProvider")).toMatchObject({ defaultOpen: true });
    document.cookie = "theme=dark; path=/";
    document.cookie = "sidebar_state=false; path=/";
    visit("acme", [{ key: "acme" }]);
    expect(seen.get("SidebarProvider")).toMatchObject({ defaultOpen: false });
  });
});
