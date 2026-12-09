import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAD_FINDER_SETUP_TRIED, useLeadFinderSetup } from "@/hooks/use-lead-finder-setup";
import { useLeadFinder } from "@/hooks/use-lead-finder";
import { setUpLeadFinder } from "@/lib/crm/lead-finder-setup";
import config from "@/lib/iblai/config";

const route = vi.hoisted(() => ({ tenantKey: "acme" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ tenantKey: route.tenantKey }),
  usePathname: () => `/platform/${route.tenantKey}`,
}));
vi.mock("@/lib/crm/lead-finder-setup", () => ({
  setUpLeadFinder:
    vi.fn<(args: { org: string; username: string; token: string }) => Promise<string>>(),
}));
const setUp = vi.mocked(setUpLeadFinder);

const ACME = {
  key: "acme",
  org: "acme",
  platform_name: "Acme",
  is_admin: true,
  metadata: { x: 1 },
};
const GLOBEX = { key: "globex", org: "globex", platform_name: "Globex", is_admin: true };

function signedIn(tenants: object[], current: object | null = tenants[0]) {
  localStorage.setItem("userData", JSON.stringify({ user_nicename: "ada" }));
  localStorage.setItem("dm_token", "the-token");
  localStorage.setItem("tenants", JSON.stringify(tenants));
  if (current) localStorage.setItem("current_tenant", JSON.stringify(current));
}
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? "null");
let on: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setUp.mockReset();
  route.tenantKey = "acme";
  on = vi.spyOn(config, "leadFinderSetup").mockReturnValue(true);
});
afterEach(() => on.mockRestore());

describe("useLeadFinderSetup", () => {
  it("gives an admin's platform its Lead finder once, and Find leads shows without a reload", async () => {
    setUp.mockResolvedValue("new-finder");
    signedIn([ACME, GLOBEX]);
    const { result, rerender } = renderHook(() => {
      useLeadFinderSetup();
      return useLeadFinder();
    });
    expect(setUp).toHaveBeenCalledWith({ org: "acme", username: "ada", token: "the-token" });
    await waitFor(() => expect(result.current).toBe("new-finder"));
    rerender();
    expect(setUp).toHaveBeenCalledTimes(1);
    expect(stored("tenants")).toEqual([
      { ...ACME, metadata: { x: 1, crm_lead_finder_agent: "new-finder" } },
      GLOBEX,
    ]);
    expect(stored("current_tenant").metadata).toEqual({
      x: 1,
      crm_lead_finder_agent: "new-finder",
    });
    expect(sessionStorage.getItem(`${LEAD_FINDER_SETUP_TRIED}:acme`)).toBe("1");
  });

  it("keeps another current platform and an empty list as they are", async () => {
    setUp.mockResolvedValue("f");
    signedIn([ACME], GLOBEX);
    renderHook(() => useLeadFinderSetup());
    await waitFor(() => expect(stored("tenants")[0].metadata.crm_lead_finder_agent).toBe("f"));
    expect(stored("current_tenant")).toEqual(GLOBEX);
  });

  it("tries once per session: a failure is logged and not retried", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setUp.mockRejectedValue(new Error("403"));
    signedIn([ACME]);
    renderHook(() => useLeadFinderSetup());
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("[lead finder] setup failed:", expect.any(Error)),
    );
    renderHook(() => useLeadFinderSetup());
    expect(setUp).toHaveBeenCalledTimes(1);
    expect(stored("tenants")).toEqual([ACME]);
    warn.mockRestore();
  });

  it("does nothing when the deployment does not ask, for a member, on the sample, or when the platform has one", () => {
    signedIn([ACME]);
    on.mockReturnValue(false);
    renderHook(() => useLeadFinderSetup());
    on.mockReturnValue(true);
    signedIn([{ ...ACME, is_admin: false }]);
    renderHook(() => useLeadFinderSetup());
    signedIn([{ ...ACME, metadata: { crm_lead_finder_agent: "finder" } }]);
    renderHook(() => useLeadFinderSetup());
    route.tenantKey = "main";
    signedIn([{ ...ACME, key: "main", org: "main" }]);
    renderHook(() => useLeadFinderSetup());
    expect(setUp).not.toHaveBeenCalled();
  });

  it("does nothing without a signed-in user, and asks with no token when none is stored", async () => {
    signedIn([ACME]);
    localStorage.removeItem("userData");
    renderHook(() => useLeadFinderSetup());
    expect(setUp).not.toHaveBeenCalled();
    setUp.mockResolvedValue("f");
    signedIn([ACME]);
    localStorage.removeItem("dm_token");
    renderHook(() => useLeadFinderSetup());
    expect(setUp).toHaveBeenCalledWith({ org: "acme", username: "ada", token: "" });
  });
});
