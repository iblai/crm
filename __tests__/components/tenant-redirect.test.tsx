import { describe, expect, it, vi } from "vitest";
import { TenantRedirect } from "@/components/tenant-redirect";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { renderWithProviders, router } from "../utils/render";

vi.mock("@/lib/iblai/auth-utils", () => ({
  redirectToAuthSpa: vi.fn<(...args: unknown[]) => Promise<void>>(),
}));

function session(stored: string, keys: string[]) {
  localStorage.setItem("tenant", stored);
  localStorage.setItem("tenants", JSON.stringify(keys.map((key) => ({ key }))));
}

describe("TenantRedirect", () => {
  it("opens the remembered platform while the user belongs to it, keeping the query", () => {
    session("acme", ["main", "acme"]);
    renderWithProviders(<TenantRedirect />, { search: "a=1" });
    expect(router.replace).toHaveBeenCalledWith("/platform/acme?a=1");
  });

  it("skips a remembered platform the user has left for their first other one", () => {
    session("left", ["main", "globex"]);
    renderWithProviders(<TenantRedirect />);
    expect(router.replace).toHaveBeenCalledWith("/platform/globex");
  });

  it("skips a remembered community platform, and lands on it when it is all they have", () => {
    session("main", ["main", "globex"]);
    renderWithProviders(<TenantRedirect />);
    expect(router.replace).toHaveBeenLastCalledWith("/platform/globex");
    session("left", ["main"]);
    renderWithProviders(<TenantRedirect />);
    expect(router.replace).toHaveBeenLastCalledWith("/platform/main");
  });

  it("signs in again when no platform is stored", () => {
    renderWithProviders(<TenantRedirect />);
    expect(router.replace).not.toHaveBeenCalled();
    expect(redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true);
  });
});
