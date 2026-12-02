import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { AdminModeSwitch } from "@/components/crm/admin-mode-switch";
import { renderWithProviders, router } from "../../utils/render";

const show = (isAdmin: boolean) =>
  renderWithProviders(
    <AdminModeProvider isAdmin={isAdmin} tenantKey="acme">
      <AdminModeSwitch />
    </AdminModeProvider>,
  );

const toggle = () => screen.getByRole("switch", { name: "Admin mode" });

describe("AdminModeSwitch", () => {
  it("shows an admin the switch between User and Admin, on in Admin mode", () => {
    show(true);
    expect(screen.getByText("User")).toBeDefined();
    expect(screen.getByText("Admin")).toBeDefined();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
  });

  it("starts off in a remembered User mode and flips both ways without leaving the page", async () => {
    localStorage.setItem("crm:user-mode:acme", "1");
    show(true);
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(toggle());
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem("crm:user-mode:acme")).toBeNull();
    await userEvent.click(toggle());
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(localStorage.getItem("crm:user-mode:acme")).toBe("1");
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("renders nothing for a member", () => {
    const { container } = show(false);
    expect(container.innerHTML).toBe("");
  });
});
