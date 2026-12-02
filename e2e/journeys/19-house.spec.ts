/**
 * Journey 19 — House journeys
 *
 * The first-run paths of an ibl.ai official app (/iblai-vibe-house-journeys),
 * the SIS's H1–H16 as house-01…house-16: a user whose only organization is
 * the community one (house-01, -02, -12, -13, -14), a visitor on one they do
 * not belong to (house-03, -04, -09), an admin's first run (house-05, -06,
 * -10, -11), a member's (house-07, -08), the session a $0 checkout returns to
 * (house-15) and the credit menu's plan picker (house-16). Organization-wide
 * state is served with page.route and never written; the accounts' own
 * metadata writes are answered by the route too, so they stay fresh.
 */
import { test, expect } from "../fixtures/crm-test";
import { APP_HOST, MEMBER_EMAIL, MEMBER_PASSWORD, SDK } from "../fixtures/test-data";
import { Dialogs } from "../page-objects/dialogs.page";
import { ListPage } from "../page-objects/list.page";
import { Shell } from "../page-objects/shell.page";
import { esc, gotoHome, heading, platformUrl } from "../utils/app";
import type { Page } from "@playwright/test";

const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
const APP = process.env.NEXT_PUBLIC_IBL_PLATFORM || "crm";
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://crm.iblai.me").replace(/\/+$/, "");
const stamp = Date.now().toString(36);
// Answers a navigation the test only inspects; a 204 never commits, and a click waits for it.
const stub = { contentType: "text/html", body: "<title>stub</title>" };
const noMember = !MEMBER_EMAIL || !MEMBER_PASSWORD;
const NO_MEMBER =
  "no member account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one";

const home = (org: string) => new RegExp(`/platform/${esc(org)}/?(\\?|#|$)`);
const onboarding = (org: string) => new RegExp(`/platform/${esc(org)}/onboarding(/|\\?|#|$)`);

/** web-utils reads an organization's metadata from the membership list: serve `edit` there too. */
async function editListedMetadata(
  page: Page,
  edit: (metadata: Record<string, unknown>) => Record<string, unknown>,
) {
  await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
    const res = await route.fetch();
    const all = (await res.json()) as { key: string; metadata?: Record<string, unknown> }[];
    await route.fulfill({
      response: res,
      json: all.map((p) => (p.key === MAIN ? p : { ...p, metadata: edit(p.metadata ?? {}) })),
    });
  });
}

/**
 * The member's session, told it belongs to the community organization only —
 * in storage and by the membership lists, which the SDK re-reads on every load.
 */
async function mainOnly(page: Page) {
  const entry = {
    key: MAIN,
    org: MAIN,
    platform_name: "ibl.ai",
    is_admin: false,
    show_paywall: true,
  };
  await page.route(/\/api\/ibl\/users\/manage\/platform\//, (route) =>
    route.fulfill({ json: [entry] }),
  );
  await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
    const res = await route.fetch();
    const all = (await res.json()) as { key: string }[];
    await route.fulfill({ response: res, json: all.filter((p) => p.key === MAIN) });
  });
  await page.addInitScript((only: typeof entry) => {
    localStorage.setItem("tenants", JSON.stringify([only]));
    localStorage.setItem("tenant", only.key);
    localStorage.setItem("current_tenant", JSON.stringify(only));
  }, entry);
}

// An organization answer still in flight when a test ends must not fail the next one.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 19: House — a user whose only organization is the community one", () => {
  test.skip(noMember, NO_MEMBER);
  test.beforeEach(async ({ memberPage }) => {
    await mainOnly(memberPage);
  });

  test("house-01: lands on the community platform inside the shell, with the admin cluster shown", async ({
    memberPage,
  }) => {
    await memberPage.goto(`${APP_HOST}/`);
    await expect(memberPage).toHaveURL(home(MAIN), { timeout: 30_000 });
    await expect(memberPage.getByRole("button", { name: "Management" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("house-12: the community platform shows the sample: the admin rows, a filled People list and the notice", async ({
    memberPage,
  }) => {
    await memberPage.goto(platformUrl(MAIN, "/people"));
    await expect(memberPage.getByTestId("sample-notice")).toContainText("sample data", {
      timeout: 30_000,
    });
    await expect(heading(memberPage, "People")).toBeVisible({ timeout: 60_000 });
    await expect(memberPage.getByText("Ava Thompson").first()).toBeVisible({ timeout: 30_000 });
    // The admin row goes through to the sample's own setup.
    await new Shell(memberPage).navRow("Settings").click();
    await expect(heading(memberPage, "Settings")).toBeVisible({ timeout: 60_000 });
    await expect(
      memberPage.locator("#main-content").getByText("Sales", { exact: true }).first(),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("house-13: a new tag on the sample opens the plan picker", async ({ memberPage }) => {
    const tags = new ListPage(memberPage, "tags", new Shell(memberPage));
    await memberPage.goto(platformUrl(MAIN, "/tags"));
    await expect(heading(memberPage, "Tags")).toBeVisible({ timeout: 60_000 });
    await tags.newButton.click();
    await new Dialogs(memberPage).createTag("E2E Sample Tag");
    await expect(memberPage.getByRole("dialog", { name: SDK.planPicker })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("house-14: the plan picker a write opened offers Choose Free, this app's $0 checkout", async ({
    memberPage,
  }) => {
    let checkout = "";
    await memberPage.route(/credits-free-plan/, (route) => {
      checkout = route.request().url();
      return route.fulfill(stub);
    });
    const people = new ListPage(memberPage, "people", new Shell(memberPage));
    await memberPage.goto(platformUrl(MAIN, "/people"));
    await expect(people.row("Ava Thompson").first()).toBeVisible({ timeout: 60_000 });
    await people.newButton.click();
    await new Dialogs(memberPage).createPerson({ name: "E2E Sample Visitor" });
    await memberPage
      .getByRole("dialog", { name: SDK.planPicker })
      .getByRole("button", { name: "Choose Free" })
      .click({ timeout: 15_000 });
    await expect
      .poll(() => checkout)
      .toContain("/api/service/stripe/checkout/redirect/credits-free-plan/");
    const back = new URL(new URL(checkout).searchParams.get("redirect_url") ?? "");
    expect(back.searchParams.get("app")).toBe(APP);
    expect(back.searchParams.get("redirect-to")).toBe(APP_URL);
  });

  test("house-02: a trial-gated click opens the SDK's plan picker, and Escape closes it", async ({
    memberPage,
  }) => {
    await memberPage.goto(platformUrl(MAIN));
    await memberPage.getByRole("button", { name: "Management" }).click({ timeout: 30_000 });
    const dialog = memberPage.getByRole("dialog", { name: SDK.planPicker });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await memberPage.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
});

test.describe("Journey 19: House — a visitor on an organization they do not belong to", () => {
  test.skip(noMember, NO_MEMBER);
  const stranger = `e2e-nowhere-${stamp}`;

  test("house-03: the platform is previewed, and Join goes to the auth page's join for it", async ({
    memberPage,
  }) => {
    let joinUrl = "";
    await memberPage.route(/\/join\?tenant=/, (route) => {
      joinUrl = route.request().url();
      return route.fulfill(stub);
    });
    await memberPage.goto(platformUrl(stranger));
    const preview = memberPage.getByTestId("organization-preview");
    await expect(preview).toBeVisible({ timeout: 30_000 });
    await expect(preview).toContainText(stranger);
    await preview.getByRole("button", { name: `Join ${stranger}` }).click();
    await expect.poll(() => joinUrl).toContain(`tenant=${stranger}`);
    expect(new URL(joinUrl).searchParams.get("redirect-to")).toContain(`/platform/${stranger}`);
  });

  test("house-04: Create Your Own Platform is ibl.ai's $0 sign-up with this app nested in the return address", async ({
    memberPage,
  }) => {
    let checkout = "";
    await memberPage.route(/credits-free-plan/, (route) => {
      checkout = route.request().url();
      return route.fulfill(stub);
    });
    await memberPage.goto(platformUrl(stranger));
    await memberPage
      .getByTestId("organization-preview")
      .getByRole("button", { name: "Create Your Own Platform" })
      .click({ timeout: 30_000 });
    await expect
      .poll(() => checkout)
      .toContain("/api/service/stripe/checkout/redirect/credits-free-plan/");
    const back = new URL(new URL(checkout).searchParams.get("redirect_url") ?? "");
    expect(back.searchParams.get("redirect-to")).toBe(APP_URL);
  });

  test("house-09: Back to My Platform leaves the preview for the user's own platform home", async ({
    memberPage,
  }) => {
    await memberPage.goto(platformUrl(stranger));
    await memberPage
      .getByTestId("organization-preview")
      .getByRole("link", { name: "Back to My Platform" })
      .click({ timeout: 30_000 });
    await memberPage.waitForURL(
      (url) => /\/platform\/[^/?#]+/.test(url.pathname) && !url.pathname.includes(stranger),
      { timeout: 30_000 },
    );
    await expect(heading(memberPage, "Home")).toBeVisible({ timeout: 60_000 });
  });
});

test.describe("Journey 19: House — an admin's first run", () => {
  test("house-05: a readably keyed platform is not asked its name: the first run is sector, team, done, and the home holds afterwards", async ({
    page,
  }) => {
    // The admin's record: never completed on read, every write kept here.
    const records: Record<string, unknown>[] = [];
    await page.route(/\/api\/core\/users\/platform-metadata\//, (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({ json: { username: "", platform_key: "", metadata: {} } });
      }
      const sent = route.request().postDataJSON() as { metadata?: Record<string, unknown> };
      records.push(sent.metadata ?? {});
      return route.fulfill({
        json: { username: "", platform_key: "", metadata: sent.metadata ?? {} },
      });
    });
    // The organization's metadata read without its sector; a write stays here.
    const sectors: unknown[] = [];
    await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\//, async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        const res = await route.fetch();
        const body = (await res.json()) as { metadata?: Record<string, unknown> };
        const { sector: _unset, ...rest } = body.metadata ?? {};
        return route.fulfill({ response: res, json: { ...body, metadata: rest } });
      }
      const sent = req.postDataJSON() as { metadata?: { sector?: unknown } };
      sectors.push(sent.metadata?.sector);
      return route.fulfill({ json: { metadata: sent.metadata ?? {} } });
    });
    await editListedMetadata(page, ({ sector: _unset, ...rest }) => rest);
    const renames: unknown[] = [];
    await page.route(/\/api\/core\/platform\/$/, (route) => {
      renames.push(route.request().postDataJSON());
      return route.fulfill({ json: {} });
    });

    const org = await gotoHome(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 30_000 });
    await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 30_000 });
    // Outside the app's shell, full screen (FR-103): no sidebar, no top bar.
    await expect(new Shell(page).nav).toHaveCount(0);
    await expect(new Shell(page).breadcrumb).toHaveCount(0);
    // The key is readable, so the name is known and the sector opens the flow.
    await expect(page.getByLabel("Organization name")).toHaveCount(0);
    await page.getByRole("radio", { name: "Higher Education" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Invite your team" })).toBeVisible();
    await page.getByRole("button", { name: /^(Continue|Skip for now)$/ }).click();
    await expect(page.getByTestId("onboarding-final-step")).toContainText("All Set", {
      timeout: 15_000,
    });
    await page.getByRole("button", { name: "Complete" }).click();
    await expect(page).toHaveURL(home(org), { timeout: 30_000 });
    // The record read still says "not completed": the home holds anyway.
    await page.waitForTimeout(5_000);
    await expect(page).toHaveURL(home(org));
    await expect(page.getByTestId("onboarding-page")).toHaveCount(0);
    expect(renames).toEqual([]);
    expect(sectors).toEqual(["higher_education"]);
    expect(records.at(-1)).toMatchObject({
      onboarding: { completed: true, sector: "higher_education", version: 1 },
    });
  });

  test("house-06: an admin who finished it stays home", async ({ page }) => {
    await page.route(/\/api\/core\/users\/platform-metadata\//, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { username: "", platform_key: "", metadata: { onboarding: { completed: true } } },
          })
        : route.continue(),
    );
    const org = await gotoHome(page);
    await expect(page).toHaveURL(home(org), { timeout: 30_000 });
    await expect(page.locator("main")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("onboarding-page")).toHaveCount(0);
  });

  test("house-11: a named platform whose sector is set gets only the team step and the finish", async ({
    page,
  }) => {
    await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\//, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: Record<string, unknown> };
      return route.fulfill({
        response: res,
        json: { ...body, metadata: { ...body.metadata, sector: "k12" } },
      });
    });
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/onboarding?flow=admin"));
    await expect(page.getByRole("heading", { name: "Invite your team" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 1 of 2");
    await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  });

  test("house-10: Management › Onboarding opens for the admin, its agent links based on this app's onboarding route", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    await expect(heading(page, "Home")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Management", exact: true }).click();
    const management = page.getByRole("dialog").filter({ hasText: "Management" }).first();
    await management
      .getByRole("tab", { name: "Onboarding" })
      .or(management.getByRole("button", { name: "Onboarding", exact: true }))
      .first()
      .click();
    // The copyable link shows once an agent is picked; until then the tab says so.
    const link = management.locator("code").filter({ hasText: "/onboarding/" }).first();
    const empty = management.getByText("No onboarding agent yet");
    await expect(link.or(empty).first()).toBeVisible({ timeout: 30_000 });
    if (await link.isVisible()) {
      expect(await link.textContent()).toMatch(
        new RegExp(`^${esc(APP_HOST)}/platform/${esc(encodeURIComponent(org))}/onboarding/`),
      );
    } else {
      test.info().annotations.push({
        type: "note",
        description: "no onboarding agent picked on this organization: the link base is not shown",
      });
    }
    await page.keyboard.press("Escape");
  });
});

test.describe("Journey 19: House — a member's first run", () => {
  test.skip(noMember, NO_MEMBER);

  test("house-07: a member is sent to the platform's form, answers it, sees the final step and lands home", async ({
    memberPage,
  }) => {
    const form = {
      version: 1,
      enabled: true,
      title: "Welcome",
      sections: [
        {
          key: "about",
          title: "About you",
          fields: [{ key: "role", type: "text", label: "Your role", required: true }],
        },
      ],
      agents: [],
    };
    // The organization's metadata, with the form added on every read and the
    // member's answers kept once written — nothing reaches the platform.
    let written: Record<string, unknown> = {};
    await memberPage.route(/\/api\/core\/orgs\/[^/]+\/metadata\//, async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        const res = await route.fetch();
        const body = (await res.json()) as { metadata?: Record<string, unknown> };
        return route.fulfill({
          response: res,
          json: { ...body, metadata: { ...body.metadata, ...written, user_onboarding_form: form } },
        });
      }
      const sent = req.postDataJSON() as { metadata?: Record<string, unknown> } | null;
      written = sent?.metadata ?? sent ?? {};
      return route.fulfill({ json: { metadata: written } });
    });
    await editListedMetadata(memberPage, (metadata) => ({
      ...metadata,
      ...written,
      user_onboarding_form: form,
    }));
    const org = await gotoHome(memberPage);
    await expect(memberPage).toHaveURL(onboarding(org), { timeout: 30_000 });
    await expect(memberPage.getByLabel("Your role")).toBeVisible({ timeout: 30_000 });
    // Outside the app's shell, full screen (FR-103): no sidebar, no top bar.
    await expect(new Shell(memberPage).nav).toHaveCount(0);
    await expect(new Shell(memberPage).breadcrumb).toHaveCount(0);
    await memberPage.getByLabel("Your role").fill("Member");
    await memberPage.getByRole("button", { name: /^(Submit|Continue)$/ }).click();
    await expect(memberPage.getByTestId("onboarding-final-step")).toContainText("All Set", {
      timeout: 15_000,
    });
    await memberPage.getByRole("button", { name: "Continue" }).click();
    await expect(memberPage).toHaveURL(home(org), { timeout: 30_000 });
  });

  test("house-08: with nothing configured, /onboarding says so and Continue goes home", async ({
    memberPage,
  }) => {
    const org = await gotoHome(memberPage);
    await memberPage.goto(platformUrl(org, "/onboarding"));
    const empty = memberPage.getByTestId("user-onboarding-empty");
    await expect(empty).toBeVisible({ timeout: 30_000 });
    await empty.getByRole("button").click();
    await expect(memberPage).toHaveURL(home(org), { timeout: 30_000 });
  });
});

test.describe("Journey 19: House — the session a $0 checkout returns to", () => {
  test("house-15: still on the community platform while the platform lists their own, the SDK moves them to it", async ({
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
    await page.goto(`${APP_HOST}/`);
    await page.waitForURL(/\/login\/complete\?/, { timeout: 30_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(own);
  });
});

test.describe("Journey 19: House — the credit menu's plan picker", () => {
  test("house-16: Change Plan opens the plan picker, whose pricing page returns through the sign-in app", async ({
    page,
  }) => {
    let session = "";
    // The admin's organization behind the paywall, on a plan: the badge offers Change Plan.
    await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
      const res = await route.fetch();
      const all = (await res.json()) as { key: string }[];
      await route.fulfill({
        response: res,
        json: all.map((p) => (p.key === MAIN ? p : { ...p, show_paywall: true })),
      });
    });
    await page.route(/\/api\/billing\/account\//, (route) =>
      route.fulfill({
        json: {
          platform_key: new URL(route.request().url()).searchParams.get("platform_key"),
          available_credits: 100,
          has_credits: true,
          plan_key: "free",
          plan_name: "Free",
        },
      }),
    );
    // Answered like the platform answers a refused return, so nothing navigates.
    await page.route(/\/stripe\/pricing-page-session\//, (route) => {
      session = route.request().url();
      return route.fulfill({ status: 400, json: { redirect_url: "stubbed" } });
    });
    const own = await gotoHome(page);
    // The badge reads the stored membership this first load wrote.
    await page.goto(platformUrl(own));
    const shell = new Shell(page);
    await expect(shell.credits).toBeVisible({ timeout: 30_000 });
    // With the badge on, the bar reads Admin mode switch, credits, bell: the OS's order.
    const lefts: number[] = [];
    for (const control of [shell.adminMode, shell.credits, shell.bell]) {
      lefts.push((await control.boundingBox())!.x);
    }
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    await shell.credits.click();
    await page.getByRole("button", { name: SDK.changePlan, exact: true }).click();
    await expect(
      page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: SDK.planPicker }) }),
    ).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => session).toContain("/stripe/pricing-page-session/");
    const back = new URL(new URL(session).searchParams.get("redirect_url") ?? "");
    expect(back.searchParams.get("app")).toBe(APP);
    expect(back.searchParams.get("redirect-to")).toBe(APP_URL);
  });
});
