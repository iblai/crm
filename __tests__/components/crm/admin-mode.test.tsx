import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider, useAdminMode, useCanManageCrm } from "@/components/crm/admin-mode";
import { renderWithProviders } from "../../utils/render";

const rbac = vi.hoisted(() => ({ permissions: {} as object, loaded: true }));

vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  selectRbacPermissions: () => rbac.permissions,
}));

vi.mock("@/providers/iblai-providers", () => ({ usePermissionsLoaded: () => rbac.loaded }));

/** The CRM Manager flag, as the SDK's RBAC map holds it. */
const manager = (key: string) => ({ [`/platforms/${key}/`]: { can_write_crm_pipelines: true } });

/** A page reading the mode and Settings access, with a button that flips the mode. */
function Probe() {
  const { adminMode, setAdminMode } = useAdminMode();
  const canManage = useCanManageCrm();
  return (
    <button onClick={() => setAdminMode(!adminMode)}>
      {`${adminMode ? "Admin" : "User"} mode${canManage === undefined ? ", waiting" : canManage ? ", manages the CRM" : ""}`}
    </button>
  );
}

const show = (isAdmin: boolean, tenantKey = "acme") =>
  renderWithProviders(
    <AdminModeProvider isAdmin={isAdmin} tenantKey={tenantKey}>
      <Probe />
    </AdminModeProvider>,
    { params: { tenantKey } },
  );

const seen = () => screen.getByRole("button").textContent;
const flip = () => userEvent.click(screen.getByRole("button"));

beforeEach(() => {
  rbac.permissions = {};
  rbac.loaded = true;
});

describe("AdminModeProvider", () => {
  it("opens an admin in Admin mode", () => {
    show(true);
    expect(seen()).toBe("Admin mode, manages the CRM");
  });

  it("remembers User mode per platform, without leaking it to another", () => {
    localStorage.setItem("crm:user-mode:acme", "1");
    const acme = show(true, "acme");
    expect(seen()).toBe("User mode");
    acme.unmount();
    show(true, "globex");
    expect(seen()).toBe("Admin mode, manages the CRM");
  });

  it("writes User mode down when switching to it, and erases it switching back", async () => {
    show(true);
    await flip();
    expect(seen()).toBe("User mode");
    expect(localStorage.getItem("crm:user-mode:acme")).toBe("1");
    await flip();
    expect(seen()).toBe("Admin mode, manages the CRM");
    expect(localStorage.getItem("crm:user-mode:acme")).toBeNull();
  });

  it("never puts a member in Admin mode", async () => {
    show(false);
    expect(seen()).toBe("User mode");
    await flip();
    expect(seen()).toBe("User mode");
  });

  it("is a member's view with a switch that does nothing outside a provider", async () => {
    renderWithProviders(<Probe />, { params: { tenantKey: "acme" } });
    await flip();
    expect(seen()).toBe("User mode");
  });
});

describe("useCanManageCrm", () => {
  it("lets an admin manage the CRM in Admin mode only, whatever flags they hold", async () => {
    rbac.permissions = manager("acme");
    show(true);
    expect(seen()).toBe("Admin mode, manages the CRM");
    await flip();
    expect(seen()).toBe("User mode");
  });

  it("lets a member holding the CRM Manager flag here manage it", () => {
    rbac.permissions = manager("acme");
    show(false);
    expect(seen()).toBe("User mode, manages the CRM");
  });

  it("waits for a member's permissions, which the SDK loads after rendering; not an admin's", () => {
    rbac.loaded = false;
    rbac.permissions = manager("acme");
    const member = show(false);
    expect(seen()).toBe("User mode, waiting");
    member.unmount();
    show(true);
    expect(seen()).toBe("Admin mode, manages the CRM");
  });

  it("keeps out a member who manages only another platform's CRM", () => {
    rbac.permissions = manager("globex");
    show(false);
    expect(seen()).toBe("User mode");
  });
});
