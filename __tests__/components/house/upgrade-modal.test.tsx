import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { describe, expect, it, vi } from "vitest";
import { UpgradeModal } from "@/components/house/upgrade-modal";
import { createOrganizationUrl, loginReturnUrl } from "@/lib/iblai/house-journeys";
import config from "@/lib/iblai/config";
import { renderWithProviders } from "../../utils/render";

const seen = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("@iblai/iblai-js/web-containers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  UpgradePackageModal: ({ onClose, ...props }: { onClose: () => void } & object) => {
    seen.props = props;
    return (
      <dialog open aria-label="Choose Your Plan">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </dialog>
    );
  },
}));

describe("UpgradeModal", () => {
  it("opens the SDK's plan picker when asked, with this app's checkout, and closes", async () => {
    localStorage.setItem("userData", JSON.stringify({ user_email: "ann@x.example" }));
    const { store } = renderWithProviders(<UpgradeModal org="main" app="crm" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => {
      store.dispatch(setOpenPricingModal(true));
    });
    expect(screen.getByRole("dialog", { name: "Choose Your Plan" })).toBeDefined();
    expect(seen.props).toEqual({
      open: true,
      redirectUrl: loginReturnUrl(config.appUrl(), "crm"),
      checkoutUrl: createOrganizationUrl(config.appUrl(), "ann@x.example", "crm"),
      sourcePlatformKey: "main",
      mainPlatformKey: "main",
      currentUserEmail: "ann@x.example",
    });
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
