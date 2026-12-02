import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorView } from "@/components/crm/error-view";
import { renderWithProviders } from "../../utils/render";

const auth = vi.hoisted(() => ({ handleLogout: vi.fn<() => void>() }));
vi.mock("@/lib/iblai/auth-utils", () => auth);

describe("ErrorView", () => {
  it("offers a fresh sign-in after a refused one, and home", async () => {
    renderWithProviders(<ErrorView code="403" />);
    expect(screen.getByText("Error 403")).toBeTruthy();
    expect(screen.getByText("No access to this platform")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
    await userEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(auth.handleLogout).toHaveBeenCalledOnce();
  });

  it("sends a missing page home with no sign-in offered", () => {
    renderWithProviders(<ErrorView code="404" />);
    expect(screen.getByText("Not found")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go home" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  });

  it("reads any other code as a generic error, without echoing the code", () => {
    renderWithProviders(<ErrorView code="418" />);
    expect(screen.getByText("Error —")).toBeTruthy();
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("Please try again.")).toBeTruthy();
  });
});
