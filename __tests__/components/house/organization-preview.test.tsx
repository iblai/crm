import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OrganizationPreview } from "@/components/house/organization-preview";
import config from "@/lib/iblai/config";
import { renderWithProviders } from "../../utils/render";

const sdk = vi.hoisted(() => ({
  name: "" as string | undefined,
  join: vi.fn<(authUrl: string, org: string, back: string) => void>(),
}));
vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantMetadata: () => ({ platformName: sdk.name }),
  redirectToAuthSpaJoinTenant: sdk.join,
}));
// The checkout is another site: answered as a hash, so jsdom can follow it.
const checkout = vi.hoisted(() => vi.fn<(origin: string, email: string, app: string) => string>());
vi.mock("@/lib/iblai/house-journeys", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createOrganizationUrl: checkout,
}));

describe("OrganizationPreview", () => {
  it("names the platform by its key at once, before its name loads (FR-102)", () => {
    sdk.name = undefined;
    renderWithProviders(<OrganizationPreview org="globex" app="crm" />);
    expect(screen.getByRole("heading", { name: "globex" })).toBeDefined();
    expect(
      screen.getByText(
        "You’re not a member of globex yet. Join it, or create a platform of your own.",
      ),
    ).toBeDefined();
  });

  it("joins through the sign-in app, returning here", async () => {
    sdk.name = "Globex University";
    renderWithProviders(<OrganizationPreview org="globex" app="crm" />);
    await userEvent.click(screen.getByRole("button", { name: "Join Globex University" }));
    expect(sdk.join).toHaveBeenCalledWith(config.authUrl(), "globex", window.location.href);
  });

  it("opens the free plan for a platform of one's own, and goes back home", async () => {
    sdk.name = "Globex";
    checkout.mockReturnValue("#checkout");
    localStorage.setItem("userData", JSON.stringify({ user_email: "ann@x.example" }));
    renderWithProviders(<OrganizationPreview org="globex" app="crm" />);
    await userEvent.click(screen.getByRole("button", { name: "Create Your Own Platform" }));
    expect(checkout).toHaveBeenCalledWith(config.appUrl(), "ann@x.example", "crm");
    expect(window.location.hash).toBe("#checkout");
    expect(screen.getByRole("link", { name: "Back to My Platform" }).getAttribute("href")).toBe(
      "/",
    );
  });

  it("drops a logo the platform doesn't have", () => {
    sdk.name = "Globex";
    renderWithProviders(<OrganizationPreview org="globex" />);
    const logo = document.querySelector("img");
    expect(logo?.getAttribute("src")).toContain("/api/core/orgs/globex/logo/");
    fireEvent.error(logo!);
    expect(document.querySelector("img")).toBeNull();
  });
});
