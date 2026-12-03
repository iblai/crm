/**
 * Journey 11 — Home dashboard
 *
 * The stat cards, the period select, the header actions, the panels and
 * the onboarding card an empty organization gets (mocked, the organization
 * holds records by then).
 */
import { test, expect } from "../fixtures/crm-test";
import { personName } from "../fixtures/test-data";
import { isVisibleWithin } from "../utils/app";

test.describe("Journey 11: Home Dashboard — Admin", () => {
  test("dash-01: admin sees the six stat cards", async ({ home, dialogs, page }) => {
    test.setTimeout(180_000);
    await home.goto();
    // An organization without a single record shows the onboarding card instead.
    if (await isVisibleWithin(home.onboarding, 5_000)) {
      await home.newPerson.click();
      await dialogs.createPerson({ name: personName() });
      await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      await home.goto();
    }
    for (const stat of home.stats) {
      await expect(home.stat(stat)).toBeVisible({ timeout: 60_000 });
    }
  });

  test("dash-02: the period select asks the overview for that window", async ({ home }) => {
    await home.goto();
    await home.setPeriod("Last 7 days", "7d");
  });

  test("dash-03: the header actions open the deal, activity and person dialogs", async ({
    home,
    dialogs,
    page,
  }) => {
    await home.goto();
    await home.newDeal.click();
    await expect(page).toHaveURL(/\/deals(\?.*)?$/);
    await expect(dialogs.deal).toBeVisible({ timeout: 30_000 });
    await home.goto();
    await home.logActivity.click();
    await expect(page).toHaveURL(/\/activities(\?.*)?$/);
    await expect(dialogs.activity).toBeVisible({ timeout: 30_000 });
    await home.goto();
    await home.newPerson.click();
    await expect(page).toHaveURL(/\/people(\?.*)?$/);
    await expect(dialogs.person).toBeVisible({ timeout: 30_000 });
  });

  test("dash-04: the panels render with their links", async ({ home }) => {
    await home.goto();
    for (const title of [
      "Deals by stage",
      "Won vs lost",
      "Up next",
      "Recently added people",
      "Recent deals",
    ]) {
      await expect(home.panel(title)).toBeVisible({ timeout: 60_000 });
    }
    await expect(home.openBoard).toBeVisible();
  });

  test("dash-05: an organization without records gets the onboarding card", async ({
    home,
    page,
  }) => {
    await page.route(/\/api\/crm\/overview\//, (route) =>
      route.fulfill({
        json: { persons: { count: 0 }, organizations: { count: 0 }, deals: { open_count: 0 } },
      }),
    );
    await home.goto();
    await expect(home.onboarding).toBeVisible({ timeout: 60_000 });
    await expect(home.main.getByRole("button", { name: "Add a person" })).toBeVisible();
    await expect(home.main.getByRole("button", { name: "Create a deal" })).toBeVisible();
  });
});

test.describe("Journey 11: Home Dashboard — touch pass", () => {
  test("dash-06: every About button on the home carries its help as an accessible description", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    const about = page.getByRole("button", { name: /^About / });
    await expect.poll(() => about.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(6);
    for (const button of await about.all()) {
      await button.hover();
      await expect(button).toHaveAccessibleDescription(/\S/);
    }
  });
});

test.describe("Journey 11: Home Dashboard — 1280 px", () => {
  test("dash-07: at 1280 px every stat label shows in full", async ({ home, page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await home.goto();
    for (const name of home.stats) {
      const label = home.stat(name).locator("xpath=preceding-sibling::span[1]");
      await expect(label).toBeVisible({ timeout: 30_000 });
      const fits = await label.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
      );
      expect(fits, `${String(name)} is not cut`).toBe(true);
    }
  });
});

test.describe("Journey 11: Home Dashboard — QA pass 1", () => {
  test("dash-08: admin's Up next View all opens Activities for Everyone, as the panel is", async ({
    home,
    page,
  }) => {
    await home.goto();
    const upNext = home.panel("Up next");
    await expect(upNext).toBeVisible({ timeout: 60_000 });
    await upNext.getByRole("link", { name: "View all" }).click();
    await page.waitForURL(/\/activities\?scope=everyone$/, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Everyone", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 20_000 },
    );
  });
});
