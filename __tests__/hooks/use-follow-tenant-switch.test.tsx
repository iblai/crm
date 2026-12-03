import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFollowTenantSwitch } from "@/hooks/use-follow-tenant-switch";

const assign = vi.fn<(url: string) => void>();
const original = window.location;

beforeEach(() => {
  assign.mockClear();
  localStorage.clear();
  Object.defineProperty(window, "location", { value: { ...original, assign }, configurable: true });
});
afterEach(() => {
  Object.defineProperty(window, "location", { value: original, configurable: true });
});

/** Another tab's write, as this tab sees it: the shared value changes, then a storage event. */
function written(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
}

describe("useFollowTenantSwitch", () => {
  it("follows another tab once its sign-in on the other platform has finished", () => {
    renderHook(() => useFollowTenantSwitch("acme"));
    written("tenant", "globex");
    expect(assign).not.toHaveBeenCalled();
    written("dm_token", "new-token");
    expect(assign).toHaveBeenCalledWith("/platform/globex");
  });

  it("stays for a new token on its own platform, a removed token, and outside a platform", () => {
    const { unmount } = renderHook(() => useFollowTenantSwitch("acme"));
    written("tenant", "acme");
    written("dm_token", "refreshed");
    written("dm_token", null);
    localStorage.removeItem("tenant");
    written("dm_token", "no-platform");
    unmount();
    written("tenant", "globex");
    written("dm_token", "after-unmount");
    renderHook(() => useFollowTenantSwitch(""));
    written("dm_token", "outside");
    expect(assign).not.toHaveBeenCalled();
  });
});
