/**
 * Journey 1 — Authentication
 *
 * The signed-in admin's landing, the stored session, the anonymous redirect
 * to the Auth SPA, the public /join notice, the error pages and the two
 * sign-in edges (the auth-redirect hop, the native payload).
 */
import { test, expect } from "../fixtures/crm-test";
import { APP_HOST } from "../fixtures/test-data";
import { gotoHome, heading, orgFromUrl, platformUrl } from "../utils/app";

const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
// Answers a navigation the test only inspects; a 204 never commits, and a click waits for it.
const stub = { contentType: "text/html", body: "<title>stub</title>" };
// The DM read that answers a dead token 401 where the CRM's views answer it 403.
const SESSION_CHECK = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/recently-accessed-mentors\//;

test.describe("Journey 1: Authentication — Admin", () => {
  test("auth-01: admin opens the app root and lands on the organization's home", async ({
    page,
  }) => {
    await page.goto(APP_HOST);
    await page.waitForURL((url) => /^\/platform\/[^/]+\/?$/.test(url.pathname), {
      timeout: 60_000,
    });
    await expect(page.getByRole("heading", { level: 1, name: "Home", exact: true })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("auth-02: the sign-in stored both tokens and the organization list", async ({ page }) => {
    await gotoHome(page);
    const state = await page.evaluate(() => ({
      axd: !!localStorage.getItem("axd_token"),
      dm: !!localStorage.getItem("dm_token"),
      tenants: JSON.parse(localStorage.getItem("tenants") ?? "[]").length as number,
    }));
    expect(state.axd, "axd_token present").toBe(true);
    expect(state.dm, "dm_token present").toBe(true);
    expect(state.tenants, "at least one organization").toBeGreaterThan(0);
  });

  test("auth-03: the URL's organization is the session's current organization", async ({
    page,
  }) => {
    const fromUrl = await gotoHome(page);
    const fromSession = await page.evaluate(() => {
      const raw = localStorage.getItem("current_tenant") ?? "";
      try {
        const parsed = JSON.parse(raw);
        return typeof parsed === "string" ? parsed : parsed?.key;
      } catch {
        return raw || localStorage.getItem("tenant");
      }
    });
    expect(fromUrl).toBe(fromSession);
    expect(orgFromUrl(page)).toBe(fromUrl);
  });

  test("auth-08: the auth-redirect hop refuses any target but the Auth SPA", async ({
    request,
  }) => {
    const elsewhere = await request.get(`${APP_HOST}/api/auth-redirect?to=https://example.com`, {
      maxRedirects: 0,
    });
    expect(elsewhere.status()).toBe(400);
    const nothing = await request.get(`${APP_HOST}/api/auth-redirect`, { maxRedirects: 0 });
    expect(nothing.status()).toBe(400);
  });

  test("auth-09: a malformed or missing native sign-in payload lands on the 400 page", async ({
    page,
  }) => {
    // Unparseable, not an object, and absent (it used to spin forever).
    for (const query of ["?data=x", "?data=null", ""]) {
      await page.goto(`${APP_HOST}/mobile-sso-login${query}`);
      await page.waitForURL(/\/error\/400/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: "Bad request" })).toBeVisible();
    }
  });

  test("auth-15: the native sign-in landing stores only the session's keys from its payload", async ({
    page,
  }) => {
    // The return path is a stub on the app's origin, so the stored keys are read before any app code runs.
    await page.route(`${APP_HOST}/e2e-landed`, (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>landed</p>" }),
    );
    const payload = { dm_token: "e2e-not-a-token", tenant: "e2e", theme: "dark", next: "/x" };
    const data = encodeURIComponent(JSON.stringify(payload));
    await page.goto(`${APP_HOST}/mobile-sso-login?data=${data}&redirect-path=/e2e-landed`);
    await page.waitForURL(`${APP_HOST}/e2e-landed`, { timeout: 30_000 });
    const stored = await page.evaluate(() =>
      ["dm_token", "tenant", "theme", "next"].map((key) => localStorage.getItem(key)),
    );
    expect(stored).toEqual(["e2e-not-a-token", "e2e", null, null]);
  });

  test("auth-11: back from the $0 checkout on the community organization's session, the SDK moves the admin to their own", async ({
    page,
  }) => {
    await page.route(/\/login\/complete\?/, (route) => route.fulfill(stub));
    const own = await gotoHome(page);
    const keys = await page.evaluate(() =>
      (JSON.parse(localStorage.getItem("tenants") ?? "[]") as { key: string }[]).map((t) => t.key),
    );
    // The SDK's two-organization rule: a user holding exactly [main, X] is moved to X.
    expect(keys.sort()).toEqual([MAIN, own].sort());
    await page.evaluate((main) => {
      const entry = { key: main, org: main, platform_name: "ibl.ai", is_admin: false };
      localStorage.setItem("tenant", main);
      localStorage.setItem("current_tenant", JSON.stringify(entry));
      localStorage.setItem("tenants", JSON.stringify([entry]));
    }, MAIN);
    await page.goto(APP_HOST);
    await page.waitForURL(/\/login\/complete\?/, { timeout: 30_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(own);
  });

  test("auth-13: admin returns from sign-in with a malformed saved path and reaches home", async ({
    page,
  }) => {
    const own = await gotoHome(page);
    // The landing stores what the sign-in app hands it: here, the session this run holds.
    const data = await page.evaluate((path) => {
      const keys = ["axd_token", "axd_token_expires", "dm_token", "dm_token_expires", "tenant"];
      const session: Record<string, string> = {};
      for (const key of [...keys, "tenants", "current_tenant", "userData", "edx_jwt_token"]) {
        const value = localStorage.getItem(key);
        if (value !== null) session[key] = value;
      }
      localStorage.setItem("redirect-to", path);
      return JSON.stringify(session);
    }, "/platform/%E0%A4%A/people");
    await page.goto(`${APP_HOST}/sso-login-complete?data=${encodeURIComponent(data)}`);
    await page.waitForURL((url) => url.pathname === `/platform/${encodeURIComponent(own)}`, {
      timeout: 60_000,
    });
    await expect(heading(page, "Home")).toBeVisible({ timeout: 60_000 });
  });

  test("auth-14: admin whose remembered platform they have left lands on one they belong to", async ({
    page,
  }) => {
    const own = await gotoHome(page);
    const left = `e2e-left-${Date.now().toString(36)}`;
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key, org: key, is_admin: true }));
    }, left);
    await page.goto(APP_HOST);
    await page.waitForURL((url) => url.pathname === `/platform/${encodeURIComponent(own)}`, {
      timeout: 60_000,
    });
    await expect(heading(page, "Home")).toBeVisible({ timeout: 60_000 });
    expect(page.url()).not.toContain(left);
  });

  test("auth-16: a session the platform ends mid-use signs in again and comes back to the same page", async ({
    page,
    shell,
  }) => {
    const org = await shell.goto("");
    // As the platform answers a dead session: its CRM views 403 "Invalid token.", the check 401.
    await page.route(/\/api\/crm\//, (route) =>
      route.fulfill({ status: 403, json: { detail: "Invalid token." } }),
    );
    await page.route(SESSION_CHECK, (route) =>
      route.fulfill({
        status: 401,
        headers: { "WWW-Authenticate": "Token" },
        json: { detail: "Invalid Token" },
      }),
    );
    // Answered here, so the sign-in app never signs the saved session out (FR-123).
    const left: string[] = [];
    await page.route(/\/api\/auth-redirect\?/, (route) => {
      left.push(page.url());
      return route.fulfill(stub);
    });
    await shell.navigate("People");
    await page.waitForURL(/\/api\/auth-redirect\?/, { timeout: 30_000 });
    expect(left, "one trip to sign-in").toHaveLength(1);
    const login = new URL(new URL(page.url()).searchParams.get("to") ?? "");
    expect(login.searchParams.get("logout")).toBe("1");
    expect(login.searchParams.get("tenant")).toBe(org);
    const refused = new URL(left[0]);
    expect(refused.pathname).toBe(new URL(platformUrl(org, "/people")).pathname);
    expect(await page.evaluate(() => localStorage.getItem("redirect-to"))).toBe(
      `${refused.pathname}${refused.search}`,
    );
  });
});

test.describe("Journey 1: Authentication — Unauthenticated", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("auth-04: a visitor without a session is sent to the Auth SPA with a way back", async ({
    page,
  }) => {
    await page.goto(APP_HOST);
    await page.waitForURL(
      (url) => url.pathname.endsWith("/login") && url.searchParams.has("redirect-to"),
      { timeout: 60_000 },
    );
    expect(new URL(page.url()).origin).not.toBe(new URL(APP_HOST).origin);
  });

  test("auth-05: /join shows the create-your-platform notice", async ({ page }) => {
    await page.goto(`${APP_HOST}/join`);
    await expect(page.getByRole("heading", { level: 1, name: "Create your platform" })).toBeVisible(
      { timeout: 30_000 },
    );
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    // Never clicked: it leads to the checkout.
    await expect(page.getByRole("button", { name: "Create your platform" })).toBeVisible();
  });

  test("auth-10: /join's Create your platform opens the $0 checkout that returns to this app", async ({
    page,
  }) => {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://crm.iblai.me").replace(/\/+$/, "");
    let checkout = "";
    // Answered here, so the run never reaches the checkout.
    await page.route(/credits-free-plan/, (route) => {
      checkout = route.request().url();
      return route.fulfill(stub);
    });
    await page.goto(`${APP_HOST}/join`);
    await page.getByRole("button", { name: "Create your platform" }).click();
    await expect
      .poll(() => checkout)
      .toContain("/api/service/stripe/checkout/redirect/credits-free-plan/");
    const params = new URL(checkout).searchParams;
    const back = new URL(params.get("redirect_url") ?? "");
    const cancel = new URL(params.get("cancel_url") ?? "");
    expect(back.searchParams.get("app")).toBe("crm");
    expect(back.searchParams.get("redirect-to")).toBe(appUrl);
    expect(cancel.searchParams.get("redirect-to")).toBe(`${appUrl}/join`);
  });

  test("auth-06: the 403 and 404 pages name the problem and offer a way home", async ({ page }) => {
    await page.goto(`${APP_HOST}/error/403`);
    await expect(
      page.getByRole("heading", { level: 1, name: "No access to this platform" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Error 403")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
    await page.goto(`${APP_HOST}/error/404`);
    await expect(page.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("auth-07: an unknown error code falls back to the generic title", async ({ page }) => {
    await page.goto(`${APP_HOST}/error/418`);
    await expect(page.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeVisible(
      { timeout: 30_000 },
    );
    await expect(page.getByText("Please try again.")).toBeVisible();
  });
});

test.describe("Journey 1: Authentication — touch pass", () => {
  test("auth-12: the sign-in landing with nothing in its URL leads to the error page", async ({
    page,
  }) => {
    await page.goto(`${APP_HOST}/sso-login-complete`);
    await expect(page).toHaveURL(/\/error\/400$/, { timeout: 30_000 });
  });
});
