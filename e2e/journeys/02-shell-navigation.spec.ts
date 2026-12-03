/**
 * Journey 2 — Shell and navigation
 *
 * The SDK sidebar rows, the breadcrumb, the collapse toggle, the top bar, the
 * profile menu, English whatever the profile language, the platform chooser,
 * the Admin mode switch, the footer's platform settings, the manifest, the
 * response headers, the declared language, the unnamed-platform label and the
 * page edges.
 * Serial: nav-03, nav-05, nav-06 and nav-15 change shared state and restore it.
 */
import { test, expect } from "../fixtures/crm-test";
import { APP_HOST, PAGES, SDK, personName } from "../fixtures/test-data";
import { alignmentMisses, esc, isVisibleWithin, platformUrl } from "../utils/app";
import { crmSession, makeRecords } from "../utils/records";

test.describe.configure({ mode: "serial" });

test.describe("Journey 2: Shell and Navigation — Admin", () => {
  test.beforeEach(async ({ shell }) => {
    await shell.goto("");
  });

  test("nav-01: admin clicks every sidebar row and reaches its page", async ({ shell, page }) => {
    const org = shell.orgKey;
    for (const [path, title] of PAGES.filter(([p]) => p !== "/notifications")) {
      await shell.navigate(title);
      await expect(page).toHaveURL(new RegExp(`/platform/${encodeURIComponent(org)}${path}/?$`), {
        timeout: 15_000,
      });
      await expect(shell.heading(title)).toBeVisible({ timeout: 60_000 });
    }
  });

  test("nav-02: the breadcrumb roots at the organization and ends at the page", async ({
    shell,
  }) => {
    await shell.navigate("People");
    await expect(shell.heading("People")).toBeVisible({ timeout: 60_000 });
    await expect(shell.breadcrumbRoot(/./)).toBeVisible();
    await expect(shell.breadcrumbRoot(/./)).not.toHaveText(/^\s*$/);
    await expect(shell.breadcrumbCurrent()).toHaveText("People");
  });

  test("nav-03: admin collapses the sidebar to the rail and expands it back", async ({
    shell,
    page,
  }) => {
    const root = page.locator('[data-slot="sidebar"]').first();
    await expect(root).toHaveAttribute("data-state", "expanded");
    try {
      await shell.toggleSidebar.click();
      await expect(root).toHaveAttribute("data-state", "collapsed");
      // The rail keeps the rows reachable by name.
      await expect(shell.navRow("People")).toBeVisible();
    } finally {
      await shell.toggleSidebar.click();
      await expect(root).toHaveAttribute("data-state", "expanded");
    }
  });

  test("nav-04: the profile menu offers Profile, Account and Log Out", async ({ shell }) => {
    await shell.profile.click();
    await expect(shell.menuItem(SDK.logOut)).toBeVisible();
    await expect(shell.menuItem(SDK.profileItem)).toBeVisible();
    await expect(shell.menuItem(SDK.account)).toBeVisible();
    await shell.page.keyboard.press("Escape");
  });

  test("nav-05: with a Spanish profile language, every screen and the SDK's parts stay in English", async ({
    shell,
    page,
  }) => {
    test.setTimeout(180_000);
    try {
      await shell.setLanguage("es");
      await page.reload();
      await expect(shell.heading("Home")).toBeVisible({ timeout: 60_000 });
      await expect(shell.navRow("People")).toBeVisible();
      await expect(shell.footer(SDK.management)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await shell.profile.click();
      await expect(shell.menuItem(SDK.logOut)).toBeVisible();
      await page.keyboard.press("Escape");
      await shell.navigate("Deals");
      await expect(shell.heading("Deals")).toBeVisible({ timeout: 60_000 });
    } finally {
      await shell.setLanguage("en");
    }
  });

  test("nav-06: User mode hides Settings and Management, survives a reload and bounces /settings home, saying why", async ({
    shell,
    page,
  }) => {
    const org = shell.orgKey;
    try {
      await shell.setAdminMode(false);
      await expect(shell.navRow("Settings")).toHaveCount(0);
      await expect(shell.footer(SDK.management)).toHaveCount(0);
      await page.goto(platformUrl(org, "/settings"));
      await page.waitForURL(new RegExp(`/platform/${encodeURIComponent(org)}/?$`), {
        timeout: 30_000,
      });
      await expect(
        shell.toast("Settings is for admins in Admin mode and CRM Managers."),
      ).toBeVisible();
      await expect(shell.adminMode).toHaveAttribute("aria-checked", "false");
      await expect(shell.navRow("Settings")).toHaveCount(0);
    } finally {
      await shell.goto("");
      await shell.setAdminMode(true);
      await expect(shell.navRow("Settings")).toBeVisible();
    }
  });

  test("nav-17: admin in User mode finds the member's profile menu, with no Account", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    try {
      await shell.setAdminMode(false);
      await shell.profile.click();
      await expect(shell.menuItem(SDK.profileItem)).toBeVisible();
      await expect(shell.menuItem(SDK.logOut)).toBeVisible();
      await expect(shell.menuItem(SDK.account)).toHaveCount(0);
      await page.keyboard.press("Escape");
    } finally {
      await shell.goto("");
      await shell.setAdminMode(true);
    }
  });

  test("nav-18: admin's desktop shell has the sidebar's own toggle only, none in the top bar", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    const bar = page.locator("header").filter({
      has: page.getByRole("navigation", { name: "Breadcrumb" }),
    });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button", { name: "Toggle sidebar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Collapse|Expand) sidebar$/ })).toHaveCount(1);
  });

  test("nav-19: admin's one click on the Admin mode switch, as soon as a page shows, changes the mode", async ({
    shell,
    page,
  }) => {
    const org = await shell.goto("");
    try {
      // No wait for the page to settle: the first moment the switch can be clicked.
      for (const [path, mode] of [
        ["/people", "false"],
        ["/deals", "true"],
      ] as const) {
        await page.goto(platformUrl(org, path));
        await shell.adminMode.click();
        await expect(shell.adminMode).toHaveAttribute("aria-checked", mode);
      }
    } finally {
      await shell.goto("");
      await shell.setAdminMode(true);
    }
  });

  test("nav-20: admin finds every sidebar row and favorite a link to its page", async ({
    shell,
    page,
    lists,
    dialogs,
    record,
  }) => {
    const org = await shell.goto("");
    for (const [path, title] of PAGES.filter(([p]) => p !== "/notifications"))
      await expect(shell.navRow(title)).toHaveAttribute(
        "href",
        new RegExp(`/platform/${esc(org)}${path}$`),
      );
    const { person } = await makeRecords(page, lists, dialogs);
    await page.goto(person);
    const name = (await record.main.locator("h1").innerText()).trim();
    await record.favorite.click();
    const star = shell.sidebar.getByRole("link", { name: new RegExp(esc(name)) });
    await expect(star).toHaveAttribute("href", new URL(person, APP_HOST).pathname);
    await record.favorite.click();
    await expect(star).toHaveCount(0, { timeout: 20_000 });
  });

  test("nav-21: admin with more than eight favorites finds Favorites ending in Show N more, which lists the rest", async ({
    shell,
    page,
  }) => {
    const { api, headers } = await crmSession(page, shell);
    const starred: string[] = [];
    for (let i = 0; i < 9; i++) {
      const made = await page.request.post(`${api}/persons/`, {
        headers,
        data: { name: personName() },
      });
      expect(made.status()).toBe(201);
      const { id } = (await made.json()) as { id: string };
      const star = await page.request.post(`${api}/favorites/`, { headers, data: { person: id } });
      expect(star.status()).toBe(201);
      starred.push(String(((await star.json()) as { id: number }).id));
    }
    try {
      await shell.goto("");
      const more = shell.sidebar.getByRole("button", { name: /^Show \d+ more$/ });
      await expect(more).toBeVisible({ timeout: 30_000 });
      const before = await shell.sidebar.locator('a[href*="/people/"]').count();
      await more.click();
      await expect(more).toHaveCount(0);
      await expect
        .poll(() => shell.sidebar.locator('a[href*="/people/"]').count(), { timeout: 20_000 })
        .toBeGreaterThan(before);
    } finally {
      for (const id of starred) await page.request.delete(`${api}/favorites/${id}/`, { headers });
    }
  });

  test("nav-07: the footer's Management opens the organization settings on Management, not a page", async ({
    shell,
    page,
  }) => {
    const org = shell.orgKey;
    await shell.footer(SDK.management).click();
    await expect(
      shell.settings.getByRole("heading", { name: SDK.management, exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).pathname.replace(/\/$/, "")).toBe(
      `/platform/${encodeURIComponent(org)}`,
    );
    await page.keyboard.press("Escape");
  });

  test("nav-08: the footer's Secrets, API and Advanced open the organization settings on their page and Support links out", async ({
    shell,
    page,
  }) => {
    const rail = shell.settings.getByRole("navigation", { name: SDK.settings, exact: true });
    const opened: string[] = [];
    // API follows a permission; Secrets and Advanced are every admin's.
    for (const name of [SDK.secrets, SDK.api, SDK.advanced]) {
      if (!(await isVisibleWithin(shell.footer(name), 2_000))) continue;
      opened.push(name);
      await shell.footer(name).click();
      await expect(shell.settings.getByRole("heading", { name, exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(rail.getByRole("button", { name, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await page.keyboard.press("Escape");
      await expect(shell.settings).toBeHidden();
      // A row clicked while the sheet is still unmounting opens nothing (measured): let it settle.
      await page.waitForTimeout(750);
    }
    expect(opened).toEqual(expect.arrayContaining([SDK.secrets, SDK.advanced]));
    await expect(shell.sidebar.getByRole("link", { name: SDK.support })).toHaveAttribute(
      "href",
      /^https?:\/\//,
    );
  });

  test("nav-09: the top bar holds the Admin mode switch, the bell and the profile in the OS's order, 64 px tall, without overflow", async ({
    shell,
    page,
  }) => {
    // The dashboard's cards have headers of their own; the top bar is the first.
    const header = page.locator("header").first();
    const lefts: number[] = [];
    for (const control of [shell.adminMode, shell.bell, shell.profile]) {
      await expect(header.locator(control)).toBeVisible();
      lefts.push((await control.boundingBox())!.x);
    }
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    // Language is the Profile dialog's, as in the OS: the bar has no select.
    await expect(header.getByRole("combobox")).toHaveCount(0);
    const [height, scroll, client] = await header.evaluate((el) => [
      el.getBoundingClientRect().height,
      el.scrollWidth,
      el.clientWidth,
    ]);
    expect(height).toBe(64);
    expect(scroll).toBeLessThanOrEqual(client);
  });

  test("nav-10: Organizations opens the sign-in app's chooser in its own tab and this tab stays put", async ({
    shell,
    page,
  }) => {
    const org = shell.orgKey;
    const before = page.url();
    await shell.profile.click();
    // The row that names the organization is a label, not a picker.
    await expect(page.getByRole("menu").getByRole("combobox")).toHaveCount(0);
    const [chooser] = await Promise.all([
      page.context().waitForEvent("page", { timeout: 20_000 }),
      shell.menuItem(SDK.organizations).click(),
    ]);
    await chooser.waitForURL((url) => url.pathname === "/me", {
      waitUntil: "commit",
      timeout: 20_000,
    });
    const asked = new URL(chooser.url()).searchParams;
    expect(asked.get("action")).toBe("switch-tenant");
    expect(asked.get("popup")).toBe("1");
    expect(asked.get("tenant")).toBe(org);
    expect(asked.get("redirect-to")).toBe(new URL(APP_HOST).origin);
    // Nobody picks: closing the chooser is no switch, and the app remembers where the user was.
    await chooser.close();
    expect(page.url()).toBe(before);
    expect(await page.evaluate(() => sessionStorage.getItem("crm_switch_from"))).toBe(org);
  });
  test("nav-15: admin on an unnamed platform reads Platform and its short key in the breadcrumb, the profile and the switch-back message", async ({
    shell,
    page,
  }) => {
    const org = shell.orgKey;
    const named = (t: { key: string }) => t.key === org;
    // A platform with no name: the platform list the sign-in stored and the SDK refetches.
    await page.route("**/api/core/users/platforms/**", async (route) => {
      const response = await route.fetch();
      const list = (await response.json()) as { key: string }[];
      await route.fulfill({
        response,
        json: list.map((t) => (named(t) ? { ...t, platform_name: "", name: "" } : t)),
      });
    });
    const left = "2c0da5f7216d4b639f7a2b200307ebd2";
    await page.evaluate(
      ({ org, left }) => {
        const tenants = JSON.parse(localStorage.getItem("tenants") ?? "[]") as { key: string }[];
        localStorage.setItem(
          "tenants",
          JSON.stringify(
            tenants.map((t) => (t.key === org ? { ...t, platform_name: "", name: "" } : t)),
          ),
        );
        // Bounced here from a platform known only by its generated key.
        sessionStorage.setItem("crm_switch_from", left);
        sessionStorage.setItem("crm_switched_back_from", left);
      },
      { org, left },
    );
    await page.reload();
    const short = /^[0-9a-f]{20,}$/i.test(org) ? org.slice(0, 8) : org;
    const label = `Platform ${short}`;
    await expect(shell.breadcrumb).toContainText(label, { timeout: 60_000 });
    await expect(
      shell.toast(`You can’t see CRM data in Platform 2c0da5f7, so you’re in ${label} now.`),
    ).toBeVisible();
    await shell.profile.click();
    await expect(page.getByRole("menu")).toContainText(label);
    await page.keyboard.press("Escape");
    await expect(page.getByText("Organization", { exact: true })).toHaveCount(0);
  });

  test("nav-16: on every page route, the header, the toolbar and the first row start on one left edge and the right cluster ends on its twin", async ({
    shell,
    lists,
    dialogs,
    page,
  }) => {
    test.setTimeout(300_000);
    const misses: string[] = [];
    const measure = async (where: string) => {
      // The check measures from the page's title: a page without one would pass unmeasured.
      await expect(page.locator("#main-content h1")).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      // A loaded page: a loading screen is the spinner centred, never a row.
      await expect(page.locator("#main-content output")).toHaveCount(0, { timeout: 30_000 });
      for (const miss of await alignmentMisses(page)) misses.push(`${where}: ${miss}`);
    };
    for (const [path] of PAGES) {
      await shell.goto(path);
      await measure(path || "/");
    }
    // The record pages, on records of their own that the end-of-run sweep deletes.
    const records = await makeRecords(page, lists, dialogs);
    for (const path of Object.values(records)) {
      await page.goto(`${APP_HOST}${path}`);
      await measure(path);
    }
    // fixme: the SDK's NotificationDisplay paints its inbox list from the main column's edge
    // (web-containers 2.6.0); the SDK won't change, so the spec lists it (FR-027).
    const sdkInbox = /^\/notifications: div\.flex\.min-h-0\.flex-1 starts at 0, /;
    expect(misses.filter((miss) => !sdkInbox.test(miss))).toEqual([]);
  });
});

test.describe("Journey 2: Shell and Navigation — touch pass", () => {
  test("nav-11: the browser tab names the page, the record and the not-found page", async ({
    shell,
    lists,
    page,
  }) => {
    const org = await shell.goto("/people");
    await expect(page).toHaveTitle("People · ibl.ai/crm", { timeout: 30_000 });
    const people = lists("people");
    const first = people.rows.nth(1).getByRole("link").first();
    await expect(first).toBeVisible({ timeout: 30_000 });
    await first.click();
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    // "Person" stands in until the record loads.
    await expect(shell.breadcrumbCurrent()).not.toHaveText("Person", { timeout: 30_000 });
    const name = (await shell.breadcrumbCurrent().innerText()).trim();
    await expect(page).toHaveTitle(`${name} · ibl.ai/crm`, { timeout: 30_000 });
    await shell.navigate("Deals");
    await expect(page).toHaveTitle("Deals · ibl.ai/crm", { timeout: 30_000 });
    await page.goto(platformUrl(org, "/no-such-page"));
    await expect(page).toHaveTitle("Not found · ibl.ai/crm", { timeout: 30_000 });
  });
});

test.describe("Journey 2: Shell and Navigation — Visitor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("nav-12: visitor finds the web app manifest naming the CRM, its icons and the page's one theme colour", async ({
    request,
    page,
  }) => {
    const response = await request.get(`${APP_HOST}/manifest.webmanifest`);
    expect(response.status()).toBe(200);
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      name: "ibl.ai/crm",
      short_name: "CRM",
      start_url: "/",
      display: "standalone",
    });
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(["256x256", "1024x1024"]);
    for (const icon of manifest.icons as { src: string }[])
      expect((await request.get(`${APP_HOST}${icon.src}`)).status()).toBe(200);
    await page.goto(`${APP_HOST}/join`);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      "/manifest.webmanifest",
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      manifest.theme_color,
    );
  });

  test("nav-13: visitor gets the security headers on every response and an enforced content policy on pages", async ({
    request,
  }) => {
    for (const path of ["/", "/join", "/no-such-page", "/manifest.webmanifest", "/icon-256.png"]) {
      const headers = (await request.get(`${APP_HOST}${path}`, { maxRedirects: 0 })).headers();
      expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["x-frame-options"], path).toBe("DENY");
      expect(headers["permissions-policy"], path).toBe("camera=(), geolocation=(), payment=()");
    }
    for (const path of ["/", "/join", "/no-such-page"]) {
      const headers = (await request.get(`${APP_HOST}${path}`, { maxRedirects: 0 })).headers();
      expect(headers["content-security-policy-report-only"], path).toBeUndefined();
      expect(headers["content-security-policy"], path).toMatch(/'nonce-[^']+'/);
      expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    }
  });

  test("nav-14: visitor's every page declares English as its language", async ({
    request,
    page,
  }) => {
    for (const path of ["/", "/join", "/error/403", "/no-such-page", "/platform/main/people"]) {
      const html = await (await request.get(`${APP_HOST}${path}`, { maxRedirects: 0 })).text();
      expect(html, path).toMatch(/<html[^>]*\slang="en"/);
    }
    await page.goto(`${APP_HOST}/join`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
