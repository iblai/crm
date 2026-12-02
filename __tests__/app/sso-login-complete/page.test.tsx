import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SsoLoginCompletePage from "@/app/sso-login-complete/page";
import { renderWithProviders } from "../../utils/render";

const sso = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }));
vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  SsoLogin: (props: Record<string, unknown>) => {
    sso.props = props;
    return null;
  },
}));

beforeEach(() => {
  sso.props = null;
});

describe("the sign-in landing", () => {
  it("hands a session to the SDK under the spinner alone, named for the sign-in", () => {
    const data = encodeURIComponent(JSON.stringify({ dm_token: "t", tenant: "acme" }));
    renderWithProviders(<SsoLoginCompletePage />, {
      path: "/sso-login-complete",
      search: `data=${data}`,
    });
    expect(screen.getByRole("status", { name: "Completing sign-in…" }).textContent).toBe("");
    expect(sso.props).toMatchObject({ redirectPathKey: "redirect-to", defaultRedirectPath: "/" });
    const resolve = sso.props?.resolveRedirectPath as (path: string, data: object) => string;
    expect(resolve("/platform/acme/people", { tenant: "acme" })).toBe("/platform/acme/people");
    expect(resolve("/platform/%E0%A4%A/people", { tenant: "acme" })).toBe("/");
  });

  it("never hands the SDK a missing or broken payload", () => {
    renderWithProviders(<SsoLoginCompletePage />, {
      path: "/sso-login-complete",
      search: "data=x",
    });
    expect(sso.props).toBeNull();
    expect(screen.getByRole("status", { name: "Completing sign-in…" })).toBeDefined();
  });
});
