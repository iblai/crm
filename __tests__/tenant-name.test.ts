import { describe, it, expect } from "vitest";
import {
  isHashLike,
  isUnnamedTenant,
  platformLabel,
  shortTenantKey,
  tenantDisplayName,
} from "../lib/iblai/tenant";

describe("platform display names", () => {
  it("treats generated keys as identifiers, not names", () => {
    expect(isHashLike("2c0da5f7216d4b639f7a2b200307ebd2")).toBe(true);
    expect(isHashLike("f11cbe65-0d6b-49cd-806f-406f635cfe2d")).toBe(true);
    expect(isHashLike("sfbu")).toBe(false);
    expect(isHashLike("Northwind University")).toBe(false);
    expect(isHashLike("")).toBe(false);
  });

  it("uses the real name when there is one", () => {
    expect(tenantDisplayName({ key: "sfbu", platform_name: "SFBU" })).toBe("SFBU");
    expect(
      tenantDisplayName({ key: "2c0da5f7216d4b639f7a2b200307ebd2", platform_name: "Acme" }),
    ).toBe("Acme");
    expect(tenantDisplayName({ key: "main", platform_name: "ibl" })).toBe("ibl");
  });

  it("has no name for a platform known only by its generated key", () => {
    const t = {
      key: "2c0da5f7216d4b639f7a2b200307ebd2",
      org: "2c0da5f7216d4b639f7a2b200307ebd2",
      platform_name: "2c0da5f7216d4b639f7a2b200307ebd2",
    };
    expect(tenantDisplayName(t)).toBe("");
    expect(isUnnamedTenant(t)).toBe(true);
    expect(isUnnamedTenant(null)).toBe(false);
    expect(shortTenantKey(t.key)).toBe("2c0da5f7");
    expect(isUnnamedTenant({ key: "sfbu", platform_name: "SFBU" })).toBe(false);
    expect(shortTenantKey("sfbu")).toBe("sfbu");
  });

  it("labels a platform by its name, else the word for one and its short key (FR-022)", () => {
    const hash = "2c0da5f7216d4b639f7a2b200307ebd2";
    expect(platformLabel(hash, "Platform", { key: hash, platform_name: "Acme" })).toBe("Acme");
    expect(platformLabel(hash, "Platform", { key: hash })).toBe("Platform 2c0da5f7");
    expect(platformLabel(hash, "Platform")).toBe("Platform 2c0da5f7");
    expect(platformLabel("sfbu", "Platform", { key: "sfbu", org: "sfbu" })).toBe("Platform sfbu");
  });
});
