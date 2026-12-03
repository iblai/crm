import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Users } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { NavRow } from "@/components/crm/nav-row";
import { renderWithProviders } from "../../utils/render";

const navigated = vi.fn<() => void>();

const show = (path: string, { collapsed = false, exact = false } = {}) =>
  renderWithProviders(
    <NavRow
      collapsed={collapsed}
      icon={Users}
      label="People"
      href="/platform/acme/people"
      exact={exact}
      onAfterNav={navigated}
    />,
    { path, params: { tenantKey: "acme" } },
  );

describe("NavRow", () => {
  it("is a link to its page, marked current under it (nav-20)", async () => {
    show("/platform/acme/people/p-1");
    const row = screen.getByRole("link", { name: "People" });
    expect(row.getAttribute("href")).toBe("/platform/acme/people");
    expect(row.getAttribute("aria-current")).toBe("page");
    await userEvent.click(row);
    expect(navigated).toHaveBeenCalledTimes(1);
  });

  it("is current only on its own page when exact", () => {
    show("/platform/acme/people/p-1", { exact: true });
    expect(screen.getByRole("link", { name: "People" }).getAttribute("aria-current")).toBeNull();
  });

  it("is an icon link on the rail", () => {
    show("/platform/acme/people/", { collapsed: true, exact: true });
    const row = screen.getByRole("link", { name: "People" });
    expect(row.getAttribute("href")).toBe("/platform/acme/people");
    expect(row.getAttribute("aria-current")).toBe("page");
    expect(row.textContent).toBe("");
  });
});
