import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FirstRunGate, SETUP_SENT } from "@/components/house/first-run-gate";
import { renderWithProviders, router } from "../../utils/render";

// The two reads the gate makes, and the SDK's reading of the platform's form.
const sdk = vi.hoisted(() => ({
  record: { data: undefined as unknown, isLoading: false, isError: false },
  platform: { metadata: {}, isLoading: false, isError: false },
  form: { enabled: true, content: true, submitted: false },
  skipped: { record: false, platform: false },
}));
vi.mock("@iblai/iblai-js/data-layer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetUserPlatformMetadataQuery: (_args: unknown, { skip }: { skip: boolean }) => {
    sdk.skipped.record = skip;
    return sdk.record;
  },
}));
vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantMetadata: ({ skip }: { skip: boolean }) => {
    sdk.skipped.platform = skip;
    return sdk.platform;
  },
}));
vi.mock("@iblai/iblai-js/web-containers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readUserOnboardingForm: () => ({ enabled: sdk.form.enabled }),
  hasOnboardingContent: () => sdk.form.content,
  readUserOnboardingSubmission: () => (sdk.form.submitted ? { role: "Member" } : null),
}));

const BASE = "/platform/acme/onboarding";
const gate = (isAdmin: boolean, { org = "acme", path = "/platform/acme" } = {}) =>
  renderWithProviders(
    <FirstRunGate org={org} isAdmin={isAdmin} onboardingPath={`/platform/${org}/onboarding`}>
      <p>home</p>
    </FirstRunGate>,
    { path },
  );
const completed = (done: boolean) => ({ metadata: { onboarding: { completed: done } } });

beforeEach(() => {
  sessionStorage.clear();
  sdk.record = { data: completed(false), isLoading: false, isError: false };
  sdk.platform = { metadata: {}, isLoading: false, isError: false };
  sdk.form = { enabled: true, content: true, submitted: false };
});

describe("FirstRunGate", () => {
  it("sends an admin who hasn't finished setup to it, once a session", () => {
    gate(true);
    expect(router.replace).toHaveBeenCalledWith(`${BASE}?flow=admin`);
    expect(sessionStorage.getItem(SETUP_SENT)).toBe("acme");
    expect(screen.queryByText("home")).toBeNull();
  });

  it("keeps an admin home once setup is completed, or after it this session (FR-103)", () => {
    sdk.record = { data: completed(true), isLoading: false, isError: false };
    const { unmount } = gate(true);
    expect(screen.getByText("home")).toBeDefined();
    unmount();
    // The record can still read "not completed" right after the flow: the session's marker holds.
    sdk.record = { data: completed(false), isLoading: false, isError: false };
    sessionStorage.setItem(SETUP_SENT, "acme");
    gate(true);
    expect(screen.getByText("home")).toBeDefined();
    expect(sdk.skipped.record).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("waits on the spinner while the record loads, and lets a failed read through", () => {
    sdk.record = { data: undefined, isLoading: true, isError: false };
    const { unmount } = gate(true);
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    unmount();
    sdk.record = { data: undefined, isLoading: false, isError: true };
    gate(true);
    expect(screen.getByText("home")).toBeDefined();
  });

  it("sends a member to the platform's form until they answer it", () => {
    const { unmount } = gate(false);
    expect(router.replace).toHaveBeenCalledWith(BASE);
    expect(sdk.skipped.platform).toBe(false);
    unmount();
    vi.mocked(router.replace).mockClear();
    sdk.form.submitted = true;
    gate(false);
    expect(screen.getByText("home")).toBeDefined();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("lets a member through when the form is off or empty, or its read failed", () => {
    sdk.form.enabled = false;
    const first = gate(false);
    expect(screen.getByText("home")).toBeDefined();
    first.unmount();
    sdk.form.enabled = true;
    sdk.platform = { metadata: {}, isLoading: false, isError: true };
    gate(false);
    expect(screen.getByText("home")).toBeDefined();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("passes the onboarding route and the community platform through, reading nothing", () => {
    const { unmount } = gate(true, { path: `${BASE}?flow=admin` });
    expect(screen.getByText("home")).toBeDefined();
    expect(sdk.skipped).toEqual({ record: true, platform: true });
    unmount();
    gate(false, { org: "main", path: "/platform/main" });
    expect(screen.getByText("home")).toBeDefined();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
