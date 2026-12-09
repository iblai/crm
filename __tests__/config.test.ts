import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `lib/iblai/config.ts` captures `process.env.NEXT_PUBLIC_*` at module load
 * (Next.js inlines those), so each case resets the module registry and
 * re-imports after setting the environment it wants to describe.
 */
const PUBLIC_KEYS = [
  "NEXT_PUBLIC_API_BASE_URL",
  "NEXT_PUBLIC_AUTH_URL",
  "NEXT_PUBLIC_LEGACY_LMS_URL",
  "NEXT_PUBLIC_PLATFORM_BASE_DOMAIN",
  "NEXT_PUBLIC_MAIN_TENANT_KEY",
  "NEXT_PUBLIC_IBL_PLATFORM",
  "NEXT_PUBLIC_TAURI_CUSTOM_SCHEME",
  "NEXT_PUBLIC_APP_NAME",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_HELP_CENTER_URL",
  "NEXT_PUBLIC_DOCUMENTATION_URL",
  "NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC",
  "NEXT_PUBLIC_DEFAULT_CURRENCY",
  "NEXT_PUBLIC_COMMUNITY_SAMPLE",
  "NEXT_PUBLIC_LEAD_FINDER_SETUP",
];

async function loadConfig() {
  vi.resetModules();
  const mod = await import("../lib/iblai/config");
  return mod.default;
}

beforeEach(() => {
  for (const key of PUBLIC_KEYS) delete process.env[key];
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of PUBLIC_KEYS) delete process.env[key];
});

describe("hosted iblai.app defaults", () => {
  it("routes sign-in through login.iblai.app", async () => {
    const config = await loadConfig();
    expect(config.authUrl()).toBe("https://login.iblai.app");
  });

  it("routes every service through the consolidated API", async () => {
    const config = await loadConfig();
    expect(config.dmUrl()).toBe("https://api.iblai.app/dm");
    expect(config.asgiUrl()).toBe("https://api.iblai.app/asgi");
    expect(config.lmsUrl()).toBe("https://api.iblai.app/lms");
  });

  it("uses `main` as the community organization", async () => {
    const config = await loadConfig();
    expect(config.mainTenantKey()).toBe("main");
  });

  it("signs in as the `crm` app", async () => {
    const config = await loadConfig();
    expect(config.iblPlatform()).toBe("crm");
  });

  it("fills in the remaining product defaults", async () => {
    const config = await loadConfig();
    expect(config.platformBaseDomain()).toBe("iblai.app");
    expect(config.legacyLmsUrl()).toBe("https://learn.iblai.app");
    expect(config.appName()).toBe("ibl.ai/crm");
    expect(config.appUrl()).toBe("https://crm.iblai.me");
    expect(config.documentationUrl()).toBe("https://ibl.ai/docs");
    expect(config.helpCenterUrl()).toBe("https://ibl.ai/support");
    expect(config.tauriCustomScheme()).toBe("iblai-crm");
    expect(config.defaultCurrency()).toBe("USD");
    expect(config.enableGravatarOnProfilePic()).toBe(true);
    expect(config.communitySample()).toBe(true);
    expect(config.leadFinderSetup()).toBe(false);
  });
});

describe("build-time env overrides", () => {
  it("honors an explicit auth URL", async () => {
    process.env.NEXT_PUBLIC_AUTH_URL = "https://auth.example.org";
    const config = await loadConfig();
    expect(config.authUrl()).toBe("https://auth.example.org");
  });

  it("hangs every service off an explicit API base", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.org";
    const config = await loadConfig();
    expect(config.dmUrl()).toBe("https://api.example.org/dm");
    expect(config.lmsUrl()).toBe("https://api.example.org/lms");
  });

  it("honors an explicit app URL, without its trailing slash", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://crm.example.edu/";
    const config = await loadConfig();
    expect(config.appUrl()).toBe("https://crm.example.edu");
  });

  it("honors the community org key and the sign-in app", async () => {
    process.env.NEXT_PUBLIC_MAIN_TENANT_KEY = "community";
    process.env.NEXT_PUBLIC_IBL_PLATFORM = "mentor";
    const config = await loadConfig();
    expect(config.mainTenantKey()).toBe("community");
    expect(config.iblPlatform()).toBe("mentor");
  });

  it("reads the Gravatar flag", async () => {
    process.env.NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC = "false";
    const config = await loadConfig();
    expect(config.enableGravatarOnProfilePic()).toBe(false);
  });

  it("reads the Lead finder setup switch", async () => {
    process.env.NEXT_PUBLIC_LEAD_FINDER_SETUP = "true";
    const config = await loadConfig();
    expect(config.leadFinderSetup()).toBe(true);
  });

  it("reads the community sample switch", async () => {
    process.env.NEXT_PUBLIC_COMMUNITY_SAMPLE = "false";
    const config = await loadConfig();
    expect(config.communitySample()).toBe(false);
  });

  it("treats an empty value as unset", async () => {
    process.env.NEXT_PUBLIC_AUTH_URL = "";
    process.env.NEXT_PUBLIC_MAIN_TENANT_KEY = "";
    const config = await loadConfig();
    expect(config.authUrl()).toBe("https://login.iblai.app");
    expect(config.mainTenantKey()).toBe("main");
  });
});

describe("distributed (self-hosted) mode", () => {
  it("uses the per-service subdomains when a custom domain has no API base", async () => {
    process.env.NEXT_PUBLIC_PLATFORM_BASE_DOMAIN = "example.org";
    const config = await loadConfig();
    expect(config.platformBaseDomain()).toBe("example.org");
    expect(config.dmUrl()).toBe("https://base.manager.example.org");
    expect(config.asgiUrl()).toBe("https://asgi.data.example.org");
    expect(config.lmsUrl()).toBe("https://learn.example.org");
    expect(config.authUrl()).toBe("https://login.example.org");
  });

  it("still prefers an explicit API base on a custom domain", async () => {
    process.env.NEXT_PUBLIC_PLATFORM_BASE_DOMAIN = "example.org";
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.org";
    const config = await loadConfig();
    expect(config.dmUrl()).toBe("https://api.example.org/dm");
    expect(config.asgiUrl()).toBe("https://api.example.org/asgi");
  });
});

describe("configuration nothing reads", () => {
  it("ignores a runtime window.__ENV__, which nothing loads", async () => {
    vi.stubGlobal("window", { __ENV__: { NEXT_PUBLIC_AUTH_URL: "https://runtime.example.org" } });
    const config = await loadConfig();
    expect(config.authUrl()).toBe("https://login.iblai.app");
  });

  it("has no getter for the unused settings", async () => {
    const config = await loadConfig();
    for (const key of ["axdUrl", "baseWsUrl", "supportEmail", "osUrl", "enableRBAC"])
      expect(config).not.toHaveProperty(key);
  });
});

describe("getEnv", () => {
  it("returns the fallback for an unset key", async () => {
    vi.resetModules();
    const { getEnv } = await import("../lib/iblai/config");
    expect(getEnv("NEXT_PUBLIC_APP_NAME", "fallback")).toBe("fallback");
    expect(getEnv("NEXT_PUBLIC_APP_NAME")).toBe("");
  });
});
