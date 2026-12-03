import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFollowTenantSwitch } from "@/hooks/use-follow-tenant-switch";

const assign = vi.fn<(url: string) => void>();
const original = window.location;

beforeEach(() => {
  assign.mockClear();
  Object.defineProperty(window, "location", { value: { ...original, assign }, configurable: true });
});
afterEach(() => {
  Object.defineProperty(window, "location", { value: original, configurable: true });
});

/** What another tab's write looks like here: a storage event. */
const stored = (key: string, newValue: string | null) =>
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

describe("useFollowTenantSwitch", () => {
  it("follows another tab to the platform it switched to", () => {
    renderHook(() => useFollowTenantSwitch("acme"));
    stored("tenant", "globex");
    expect(assign).toHaveBeenCalledWith("/platform/globex");
  });

  it("stays for its own platform, a cleared key, other keys, and outside a platform", () => {
    const { unmount } = renderHook(() => useFollowTenantSwitch("acme"));
    stored("tenant", "acme");
    stored("tenant", null);
    stored("dm_token", "x");
    unmount();
    stored("tenant", "globex");
    renderHook(() => useFollowTenantSwitch(""));
    stored("tenant", "globex");
    expect(assign).not.toHaveBeenCalled();
  });
});
