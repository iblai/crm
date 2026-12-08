/**
 * Journey 18 — Sample data on the community organization
 *
 * A user who belongs to no organization but the community one browses the CRM
 * on its sample data: the notice, sample rows on every list and record, the
 * admin surface, and a write that opens the upgrade dialog instead of reaching
 * the platform. The member's session is told it belongs to `main` alone, in
 * storage and by the routed membership lists. Nothing reaches the checkout:
 * smp-06 answers it locally.
 */
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "../fixtures/crm-test";
import { MEMBER_EMAIL, MEMBER_PASSWORD, SDK } from "../fixtures/test-data";
import { Dialogs } from "../page-objects/dialogs.page";
import { ListPage } from "../page-objects/list.page";
import { Shell } from "../page-objects/shell.page";
import { platformUrl } from "../utils/app";
import type { Page } from "@playwright/test";

const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
/** The installed web-containers declares the upgrade dialog's `checkoutUrl` (iblai-web-frontend#2195). */
const sdkHasCheckoutUrl = fs
  .readFileSync(
    path.resolve(__dirname, "../../node_modules/@iblai/web-containers/dist/index.d.ts"),
    "utf8",
  )
  .includes("checkoutUrl");

test.skip(
  !MEMBER_EMAIL || !MEMBER_PASSWORD,
  "no member account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one",
);

/** The member's session, told it belongs to the community organization only. */
async function onMain(page: Page) {
  const entry = { key: MAIN, org: MAIN, platform_name: "ibl.ai", is_admin: false };
  await page
    .context()
    .route(/\/api\/ibl\/users\/manage\/platform\//, (route) => route.fulfill({ json: [entry] }));
  // The list newer web-utils reads: the member's real memberships, `main` alone kept.
  await page.context().route(/\/api\/core\/users\/platforms\//, async (route) => {
    const res = await route.fetch();
    const all = (await res.json()) as { key: string }[];
    await route.fulfill({ response: res, json: all.filter((p) => p.key === MAIN) });
  });
  await page.context().addInitScript((only: typeof entry) => {
    localStorage.setItem("tenants", JSON.stringify([only]));
    localStorage.setItem("tenant", only.key);
    localStorage.setItem("current_tenant", JSON.stringify(only));
  }, entry);
  await page.goto(platformUrl(MAIN));
  await expect(page.getByTestId("sample-notice")).toBeVisible({ timeout: 60_000 });
}

test.describe("Journey 18: Sample Data — the community organization", () => {
  test("smp-01: home carries the sample notice and the sample's recent deals", async ({
    memberPage,
  }) => {
    await onMain(memberPage);
    await expect(memberPage.getByTestId("sample-notice")).toContainText("sample data");
    await expect(
      memberPage.getByTestId("sample-notice").getByRole("button", { name: "Create Your Platform" }),
    ).toBeVisible();
    await expect(memberPage.locator("#main-content")).toContainText("Advisory retainer", {
      timeout: 30_000,
    });
  });

  test("smp-02: People lists the sample people and a person's record opens", async ({
    memberPage,
  }) => {
    await onMain(memberPage);
    const shell = new Shell(memberPage);
    const people = new ListPage(memberPage, "people", shell);
    await memberPage.goto(platformUrl(MAIN, "/people"));
    await expect(people.row("Ava Thompson").first()).toBeVisible({ timeout: 30_000 });
    await people.open("Ava Thompson");
    await memberPage.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect(memberPage.locator("#main-content")).toContainText("Alder Health", {
      timeout: 30_000,
    });
  });

  test("smp-03: Organizations, Deals, Activities and Tags show the sample's rows", async ({
    memberPage,
  }) => {
    await onMain(memberPage);
    const main = memberPage.locator("#main-content");
    for (const [route, text] of [
      ["/organizations", "Harborview Clinics"],
      ["/deals", "Telehealth pilot"],
      ["/activities", "Contract walkthrough"],
      ["/tags", "Enterprise"],
    ] as const) {
      await memberPage.goto(platformUrl(MAIN, route));
      await expect(main).toContainText(text, { timeout: 30_000 });
    }
  });

  test("smp-04: creating a person opens the plan picker alone, and reaches no platform", async ({
    memberPage,
  }) => {
    const writes: string[] = [];
    memberPage.on("request", (req) => {
      if (/\/dm\/api\/crm\//.test(req.url()) && req.method() !== "GET") writes.push(req.url());
    });
    await onMain(memberPage);
    const shell = new Shell(memberPage);
    const people = new ListPage(memberPage, "people", shell);
    await memberPage.goto(platformUrl(MAIN, "/people"));
    await expect(people.row("Ava Thompson").first()).toBeVisible({ timeout: 30_000 });
    await people.newButton.click();
    await new Dialogs(memberPage).createPerson({ name: "E2E Sample Visitor" });
    await expect(memberPage.getByRole("dialog", { name: SDK.planPicker })).toBeVisible({
      timeout: 15_000,
    });
    // No failure toast beside it (FR-100): it would show within the same second.
    await memberPage.waitForTimeout(1_500);
    await expect(memberPage.locator("[data-sonner-toast]")).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test("smp-07: Find leads shows the sample's search and its people, and a search opens the plan picker alone", async ({
    memberPage,
  }) => {
    const sent: string[] = [];
    memberPage.on("request", (req) => {
      if (
        /\/dm\/api\/crm\/|\/agent\/chat\/|\/sessions\/$/.test(req.url()) &&
        req.method() !== "GET"
      )
        sent.push(req.url());
    });
    await onMain(memberPage);
    const shell = new Shell(memberPage);
    await shell.navRow("Find leads").click();
    await memberPage.waitForURL(/\/leads$/, { timeout: 30_000 });
    await memberPage.getByRole("link", { name: /How to Use Claude/ }).click();
    await expect(memberPage.getByRole("link", { name: "Sara Lindqvist" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      memberPage.getByText("Last search: 1 new in People, 3 already there, 4 left out"),
    ).toBeVisible();
    await memberPage.getByRole("link", { name: "New search" }).click();
    await memberPage.getByLabel("Course").fill("How to Use Claude");
    await memberPage.getByRole("button", { name: "Find leads" }).click();
    await expect(memberPage.getByRole("dialog", { name: SDK.planPicker })).toBeVisible({
      timeout: 15_000,
    });
    await memberPage.waitForTimeout(1_500);
    await expect(memberPage.locator("[data-sonner-toast]")).toHaveCount(0);
    expect(sent).toEqual([]);
  });

  test("smp-05: the sample is everyone's to administer: the Settings row and the Admin mode switch", async ({
    memberPage,
  }) => {
    await onMain(memberPage);
    const shell = new Shell(memberPage);
    await expect(shell.navRow("People")).toBeVisible({ timeout: 30_000 });
    await expect(shell.navRow("Settings")).toBeVisible();
    await expect(shell.adminMode).toBeVisible();
  });

  test("smp-06: the notice's Create Your Platform offers Choose Free, the CRM's $0 checkout", async ({
    memberPage,
  }) => {
    test.skip(
      !sdkHasCheckoutUrl,
      "web-containers lacks checkoutUrl: the release of iblai-web-frontend#2195",
    );
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://crm.iblai.me").replace(/\/+$/, "");
    let checkout = "";
    // Answered here, so the run never reaches the checkout.
    await memberPage.route(/credits-free-plan/, (route) => {
      checkout = route.request().url();
      return route.fulfill({ contentType: "text/html", body: "<title>checkout stub</title>" });
    });
    await onMain(memberPage);
    await memberPage
      .getByTestId("sample-notice")
      .getByRole("button", { name: "Create Your Platform" })
      .click();
    await memberPage
      .getByRole("dialog", { name: SDK.planPicker })
      .getByRole("button", { name: "Choose Free" })
      .click();
    await expect
      .poll(() => checkout)
      .toContain("/api/service/stripe/checkout/redirect/credits-free-plan/");
    const params = new URL(checkout).searchParams;
    const back = new URL(params.get("redirect_url") ?? "");
    expect(back.searchParams.get("app")).toBe("crm");
    expect(back.searchParams.get("redirect-to")).toBe(appUrl);
    expect(params.get("cancel_url")).toBe(params.get("redirect_url"));
  });
});
