/**
 * Journey 13 — Member view
 *
 * What a member holding the CRM User role sees: the six rows, no Settings,
 * no Admin mode, Notifications only in the footer, a bounce off /settings,
 * full CRUD on people, no Account tab, and ⌘K's Settings bouncing home. A
 * member holding only the CRM Viewer role reads, stars and saves views, and
 * nothing else. Each runs in its own context on its account's storage state.
 */
import { test, expect } from "../fixtures/crm-test";
import {
  MEMBER_EMAIL,
  MEMBER_PASSWORD,
  PAGES,
  SDK,
  activityTitle,
  personName,
  tagName,
  viewName,
} from "../fixtures/test-data";
import { Dialogs } from "../page-objects/dialogs.page";
import { ListPage } from "../page-objects/list.page";
import { RecordPage } from "../page-objects/record.page";
import { Shell } from "../page-objects/shell.page";
import { platformUrl } from "../utils/app";
import { crmSession, makeRecords } from "../utils/records";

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

test.describe("Journey 13: Member View — the CRM Viewer", () => {
  test("mem-09: viewer finds nothing to create, edit, delete, merge, link, invite, tag or move a stage, and keeps the star and saved views", async ({
    page,
    lists,
    dialogs,
    record,
    viewerPage,
  }) => {
    test.setTimeout(240_000);
    // The admin makes what the viewer reads: a person with an activity, a deal and a tag.
    const { person, deal } = await makeRecords(page, lists, dialogs);
    await page.goto(person);
    const activity = activityTitle();
    await record.log(activity);
    const tags = lists("tags");
    await tags.goto();
    await tags.newButton.click();
    const tag = tagName();
    await dialogs.createTag(tag);

    const shell = new Shell(viewerPage);
    const as = (kind: "people" | "deals" | "tags") => new ListPage(viewerPage, kind, shell);
    const main = viewerPage.getByRole("main");
    const none = (name: string | RegExp) =>
      expect(main.getByRole("button", { name })).toHaveCount(0);

    await as("people").goto();
    await none("New person");
    await expect(as("people").filter).toBeVisible();

    await viewerPage.goto(person);
    await expect(main.getByRole("button", { name: "Add to favorites" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(main.getByText(activity)).toBeVisible({ timeout: 30_000 });
    for (const name of ["Invite to platform", "More actions", /^Edit /, "Mark as done", "Add tag"])
      await none(name);
    await expect(main.getByRole("textbox", { name: "Activity title" })).toHaveCount(0);

    await as("deals").goto();
    await none("New deal");
    await none("Move deal to another stage");

    await viewerPage.goto(deal);
    await expect(main.getByRole("button", { name: "Add to favorites" })).toBeVisible({
      timeout: 30_000,
    });
    for (const name of ["Mark won", "Mark lost", "Reopen", "Delete deal", /move this deal here/])
      await none(name);
    const steps = main.getByRole("navigation", { name: "Pipeline stage" }).getByRole("button");
    await expect(steps.first()).toBeDisabled();

    await shell.goto("/activities");
    await none("New activity");

    await as("tags").goto();
    await as("tags").searchFor(tag);
    await expect(main.getByText(tag).first()).toBeVisible({ timeout: 30_000 });
    await none("New tag");
    await none(`Delete tag ${tag}`);
    await none(`Change the color of ${tag}`);
  });

  test("mem-10: viewer's writes sent outside the screens are refused by the platform", async ({
    page,
    viewerPage,
  }) => {
    const admin = await crmSession(page, new Shell(page));
    const created = await page.request.post(`${admin.api}/persons/`, {
      headers: admin.headers,
      data: { name: personName() },
    });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const viewer = await crmSession(viewerPage, new Shell(viewerPage));
    const refused = [
      await viewerPage.request.post(`${viewer.api}/persons/`, {
        headers: viewer.headers,
        data: { name: personName() },
      }),
      await viewerPage.request.patch(`${viewer.api}/persons/${id}/`, {
        headers: viewer.headers,
        data: { job_title: "Edited by a viewer" },
      }),
      await viewerPage.request.delete(`${viewer.api}/persons/${id}/`, { headers: viewer.headers }),
    ];
    expect(refused.map((r) => r.status())).toEqual([403, 403, 403]);
  });

  test("mem-11: viewer stars a person and saves a view, and both are still there after a reload", async ({
    page,
    viewerPage,
  }) => {
    const admin = await crmSession(page, new Shell(page));
    const name = personName();
    const created = await page.request.post(`${admin.api}/persons/`, {
      headers: admin.headers,
      data: { name },
    });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const shell = new Shell(viewerPage);
    const main = viewerPage.getByRole("main");
    await shell.goto(`/people/${id}`);
    await main.getByRole("button", { name: "Add to favorites" }).click();
    await expect(main.getByRole("button", { name: "Remove from favorites" })).toBeVisible({
      timeout: 20_000,
    });
    const people = new ListPage(viewerPage, "people", shell);
    await people.goto();
    await people.sortBy("Name");
    const view = viewName();
    await people.saveView(view);
    await expect(people.picker(view)).toBeVisible({ timeout: 20_000 });

    await viewerPage.reload();
    await expect(people.picker("All")).toBeVisible({ timeout: 30_000 });
    await people.picker("All").click();
    await shell.menuItem(view).click();
    // The viewer's own view: the admin's sweep doesn't reach it.
    await people.deleteView(view);

    await shell.goto(`/people/${id}`);
    const unstar = main.getByRole("button", { name: "Remove from favorites" });
    await expect(unstar).toBeVisible({ timeout: 30_000 });
    await unstar.click();
  });
});
