import { act, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import config from "@/lib/iblai/config";
import { handleTenantSwitch, redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import {
  IblaiProviders,
  muteSessionTokens,
  usePermissionsLoaded,
} from "@/providers/iblai-providers";
import { iblaiStore } from "@/store/iblai-store";
import { renderWithProviders, router } from "../utils/render";

type Props = Record<string, unknown> & { children?: ReactNode };

const sdk = vi.hoisted(() => ({
  auth: {} as Record<string, unknown>,
  tenant: {} as Record<string, unknown>,
  permissions: {} as object,
  switching: false,
  initializeDataLayer: vi.fn<(...args: unknown[]) => unknown>(),
  fetchTenants: vi.fn<(...args: unknown[]) => unknown>(),
  clearCurrentTenantCookie: vi.fn<(...args: unknown[]) => unknown>(),
}));

vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AuthProvider: ({ children, ...props }: Props) => {
    sdk.auth = props;
    return children;
  },
  TenantProvider: ({ children, ...props }: Props) => {
    sdk.tenant = props;
    return children;
  },
  useTenantSwitchSync: () => {},
  refreshTenantSwitchLock: () => {},
  isTenantSwitchInProgress: () => sdk.switching,
  clearCurrentTenantCookie: sdk.clearCurrentTenantCookie,
  deleteCookieOnAllDomains: () => {},
  selectRbacPermissions: () => sdk.permissions,
  updateRbacPermissions: (payload: object) => ({ type: "test/rbac", payload }),
}));

vi.mock("@iblai/iblai-js/data-layer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  initializeDataLayer: (...args: unknown[]) => sdk.initializeDataLayer(...args),
  useLazyGetUserTenantsQuery: () => [sdk.fetchTenants],
}));

vi.mock("@/lib/iblai/auth-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  redirectToAuthSpa: vi.fn<(...args: unknown[]) => unknown>(),
  handleTenantSwitch: vi.fn<(...args: unknown[]) => unknown>(),
}));

vi.mock("@/lib/iblai/auth-redirect", () => ({ createOrganizationUrl: () => "#register" }));

// Whether a refusal came from a session that ended (lib/iblai/session-check.ts): it held, by default.
const check = vi.hoisted(() => ({
  signInIfSessionEnded: vi.fn<() => Promise<boolean>>(async () => false),
}));
vi.mock("@/lib/iblai/session-check", () => check);

const call = (props: Record<string, unknown>, name: string, ...args: unknown[]) =>
  (props[name] as (...a: unknown[]) => unknown)(...args);

function seed(stored: string, tenants: object[]) {
  localStorage.setItem("tenant", stored);
  localStorage.setItem("tenants", JSON.stringify(tenants));
  localStorage.setItem("userData", JSON.stringify({ user_nicename: "ann" }));
}

const show = (path: string, tenantKey?: string) =>
  renderWithProviders(
    <IblaiProviders>
      <p>page</p>
    </IblaiProviders>,
    { path, params: tenantKey ? { tenantKey } : {} },
  );

beforeEach(() => {
  sessionStorage.clear();
  Object.assign(sdk, { auth: {}, tenant: {}, permissions: {}, switching: false });
});

describe("IblaiProviders", () => {
  it("starts the data layer, then renders the page inside the SDK's providers", () => {
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    expect(screen.getByText("page")).toBeDefined();
    expect(sdk.initializeDataLayer).toHaveBeenCalledWith(
      config.dmUrl(),
      config.lmsUrl(),
      config.legacyLmsUrl(),
      expect.anything(),
      expect.any(Object),
      undefined,
      undefined,
      { edxProxy: true },
    );
    expect(sdk.auth).toMatchObject({ skip: false, username: "ann", enableStorageSync: false });
    expect(sdk.tenant).toMatchObject({
      skip: false,
      currentTenant: "acme",
      requestedTenant: "acme",
      // The URL names the platform: no custom-domain lookup gates the page.
      skipCustomDomainCheck: true,
    });
    const handlers = sdk.initializeDataLayer.mock.calls[0][4] as Record<string, unknown>;
    call(handlers, "401");
    expect(redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true);
    // The DM answers a dead token 403 on most views.
    call(handlers, "403");
    expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1);
  });

  it("still renders when the data layer fails to start, saying so", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    sdk.initializeDataLayer.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    expect(screen.getByText("page")).toBeDefined();
    expect(error).toHaveBeenCalledWith("[ibl.ai] initializeDataLayer failed:", expect.any(Error));
    error.mockRestore();
  });

  it("lets the public routes through without sign-in, and /version is not one", () => {
    show("/join");
    expect(sdk.auth.skip).toBe(true);
    expect(sdk.tenant.skip).toBe(true);
    expect(screen.getByText("page")).toBeDefined();
    show("/version");
    expect(sdk.auth.skip).toBe(false);
  });

  it("previews a route platform the user doesn't belong to, on their own underneath", () => {
    seed("acme", [{ key: "acme" }]);
    show("/platform/globex", "globex");
    expect(sdk.tenant.requestedTenant).toBe("acme");
    expect(screen.getByText("page")).toBeDefined();
  });

  it("asks for the user's platforms when none are stored, and keeps them", async () => {
    localStorage.setItem("userData", JSON.stringify({ user_nicename: "ann" }));
    const list = [{ key: "acme", is_admin: true }];
    sdk.fetchTenants.mockReturnValue({ unwrap: () => Promise.resolve(list) });
    show("/platform/acme", "acme");
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(await screen.findByText("page")).toBeDefined();
    expect(JSON.parse(localStorage.getItem("tenants") ?? "")).toEqual(list);
  });

  it("enters the route platform when the platforms can't be fetched", async () => {
    localStorage.setItem("userData", JSON.stringify({ user_nicename: "ann" }));
    sdk.fetchTenants.mockReturnValue({ unwrap: () => Promise.reject(new Error("offline")) });
    show("/platform/acme", "acme");
    expect(await screen.findByText("page")).toBeDefined();
    expect(sdk.tenant.requestedTenant).toBe("acme");
  });

  it("stores what the SDK hands back, and routes its redirects through the app's helpers", async () => {
    const dispatch = vi.spyOn(iblaiStore, "dispatch");
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    call(sdk.tenant, "saveCurrentTenant", { key: "globex" });
    expect(localStorage.getItem("current_tenant")).toBe('{"key":"globex"}');
    expect(localStorage.getItem("tenant")).toBe("globex");
    call(sdk.tenant, "saveUserTenants", [{ key: "globex" }]);
    expect(localStorage.getItem("tenants")).toBe('[{"key":"globex"}]');
    call(sdk.tenant, "saveVisitingTenant", { key: "initech" });
    expect(localStorage.getItem("visiting_tenant")).toBe('{"key":"initech"}');
    call(sdk.tenant, "removeVisitingTenant");
    expect(localStorage.getItem("visiting_tenant")).toBeNull();
    call(sdk.tenant, "saveTenant", "acme");
    expect(localStorage.getItem("tenant")).toBe("acme");
    await call(sdk.tenant, "handleTenantSwitch", "globex", true);
    expect(handleTenantSwitch).toHaveBeenCalledWith("globex", true);
    call(sdk.tenant, "redirectToAuthSpa", "/a", "acme", false, true);
    call(sdk.auth, "redirectToAuthSpa", "/b", "acme", true, false);
    expect(redirectToAuthSpa).toHaveBeenCalledWith("/a", "acme", false, true);
    expect(redirectToAuthSpa).toHaveBeenCalledWith("/b", "acme", true, false);
    call(sdk.tenant, "onLoadPlatformPermissions", { "/platforms/acme/": {} });
    call(sdk.tenant, "onLoadPlatformPermissions", null);
    expect(dispatch).toHaveBeenCalledWith({
      type: "test/rbac",
      payload: { "/platforms/acme/": {} },
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "test/rbac", payload: {} });
    dispatch.mockRestore();
  });

  it("tells the page when the platform's permissions have arrived, which the SDK loads after rendering", () => {
    function Probe() {
      return <p>{usePermissionsLoaded() ? "permissions loaded" : "permissions on their way"}</p>;
    }
    seed("acme", [{ key: "acme" }]);
    renderWithProviders(
      <IblaiProviders>
        <Probe />
      </IblaiProviders>,
      { path: "/platform/acme", params: { tenantKey: "acme" } },
    );
    expect(screen.getByText("permissions on their way")).toBeDefined();
    act(() => {
      call(sdk.tenant, "onLoadPlatformPermissions", undefined);
    });
    expect(screen.getByText("permissions loaded")).toBeDefined();
  });

  it("signs in again once, without a platform, when a remembered community platform refuses", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    seed("main", [{ key: "main" }]);
    show("/");
    expect(sdk.tenant.requestedTenant).toBe("main");
    call(sdk.tenant, "onAuthFailure", "refused");
    expect(sessionStorage.getItem("crm_reauth_without_org")).toBe("1");
    expect(localStorage.getItem("tenant")).toBeNull();
    expect(sdk.clearCurrentTenantCookie).toHaveBeenCalled();
    expect(redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true);
    call(sdk.tenant, "onAuthFailure", "refused again");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/error/403"));
    error.mockRestore();
  });

  it("sends any other refusal to the 403 notice while the session holds", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    call(sdk.tenant, "onAuthFailure", "refused");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/error/403"));
    expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1);
    expect(redirectToAuthSpa).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("leaves a refusal from a session that ended to its sign-in, never the 403 notice", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    check.signInIfSessionEnded.mockResolvedValueOnce(true);
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    call(sdk.tenant, "onAuthFailure", "refused");
    await waitFor(() => expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.push).not.toHaveBeenCalledWith("/error/403");
    error.mockRestore();
  });

  it("waits out a switch in progress, else reloads the root on a platform mismatch", () => {
    seed("acme", [{ key: "acme", is_admin: true }]);
    show("/platform/acme", "acme");
    sdk.switching = true;
    expect(call(sdk.tenant, "onTenantMismatch")).toBeUndefined();
    sdk.switching = false;
    // jsdom can't reload: it prints "Not implemented: navigation" where a browser opens `/`.
    expect(() => call(sdk.tenant, "onTenantMismatch")).not.toThrow();
  });
});

describe("the platform gate", () => {
  it("sends a user who can see no CRM data anywhere to registration", () => {
    sdk.permissions = { "/platforms/acme/": { can_crm_invite: true } };
    seed("acme", [{ key: "acme" }]);
    show("/platform/acme", "acme");
    expect(window.location.hash).toBe("#register");
    expect(screen.queryByText("page")).toBeNull();
  });

  it("moves them to a platform they administer, once per trip", () => {
    sdk.permissions = { "/platforms/acme/": { can_write_crm_persons: true } };
    seed("acme", [{ key: "acme" }, { key: "globex", is_admin: true }]);
    show("/platform/acme", "acme");
    expect(handleTenantSwitch).toHaveBeenCalledWith("globex");
    expect(sessionStorage.getItem("crm_switched_back_from")).toBe("acme");
    expect(screen.queryByText("page")).toBeNull();
  });

  it("says why on arrival, naming an unnamed platform by its short key", async () => {
    const left = "2c0da5f7216d4b639f7a2b200307ebd2";
    sessionStorage.setItem("crm_switch_from", left);
    sessionStorage.setItem("crm_switched_back_from", left);
    seed("globex", [{ key: left }, { key: "globex", is_admin: true, platform_name: "Globex" }]);
    show("/platform/globex", "globex");
    expect(screen.getByText("page")).toBeDefined();
    expect(
      await screen.findByText(
        /^You can’t see CRM data in \S+ 2c0da5f7, so you’re in Globex now\.$/,
      ),
    ).toBeDefined();
    await waitFor(() => expect(sessionStorage.getItem("crm_switched_back_from")).toBeNull());
    expect(sessionStorage.getItem("crm_switch_from")).toBeNull();
  });
});

describe("muteSessionTokens", () => {
  const write = () => vi.fn<(...args: unknown[]) => void>();
  const fake = () => ({
    log: write(),
    info: write(),
    debug: write(),
    warn: write(),
    error: write(),
  });

  it("drops every line that carries a stored session token, whatever else it says", () => {
    localStorage.setItem("dm_token", "dm-secret");
    localStorage.setItem("axd_token", "axd-secret");
    const target = fake();
    const writes = { ...target };
    muteSessionTokens(target as unknown as Console, false);
    target.log("[auth-redirect] dmTokenInLocalStorage ", "dm-secret");
    target.info("[auth-redirect] local storage ", JSON.stringify({ axd_token: "axd-secret" }));
    target.warn({ token: "axd-secret" });
    target.error(new Error("failed with dm-secret"));
    target.debug("nothing secret", { n: 1 });
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    target.log(circular);
    expect(writes.log).toHaveBeenCalledTimes(1);
    expect(writes.log).toHaveBeenCalledWith(circular);
    expect(writes.info).not.toHaveBeenCalled();
    expect(writes.warn).not.toHaveBeenCalled();
    expect(writes.error).not.toHaveBeenCalled();
    expect(writes.debug).toHaveBeenCalledWith("nothing secret", { n: 1 });
  });

  it("keeps only warnings and errors in production", () => {
    const target = fake();
    const writes = { ...target };
    muteSessionTokens(target as unknown as Console, true);
    target.log("a");
    target.info("b");
    target.debug("c");
    target.warn("careful");
    target.error("broken");
    expect(writes.log).not.toHaveBeenCalled();
    expect(writes.info).not.toHaveBeenCalled();
    expect(writes.debug).not.toHaveBeenCalled();
    expect(writes.warn).toHaveBeenCalledWith("careful");
    expect(writes.error).toHaveBeenCalledWith("broken");
  });
});
