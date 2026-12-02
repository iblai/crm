import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { AboutTab } from "@/components/crm/settings/about-tab";
import { CRM, renderWithProviders } from "../../../utils/render";

const openTab = vi.hoisted(() => vi.fn<(tab: string) => void>());
vi.mock("@/components/crm/account-sheet", () => ({
  useAccountSheet: () => ({ openTab, openInvite: () => {} }),
}));

const show = (isAdmin: boolean) =>
  renderWithProviders(
    <AdminModeProvider isAdmin={isAdmin} tenantKey="acme">
      <AboutTab />
    </AdminModeProvider>,
    { path: "/platform/acme/settings", params: { tenantKey: "acme" }, search: "tab=about" },
  );

const value = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("tenants", JSON.stringify([{ key: "acme", name: "Acme Corp" }]));
});

describe("AboutTab", () => {
  it("names the platform, its key and the API the CRM talks to", () => {
    show(false);
    expect(value("Name")).toBe("Acme Corp");
    expect(value("Platform key")).toBe("acme");
    expect(value("API base")).toBe(`${CRM}/`);
    // Links, announced as links: they leave for another site.
    expect(
      screen.getByRole("link", { name: "Open the ibl.ai documentation" }).getAttribute("href"),
    ).toBe("https://ibl.ai/docs");
    expect(screen.getByRole("link", { name: "Open ibl.ai support" }).getAttribute("href")).toBe(
      "https://ibl.ai/support",
    );
  });

  it("names the four CRM roles from the catalog, each with its mandate", () => {
    show(false);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[0].textContent)).toEqual([
      "CRM Viewer",
      "CRM User",
      "CRM Manager",
      "CRM Inviter",
    ]);
    expect(
      within(rows[3]).getByText("Reads people and sends invitations — nothing else."),
    ).toBeDefined();
  });

  it("offers Manage roles to an admin in Admin mode only", async () => {
    const user = userEvent.setup();
    const { unmount } = show(false);
    expect(screen.queryByRole("button", { name: "Manage roles" })).toBeNull();
    unmount();

    localStorage.setItem("crm:user-mode:acme", "1");
    const asUser = show(true);
    expect(screen.queryByRole("button", { name: "Manage roles" })).toBeNull();
    asUser.unmount();

    localStorage.removeItem("crm:user-mode:acme");
    show(true);
    await user.click(screen.getByRole("button", { name: "Manage roles" }));
    expect(openTab).toHaveBeenCalledWith("management");
  });
});
