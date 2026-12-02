/**
 * Journey 13 — Member view
 *
 * What a member holding the CRM User role sees: the six rows, no Settings,
 * no Admin mode, Notifications only in the footer, a bounce off /settings,
 * full CRUD on people, no Account tab, and ⌘K's Settings bouncing home.
 * Runs in its own context on the member's storage state.
 */
import { test, expect } from "../fixtures/crm-test";
import { MEMBER_EMAIL, MEMBER_PASSWORD, PAGES, SDK, personName } from "../fixtures/test-data";
import { Dialogs } from "../page-objects/dialogs.page";
import { ListPage } from "../page-objects/list.page";
import { RecordPage } from "../page-objects/record.page";
import { Shell } from "../page-objects/shell.page";
import { platformUrl } from "../utils/app";

test.skip(
  !MEMBER_EMAIL || !MEMBER_PASSWORD,
  "no member account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one",
);

test.describe("Journey 13: Member View — Non-Admin", () => {
  test("mem-01: member lands on home with the six rows", async ({ memberPage }) => {
    const shell = new Shell(memberPage);
    await shell.goto("");
    for (const [, title] of PAGES.filter(([p]) => !["/settings", "/notifications"].includes(p))) {
      await expect(shell.navRow(title)).toBeVisible();
    }
  });

  test("mem-02: member sees no Settings, no Admin mode switch and no Management", async ({
    memberPage,
  }) => {
    const shell = new Shell(memberPage);
    await shell.goto("");
    await expect(shell.footer("Notifications")).toBeVisible();
    await expect(shell.navRow("Settings")).toHaveCount(0);
    await expect(shell.adminMode).toHaveCount(0);
    await expect(shell.footer(SDK.management)).toHaveCount(0);
  });

  test("mem-03: /settings sends the member home, saying why", async ({ memberPage }) => {
    const shell = new Shell(memberPage);
    const org = await shell.goto("");
    await memberPage.goto(platformUrl(org, "/settings"));
    await memberPage.waitForURL(new RegExp(`/platform/${encodeURIComponent(org)}/?$`), {
      timeout: 30_000,
    });
    await expect(shell.toast("Settings is for admins in Admin mode and CRM Managers.")).toBeVisible(
      { timeout: 20_000 },
    );
  });

  test("mem-04: member creates and deletes a person", async ({ memberPage }) => {
    test.setTimeout(180_000);
    const shell = new Shell(memberPage);
    const people = new ListPage(memberPage, "people", shell);
    const dialogs = new Dialogs(memberPage);
    const record = new RecordPage(memberPage);
    const name = personName();
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name });
    await memberPage.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect(record.title(name)).toBeVisible();
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${name} deleted`)).toBeVisible({ timeout: 20_000 });
    await memberPage.waitForURL(/\/people$/, { timeout: 30_000 });
  });

  test("mem-05: the member's profile menu has no Account item", async ({ memberPage }) => {
    const shell = new Shell(memberPage);
    await shell.goto("");
    await shell.profile.click();
    await expect(shell.menuItem(SDK.profileItem)).toBeVisible();
    await expect(shell.menuItem(SDK.logOut)).toBeVisible();
    await expect(shell.menuItem(SDK.account)).toHaveCount(0);
    await memberPage.keyboard.press("Escape");
  });

  test("mem-06: ⌘K's Go to offers the member no Settings", async ({ memberPage }) => {
    const shell = new Shell(memberPage);
    await shell.goto("");
    await shell.openPalette();
    await expect(shell.paletteOption("People")).toBeVisible();
    await expect(shell.paletteOption("Settings")).toHaveCount(0);
  });
});

test.describe("Journey 13: Member View — touch pass", () => {
  test("mem-08: a member's Notifications shows the Inbox only, with no Alerts tab and no send tools", async ({
    memberPage,
  }) => {
    const shell = new Shell(memberPage);
    await shell.goto("/notifications");
    await expect(memberPage.getByRole("tab", { name: /inbox/i })).toBeVisible({ timeout: 30_000 });
    await expect(memberPage.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
    await expect(memberPage.getByRole("button", { name: "Create new notification" })).toHaveCount(
      0,
    );
  });

  test("mem-07: a member sees each person's owner as “User #id”, with no 403 and no console error", async ({
    memberPage,
  }) => {
    const errors: string[] = [];
    memberPage.on("console", (m) => {
      if (m.type() === "error" && !/\b429\b|gravatar|favicon|\[Report Only\]/i.test(m.text()))
        errors.push(m.text());
    });
    memberPage.on("response", (r) => {
      if (r.status() === 403) errors.push(`403 ${r.url().split("?")[0]}`);
    });
    const shell = new Shell(memberPage);
    await shell.goto("/people");
    const headers = memberPage.locator("table thead th");
    await expect(headers.first()).toBeVisible({ timeout: 30_000 });
    const column = (await headers.allInnerTexts()).findIndex((h) => /owner/i.test(h));
    expect(column).toBeGreaterThanOrEqual(0);
    const owner = memberPage.locator("table tbody tr").first().locator("td").nth(column);
    await expect
      .poll(async () => (await owner.innerText()).trim(), { timeout: 30_000 })
      .not.toBe("");
    await expect(owner).toHaveText(/^(User #\d+|Unassigned)$/);
    expect(errors).toEqual([]);
  });
});
