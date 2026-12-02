import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../next.config";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("next.config", () => {
  it("lets next/image load the platform logo from the DM host", () => {
    const apiHost = new URL(process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.iblai.app")
      .hostname;
    expect(nextConfig.images?.remotePatterns).toEqual(
      expect.arrayContaining([{ protocol: "https", hostname: apiHost }]),
    );
  });

  it("also lets it load from a self-hosted platform's domain", async () => {
    vi.stubEnv("NEXT_PUBLIC_PLATFORM_BASE_DOMAIN", ".example.org");
    vi.resetModules();
    const { default: config } = await import("../next.config");
    expect(config.images?.remotePatterns).toEqual(
      expect.arrayContaining([{ protocol: "https", hostname: "*.example.org" }]),
    );
  });

  it("does not advertise the framework, and runs React's Strict Mode", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.reactStrictMode).toBeUndefined();
  });

  it("sends the security headers on every response (FR-126)", async () => {
    const [rule] = (await nextConfig.headers?.()) ?? [];
    expect(rule.source).toBe("/(.*)");
    expect(Object.fromEntries(rule.headers.map((h) => [h.key, h.value]))).toEqual({
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), geolocation=(), payment=()",
    });
  });

  it("gives a server whose localStorage lacks its methods a working one", async () => {
    vi.stubGlobal("localStorage", {});
    vi.resetModules();
    await import("../next.config");
    localStorage.setItem("a", "1");
    localStorage.setItem("b", "2");
    expect(localStorage.getItem("a")).toBe("1");
    expect(localStorage.getItem("missing")).toBeNull();
    expect(localStorage.length).toBe(2);
    expect(localStorage.key(1)).toBe("b");
    expect(localStorage.key(5)).toBeNull();
    localStorage.removeItem("a");
    expect(localStorage.getItem("a")).toBeNull();
    localStorage.clear();
    expect(localStorage.length).toBe(0);
  });
});
