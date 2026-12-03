import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { WriteAccessProvider, useCanWrite } from "@/components/crm/write-access";
import { renderWithProviders } from "../../utils/render";

const rbac = vi.hoisted(() => ({ permissions: {} as object, loaded: true }));

vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  selectRbacPermissions: () => rbac.permissions,
}));

vi.mock("@/providers/iblai-providers", () => ({ usePermissionsLoaded: () => rbac.loaded }));

/** What a page would offer: one word per change the role allows. */
function Probe() {
  const can = [useCanWrite("persons"), useCanWrite("deals"), useCanWrite("invite")];
  const offers = ["persons", "deals", "invite"].filter((_, i) => can[i]);
  return <p>{offers.join(" ") || "read only"}</p>;
}

const show = (isAdmin: boolean) =>
  renderWithProviders(
    <AdminModeProvider isAdmin={isAdmin} tenantKey="acme">
      <WriteAccessProvider>
        <Probe />
      </WriteAccessProvider>
    </AdminModeProvider>,
    { path: "/platform/acme/people", params: { tenantKey: "acme" } },
  );

beforeEach(() => {
  rbac.permissions = {};
  rbac.loaded = true;
});

describe("WriteAccessProvider", () => {
  it("offers a member only what the platform's flags allow", () => {
    rbac.permissions = {
      "/platforms/acme/": { can_write_crm_persons: true, can_write_crm_deals: false },
    };
    show(false);
    expect(screen.getByText("persons")).toBeDefined();
  });

  it("offers a CRM Viewer nothing", () => {
    rbac.permissions = { "/platforms/acme/": { can_view_crm_persons: true } };
    show(false);
    expect(screen.getByText("read only")).toBeDefined();
  });

  it("offers a member nothing until their flags arrive", () => {
    rbac.permissions = { "/platforms/acme/": { can_write_crm_persons: true } };
    rbac.loaded = false;
    show(false);
    expect(screen.getByText("read only")).toBeDefined();
  });

  it("offers an admin, and the community platform's visitor, everything at once", () => {
    rbac.loaded = false;
    show(true);
    expect(screen.getByText("persons deals invite")).toBeDefined();
  });

  it("offers nothing outside a provider", () => {
    render(<Probe />);
    expect(screen.getByText("read only")).toBeDefined();
  });
});
