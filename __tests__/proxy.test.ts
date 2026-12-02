import { describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const applyCsp = vi.hoisted(() =>
  vi.fn<(request: unknown, options: unknown) => string>(() => "response"),
);
vi.mock("@iblai/iblai-js/security/next", () => ({ applyCsp }));

describe("proxy", () => {
  it("answers every request with the content policy, framed by nothing (FR-126)", async () => {
    const { config, proxy } = await import("../proxy");
    const request = {
      nextUrl: new URL("http://localhost/platform/acme"),
    } as unknown as NextRequest;
    expect(proxy(request)).toBe("response");
    expect(applyCsp).toHaveBeenCalledWith(request, { mode: undefined, frameAncestors: "none" });
    expect(config.matcher).toEqual(["/((?!_next/static|_next/image|favicon.ico).*)"]);
  });

  it("only reports under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.resetModules();
    const { proxy } = await import("../proxy");
    proxy({} as NextRequest);
    expect(applyCsp).toHaveBeenLastCalledWith({}, { mode: "report-only", frameAncestors: "none" });
    vi.unstubAllEnvs();
  });
});
