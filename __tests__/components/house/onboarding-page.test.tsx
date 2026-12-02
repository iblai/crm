import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SETUP_SENT } from "@/components/house/first-run-gate";
import { OnboardingPage } from "@/components/house/onboarding-page";
import { renderWithProviders } from "../../utils/render";

type Context = {
  answers: { organizationName?: string };
  agent?: { name?: string; title?: string; description?: string; mentor_unique_id?: string };
  goBack: () => void;
  complete: (agentId?: string | null) => void;
};
type WizardProps = {
  tenant: string;
  username: string;
  isAdminOnboarding: boolean;
  agentId?: string;
  renderFinalStep: (context: Context) => ReactNode;
  onResponsesSubmit?: () => Promise<void>;
  onComplete: () => void;
};

// The SDK's wizard, reduced to its final step: the host owns that step and the way out.
const sdk = vi.hoisted(() => ({
  loading: false,
  formReady: false,
  context: {} as Pick<Context, "answers" | "agent">,
  props: {} as WizardProps,
  goBack: vi.fn<() => void>(),
  complete: vi.fn<(agentId?: string | null) => void>(),
}));
vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantMetadata: () => ({ metadata: {}, isLoading: sdk.loading }),
}));
vi.mock("@iblai/iblai-js/web-containers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readUserOnboardingForm: () => ({ enabled: sdk.formReady }),
  hasOnboardingContent: () => sdk.formReady,
  OnboardingWizard: (props: WizardProps) => {
    sdk.props = props;
    return (
      <>
        {props.renderFinalStep({ ...sdk.context, goBack: sdk.goBack, complete: sdk.complete })}
        <button type="button" onClick={props.onComplete}>
          Leave
        </button>
      </>
    );
  },
}));

const open = (
  admin: boolean,
  { agentId, search = "" }: { agentId?: string; search?: string } = {},
) => {
  localStorage.setItem("tenants", JSON.stringify([{ key: "acme", is_admin: admin }]));
  return renderWithProviders(<OnboardingPage org="acme" home="#home" />, {
    path: `/platform/acme/onboarding${agentId ? `/${agentId}` : ""}`,
    params: agentId ? { tenantKey: "acme", agentId: [agentId] } : { tenantKey: "acme" },
    search,
  });
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.setItem("userData", JSON.stringify({ user_nicename: "ann" }));
  Object.assign(sdk, { loading: false, formReady: false, context: { answers: {} } });
});

describe("OnboardingPage", () => {
  it("waits on the spinner while the platform's form loads", () => {
    sdk.loading = true;
    open(true);
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
  });

  it("runs an admin's setup flow, ending on All Set with Complete and Back", async () => {
    sdk.context = { answers: { organizationName: "Acme" } };
    open(true);
    expect(sdk.props).toMatchObject({ tenant: "acme", username: "ann", isAdminOnboarding: true });
    expect(sdk.props.onResponsesSubmit).toBeUndefined();
    expect(screen.getByRole("heading", { name: "You’re All Set" })).toBeDefined();
    expect(screen.getByText("Acme is ready. Head in.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Complete" }));
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(sdk.complete).toHaveBeenCalledWith();
    expect(sdk.goBack).toHaveBeenCalledOnce();
  });

  it("names the platform generically when setup left it unnamed", () => {
    open(true);
    expect(screen.getByText("Your Platform is ready. Head in.")).toBeDefined();
  });

  it("runs a member's form, ending on the agent the platform hands over", async () => {
    sdk.formReady = true;
    sdk.context = { answers: {}, agent: { name: "Ava", mentor_unique_id: "m-1" } };
    open(false);
    expect(sdk.props.isAdminOnboarding).toBe(false);
    expect(screen.getByRole("heading", { name: "Meet Ava" })).toBeDefined();
    expect(screen.getByText("Your platform’s agent is ready whenever you are.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(sdk.complete).toHaveBeenCalledWith("m-1");
  });

  it("ends a member's form on All Set when no agent is handed over", async () => {
    sdk.formReady = true;
    open(false);
    expect(screen.getByRole("heading", { name: "You’re All Set" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(sdk.complete).toHaveBeenCalledWith(null);
  });

  it("lets an admin follow a member link without sending answers", async () => {
    open(true, { agentId: "agent-1" });
    expect(sdk.props).toMatchObject({ isAdminOnboarding: false, agentId: "agent-1" });
    await expect(sdk.props.onResponsesSubmit?.()).resolves.toBeUndefined();
  });

  it("leaves for home by a full navigation, marking setup done for the session", async () => {
    open(true, { search: "flow=admin" });
    await userEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(sessionStorage.getItem(SETUP_SENT)).toBe("acme");
    expect(window.location.hash).toBe("#home");
  });
});
