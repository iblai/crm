/**
 * Journey 12 — Notifications
 *
 * The footer row opens the inbox page with the SDK panel; the bell's
 * dropdown reaches the same page.
 */
import { test, expect } from "../fixtures/crm-test";
import { SDK } from "../fixtures/test-data";

test.describe("Journey 12: Notifications — Admin", () => {
  test("notif-01: the footer's Notifications opens the inbox page with the SDK panel", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    await shell.footer("Notifications").click();
    await expect(page).toHaveURL(/\/notifications\/?$/, { timeout: 30_000 });
    await expect(shell.heading("Notifications")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("tab", { name: SDK.inboxTab })).toBeVisible({ timeout: 60_000 });
  });

  test("notif-02: the bell's dropdown links to the inbox", async ({ shell, page }) => {
    await shell.goto("");
    await expect(shell.bell).toBeVisible({ timeout: 60_000 });
    await shell.bell.click();
    await page.getByRole("button", { name: SDK.viewAll, exact: true }).click();
    await expect(page).toHaveURL(/\/notifications\/?$/, { timeout: 30_000 });
  });
});

test.describe("Journey 12: Notifications — touch pass", () => {
  test("notif-04: in User mode the admin's Notifications shows the Inbox only, with no Alerts tab and no send tools", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    await shell.setAdminMode(false);
    try {
      await shell.goto("/notifications");
      await expect(page.getByRole("tab", { name: /inbox/i })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Create new notification" })).toHaveCount(0);
    } finally {
      await shell.setAdminMode(true);
    }
  });

  test("notif-05: switching to User mode while on Alerts leaves the Inbox only", async ({
    shell,
    page,
  }) => {
    await shell.goto("/notifications");
    await page.getByRole("tab", { name: /alerts/i }).click();
    await expect(page.getByTestId("alerts-tab-content")).toBeVisible({ timeout: 30_000 });
    try {
      await shell.setAdminMode(false);
      await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
      await expect(page.getByTestId("alerts-tab-content")).toBeHidden();
    } finally {
      await shell.setAdminMode(true);
    }
  });

  test("notif-06: in User mode the admin's bell shows what a member sees: the inbox, no admin tools", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    await shell.setAdminMode(false);
    try {
      await expect(shell.bell).toBeVisible({ timeout: 60_000 });
      await shell.bell.click();
      const viewAll = page.getByRole("button", { name: SDK.viewAll, exact: true });
      await expect(viewAll).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: "Create new notification" })).toHaveCount(0);
      await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
      await viewAll.click();
      await expect(page).toHaveURL(/\/notifications\/?$/, { timeout: 30_000 });
      await expect(page.getByRole("tab", { name: /inbox/i })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
    } finally {
      await shell.setAdminMode(true);
    }
  });

  test("notif-03: Create new notification opens the builder, and Escape closes it with nothing sent", async ({
    shell,
    page,
  }) => {
    const writes: string[] = [];
    page.on("request", (r) => {
      if (!["GET", "OPTIONS"].includes(r.method()) && /notification/i.test(r.url()))
        writes.push(r.url());
    });
    await shell.goto("/notifications");
    await page.getByRole("button", { name: "Create new notification" }).click();
    const builder = page.getByRole("dialog").filter({ hasText: "Send New Notification" });
    await expect(builder).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await expect(builder).toBeHidden();
    expect(writes).toEqual([]);
  });
});
