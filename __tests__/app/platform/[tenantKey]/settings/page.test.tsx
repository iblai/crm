import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { use } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/platform/[tenantKey]/settings/page";
import { renderWithProviders, router } from "../../../../utils/render";

const gate = vi.hoisted(() => ({
  canManage: true as boolean | undefined,
  loading: null as Promise<void> | null,
}));

vi.mock("@/components/crm/admin-mode", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCanManageCrm: () => gate.canManage,
}));

// The tabs load their own data; here each only says it is open.
vi.mock("@/components/crm/settings/pipelines-tab", () => ({
  PipelinesTab: () => {
    if (gate.loading) use(gate.loading);
    return <p>pipelines tab</p>;
  },
}));
vi.mock("@/components/crm/settings/lead-sources-tab", () => ({
  LeadSourcesTab: () => <p>lead sources tab</p>,
}));
vi.mock("@/components/crm/settings/about-tab", () => ({ AboutTab: () => <p>about tab</p> }));

const message = vi.spyOn(toast, "message");

const show = (search = "") =>
  renderWithProviders(<SettingsPage />, {
    path: "/platform/acme/settings",
    params: { tenantKey: "acme" },
    search,
  });

const openTab = () => screen.getByRole("tab", { selected: true }).textContent?.trim();

beforeEach(() => Object.assign(gate, { canManage: true, loading: null }));

describe("SettingsPage", () => {
  it("sends anyone who can't manage the CRM home, saying why", () => {
    gate.canManage = false;
    const { container } = show();
    expect(container.innerHTML).toBe("");
    expect(message).toHaveBeenCalledWith("Settings is for admins in Admin mode and CRM Managers.", {
      id: "settings-not-allowed",
    });
    expect(router.replace).toHaveBeenCalledWith("/platform/acme");
  });

  it("opens on Pipelines for an admin in Admin mode or a CRM Manager", () => {
    show();
    expect(screen.getByRole("heading", { name: "Settings" })).toBeDefined();
    expect(screen.getByText("Pipelines, stages and lead sources of this platform")).toBeDefined();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
      "Pipelines",
      "Lead sources",
      "About",
    ]);
    expect(openTab()).toBe("Pipelines");
    expect(screen.getByText("pipelines tab")).toBeDefined();
    expect(message).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it.each([
    ["tab=sources", "Lead sources", "lead sources tab"],
    ["tab=about", "About", "about tab"],
    ["tab=billing", "Pipelines", "pipelines tab"],
  ])("opens the tab ?%s names, Pipelines for one it doesn't know", (search, tab, content) => {
    show(search);
    expect(openTab()).toBe(tab);
    expect(screen.getByText(content)).toBeDefined();
  });

  it("keeps the chosen tab in the address, with no query for Pipelines", async () => {
    const user = userEvent.setup();
    show("tab=about");
    await user.click(screen.getByRole("tab", { name: "Lead sources" }));
    expect(router.replace).toHaveBeenLastCalledWith("/platform/acme/settings?tab=sources");
    await user.click(screen.getByRole("tab", { name: "Pipelines" }));
    expect(router.replace).toHaveBeenLastCalledWith("/platform/acme/settings");
  });

  it("waits on the spinner while a member's permissions are on their way, then opens", () => {
    gate.canManage = undefined;
    const { rerender } = show();
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(message).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    gate.canManage = true;
    rerender(<SettingsPage />);
    expect(openTab()).toBe("Pipelines");
  });

  it("sends an admin who switches to User mode on the page home", () => {
    const { rerender } = show();
    gate.canManage = false;
    rerender(<SettingsPage />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(message).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/platform/acme");
  });

  it("shows the header over the spinner alone while a tab is still loading", async () => {
    let done = () => {};
    gate.loading = new Promise<void>((resolve) => (done = resolve));
    await act(async () => {
      show();
    });
    expect(screen.getByRole("heading", { name: "Settings" })).toBeDefined();
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("tab")).toBeNull();
    await act(async () => done());
    expect(openTab()).toBe("Pipelines");
    expect(screen.getByText("pipelines tab")).toBeDefined();
  });
});
