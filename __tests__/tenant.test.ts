import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `lib/iblai/tenant.ts` reads the browser session out of localStorage, so
 * every test stubs a tiny store and re-imports the module.
 */
let store: Record<string, string> = {};

function stubBrowser() {
  store = {};
  const ls = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
  vi.stubGlobal("window", { localStorage: ls });
  vi.stubGlobal("localStorage", ls);
}

async function loadTenant() {
  vi.resetModules();
  return import("../lib/iblai/tenant");
}

beforeEach(() => {
  stubBrowser();
  delete process.env.NEXT_PUBLIC_MAIN_TENANT_KEY;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readTenants", () => {
  it("returns the stored organizations", async () => {
    store.tenants = JSON.stringify([{ key: "acme" }, { key: "globex" }]);
    const { readTenants } = await loadTenant();
    expect(readTenants().map((t) => t.key)).toEqual(["acme", "globex"]);
  });

  it("returns [] when nothing is stored", async () => {
    const { readTenants } = await loadTenant();
    expect(readTenants()).toEqual([]);
  });

  it("returns [] for corrupt JSON", async () => {
    store.tenants = "{not json";
    const { readTenants } = await loadTenant();
    expect(readTenants()).toEqual([]);
  });

  it("returns [] when the stored value is not an array", async () => {
    store.tenants = JSON.stringify({ key: "acme" });
    const { readTenants } = await loadTenant();
    expect(readTenants()).toEqual([]);
  });

  it("returns [] with no browser at all", async () => {
    vi.unstubAllGlobals();
    const { readTenants } = await loadTenant();
    expect(readTenants()).toEqual([]);
  });
});

describe("isTenantAdmin / isTenantMember", () => {
  beforeEach(() => {
    store.tenants = JSON.stringify([
      { key: "acme", is_admin: true },
      { key: "globex", is_admin: false },
      { key: "initech" },
    ]);
  });

  it("is true only for orgs the user administers", async () => {
    const { isTenantAdmin } = await loadTenant();
    expect(isTenantAdmin("acme")).toBe(true);
    expect(isTenantAdmin("globex")).toBe(false);
    expect(isTenantAdmin("initech")).toBe(false);
    expect(isTenantAdmin("nope")).toBe(false);
  });

  it("is true for every org the user belongs to", async () => {
    const { isTenantMember } = await loadTenant();
    expect(isTenantMember("acme")).toBe(true);
    expect(isTenantMember("globex")).toBe(true);
    expect(isTenantMember("initech")).toBe(true);
    expect(isTenantMember("nope")).toBe(false);
  });
});

describe("readCurrentTenantKey", () => {
  it("reads the key out of the JSON object the SDK writes", async () => {
    store.current_tenant = JSON.stringify({ key: "acme", name: "Acme Inc" });
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("acme");
  });

  it("accepts a JSON string", async () => {
    store.current_tenant = JSON.stringify("acme");
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("acme");
  });

  it("accepts a bare key that is not JSON at all", async () => {
    store.current_tenant = "acme";
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("acme");
  });

  it("falls back to the SDK's `tenant` key", async () => {
    store.tenant = "globex";
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("globex");
  });

  it("falls back to `tenant` when current_tenant carries no key", async () => {
    store.current_tenant = JSON.stringify({ name: "No key here" });
    store.tenant = "globex";
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("globex");
  });

  it("returns an empty string when the browser knows nothing", async () => {
    const { readCurrentTenantKey } = await loadTenant();
    expect(readCurrentTenantKey()).toBe("");
  });
});

describe("readStoredTenantKey", () => {
  it("prefers the SDK's `tenant` key, then the current organization object", async () => {
    store.tenant = "globex";
    store.current_tenant = JSON.stringify({ key: "acme" });
    const { readStoredTenantKey } = await loadTenant();
    expect(readStoredTenantKey()).toBe("globex");
    delete store.tenant;
    expect(readStoredTenantKey()).toBe("acme");
  });

  it("is empty with no browser", async () => {
    vi.unstubAllGlobals();
    const { readStoredTenantKey } = await loadTenant();
    expect(readStoredTenantKey()).toBe("");
  });
});

describe("tenantHref", () => {
  it("builds an org-scoped path", async () => {
    const { tenantHref } = await loadTenant();
    expect(tenantHref("acme", "/activities")).toBe("/platform/acme/activities");
  });

  it("adds the missing leading slash", async () => {
    const { tenantHref } = await loadTenant();
    expect(tenantHref("acme", "activities")).toBe("/platform/acme/activities");
  });

  it("returns the org root for an empty path", async () => {
    const { tenantHref } = await loadTenant();
    expect(tenantHref("acme")).toBe("/platform/acme");
    expect(tenantHref("acme", "")).toBe("/platform/acme");
  });

  it("encodes the organization key", async () => {
    const { tenantHref } = await loadTenant();
    expect(tenantHref("my org", "/tags")).toBe("/platform/my%20org/tags");
    expect(tenantHref("a/b")).toBe("/platform/a%2Fb");
  });
});

describe("tenantKeyFromPath", () => {
  it("reads the org out of an org route", async () => {
    const { tenantKeyFromPath } = await loadTenant();
    expect(tenantKeyFromPath("/platform/acme")).toBe("acme");
    expect(tenantKeyFromPath("/platform/acme/deals/12")).toBe("acme");
  });

  it("decodes the key", async () => {
    const { tenantKeyFromPath } = await loadTenant();
    expect(tenantKeyFromPath("/platform/my%20org/tags")).toBe("my org");
  });

  it("returns null when the path names no org", async () => {
    const { tenantKeyFromPath } = await loadTenant();
    expect(tenantKeyFromPath("/")).toBeNull();
    expect(tenantKeyFromPath("/platform/")).toBeNull();
    expect(tenantKeyFromPath("/error/403")).toBeNull();
  });
});

describe("tenantDisplayName", () => {
  it("prefers the platform name, then the name; a key or org is no name", async () => {
    const { tenantDisplayName } = await loadTenant();
    expect(
      tenantDisplayName({ key: "acme", org: "ACME", name: "Acme", platform_name: "Acme Inc" }),
    ).toBe("Acme Inc");
    expect(tenantDisplayName({ key: "acme", org: "ACME", name: "Acme" })).toBe("Acme");
    expect(tenantDisplayName({ key: "acme", org: "ACME" })).toBe("");
    expect(tenantDisplayName({ key: "acme" })).toBe("");
    // The SDK's stand-in: `name` is the org key when the platform has no name.
    expect(tenantDisplayName({ key: "acme", org: "acme", name: "acme" })).toBe("");
  });

  it("is empty for no platform", async () => {
    const { tenantDisplayName } = await loadTenant();
    expect(tenantDisplayName(null)).toBe("");
    expect(tenantDisplayName(undefined)).toBe("");
  });
});

describe("the signed-in user", () => {
  it("reads the username, email and id the sign-in stored", async () => {
    store.userData = JSON.stringify({
      user_nicename: "ann",
      user_email: "ann@example.com",
      user_id: 7,
    });
    const { readUserEmail, readUserId, readUsername } = await loadTenant();
    expect(readUsername()).toBe("ann");
    expect(readUserEmail()).toBe("ann@example.com");
    expect(readUserId()).toBe(7);
  });

  it("is empty when nothing, a malformed value or a non-numeric id is stored", async () => {
    const { readUserData, readUserEmail, readUserId, readUsername } = await loadTenant();
    expect(readUserData()).toBeNull();
    expect(readUsername()).toBe("");
    expect(readUserEmail()).toBe("");
    expect(readUserId()).toBeNull();
    store.userData = "not json";
    expect(readUserData()).toBeNull();
    store.userData = '"text"';
    expect(readUserData()).toBeNull();
    store.userData = JSON.stringify({ user_id: "7" });
    expect(readUserId()).toBeNull();
  });

  it("reads nothing when the browser refuses storage", async () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("denied");
      },
    });
    const { readTenants, readUserData } = await loadTenant();
    expect(readTenants()).toEqual([]);
    expect(readUserData()).toBeNull();
  });
});
