import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MobileSsoLoginPage from "@/app/mobile-sso-login/page";
import { renderWithProviders } from "../../utils/render";

describe("the native sign-in landing", () => {
  it("stores the session the shell hands over and leaves under the spinner alone", () => {
    localStorage.setItem("redirect-to", "/platform/acme/deals");
    const session = { dm_token: "t", tenant: "acme", tenants: [{ key: "acme" }] };
    const data = encodeURIComponent(JSON.stringify(session));
    renderWithProviders(<MobileSsoLoginPage />, {
      path: "/mobile-sso-login",
      search: `data=${data}`,
    });
    expect(screen.getByRole("status", { name: "Completing sign-in…" }).textContent).toBe("");
    expect(localStorage.getItem("dm_token")).toBe("t");
    expect(localStorage.getItem("tenants")).toBe('[{"key":"acme"}]');
    expect(localStorage.getItem("redirect-to")).toBeNull();
  });

  it("stores only the session's keys, whatever else the payload carries (auth-15)", () => {
    const session = {
      dm_token: "t",
      tenant: "acme",
      userData: { user_id: 7 },
      "redirect-to": "/platform/elsewhere",
      theme: "dark",
    };
    renderWithProviders(<MobileSsoLoginPage />, {
      path: "/mobile-sso-login",
      search: `data=${encodeURIComponent(JSON.stringify(session))}`,
    });
    expect(localStorage.getItem("dm_token")).toBe("t");
    expect(localStorage.getItem("tenant")).toBe("acme");
    expect(localStorage.getItem("userData")).toBe('{"user_id":7}');
    expect(localStorage.getItem("theme")).toBeNull();
    expect(localStorage.getItem("redirect-to")).toBeNull();
  });

  it("stores nothing from a broken payload", () => {
    renderWithProviders(<MobileSsoLoginPage />, { path: "/mobile-sso-login", search: "data=null" });
    expect(localStorage.length).toBe(0);
  });
});
