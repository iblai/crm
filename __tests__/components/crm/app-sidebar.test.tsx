import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { AppSidebar } from "@/components/crm/app-sidebar";
import { CRM, renderWithProviders, router } from "../../utils/render";

const seen = vi.hoisted(() => ({
  sidebar: { isMobile: false, setOpenMobile: vi.fn<(open: boolean) => void>() },
  palette: vi.fn<() => void>(),
  account: { openTab: vi.fn<(id: string) => void>(), openInvite: vi.fn<() => void>() },
  metadata: {} as Record<string, unknown>,
}));

type Section = { id: string; render?: (ctx: { collapsed: boolean }) => ReactNode };
vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSidebar: () => seen.sidebar,
  // The SDK's shell: its logo, primary action, sections, and one button per footer action.
  PlatformSidebar: (props: {
    logo: ReactNode;
    primaryAction: { label: string; onClick: () => void };
    sections: Section[];
    footer: { onAction: (id: string) => void };
  }) => (
    <nav>
      {props.logo}
      <button onClick={props.primaryAction.onClick}>{props.primaryAction.label}</button>
      {props.sections.map((s) => (
        <div key={s.id}>{s.render?.({ collapsed: false })}</div>
      ))}
      {["notifications", "invites", "management"].map((id) => (
        <button key={id} onClick={() => props.footer.onAction(id)}>
          {id}
        </button>
      ))}
    </nav>
  ),
}));
vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantMetadata: () => ({ metadata: seen.metadata }),
}));
vi.mock("@/components/crm/account-sheet", () => ({ useAccountSheet: () => seen.account }));
vi.mock("@/components/crm/command-palette", () => ({
  useCommandPalette: () => ({ open: seen.palette }),
}));

function show({ key = "acme", admin = true } = {}) {
  localStorage.setItem("tenants", JSON.stringify([{ key, is_admin: admin }]));
  return renderWithProviders(
    <AdminModeProvider isAdmin={admin} tenantKey={key}>
      <AppSidebar />
    </AdminModeProvider>,
    {
      path: `/platform/${key}`,
      params: { tenantKey: key },
      replies: {
        [`GET ${CRM}/favorites/?page_size=8`]: {
          body: { count: 0, next_page: null, previous_page: null, results: [] },
        },
      },
    },
  );
}
const rows = () => screen.getAllByRole("link").map((row) => row.textContent);

beforeEach(() => {
  seen.metadata = {};
  seen.sidebar.isMobile = false;
});

describe("AppSidebar", () => {
  it("lists the CRM’s pages, with Settings for an admin and no Find leads without its agent", () => {
    show();
    expect(rows()).toEqual([
      "",
      "Home",
      "People",
      "Organizations",
      "Deals",
      "Activities",
      "Tags",
      "Settings",
    ]);
  });

  it("adds Find leads when the platform has a Lead finder agent", () => {
    seen.metadata = { crm_lead_finder_agent: "finder" };
    show();
    expect(screen.getByRole("link", { name: "Find leads" }).getAttribute("href")).toBe(
      "/platform/acme/leads",
    );
  });

  it("adds Find leads on the community platform, which runs on the sample and has no agent", () => {
    show({ key: "main", admin: false });
    expect(screen.getByRole("link", { name: "Find leads" }).getAttribute("href")).toBe(
      "/platform/main/leads",
    );
  });

  it("opens search, the inbox, invites and the account’s tabs", async () => {
    const user = userEvent.setup();
    show();
    for (const name of ["Search", "notifications", "invites", "management"])
      await user.click(screen.getByRole("button", { name }));
    expect(seen.palette).toHaveBeenCalledOnce();
    expect(router.push).toHaveBeenCalledWith("/platform/acme/notifications");
    expect(seen.account.openInvite).toHaveBeenCalledOnce();
    expect(seen.account.openTab).toHaveBeenCalledWith("management");
    expect(seen.sidebar.setOpenMobile).not.toHaveBeenCalled();
  });

  it("closes the sheet first on a phone, and carries the Admin switch there", async () => {
    const user = userEvent.setup();
    seen.sidebar.isMobile = true;
    show();
    expect(screen.getByRole("switch", { name: "Admin mode" })).toBeDefined();
    await user.click(screen.getByRole("button", { name: "notifications" }));
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(seen.sidebar.setOpenMobile).toHaveBeenCalledWith(false);
  });

  it("opens the plan picker from every footer action on the community platform", async () => {
    const user = userEvent.setup();
    const { store } = show({ key: "main", admin: false });
    await user.click(screen.getByRole("button", { name: "management" }));
    expect(seen.account.openTab).not.toHaveBeenCalled();
    expect(JSON.stringify(store.getState())).toContain('"openPricingModal":true');
  });
});
