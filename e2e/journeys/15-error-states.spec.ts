/**
 * Journey 15 — Error and not-found states
 *
 * Unknown records, an unknown deal id, a failing list and a refused write.
 * Record 404s log a console error by design; journey 16 excludes them.
 */
import { test, expect } from "../fixtures/crm-test";
import { activityTitle, personName } from "../fixtures/test-data";
import { platformUrl } from "../utils/app";
import { makeRecords } from "../utils/records";

test.describe("Journey 15: Error States — Admin", () => {
  test("err-01: an unknown person shows the not-found state", async ({ shell, page, record }) => {
    const org = await shell.goto("");
    await page.goto(platformUrl(org, `/people/${crypto.randomUUID()}`));
    await expect(record.main.getByText("This person no longer exists")).toBeVisible({
      timeout: 30_000,
    });
    await expect(record.main.getByRole("button", { name: "Back to People" })).toBeVisible();
    await expect(shell.breadcrumbCurrent()).toHaveText("Person");
  });

  test("err-02: an unknown organization shows the not-found state", async ({
    shell,
    page,
    record,
  }) => {
    const org = await shell.goto("");
    await page.goto(platformUrl(org, `/organizations/${crypto.randomUUID()}`));
    await expect(record.main.getByText("This organization no longer exists")).toBeVisible({
      timeout: 30_000,
    });
    await expect(record.main.getByRole("button", { name: "Back to Organizations" })).toBeVisible();
    await expect(shell.breadcrumbCurrent()).toHaveText("Organization");
  });

  test("err-03: an unknown deal shows Deal not found", async ({ shell, page, record }) => {
    const org = await shell.goto("");
    for (const id of ["999999999", "abc"]) {
      await page.goto(platformUrl(org, `/deals/${id}`));
      await expect(record.main.getByText("Deal not found")).toBeVisible({ timeout: 30_000 });
      await expect(record.main.getByRole("button", { name: "Back to deals" })).toBeVisible();
    }
  });

  test("err-04: a failing list and a refused write surface their messages", async ({
    shell,
    page,
    lists,
    dialogs,
  }) => {
    const org = await shell.goto("");
    await page.route(/\/api\/crm\/persons\/\?/, (route) =>
      route.fulfill({ status: 500, json: { detail: "E2E boom" } }),
    );
    await page.goto(platformUrl(org, "/people"));
    await expect(page.getByText("Couldn’t load this")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("E2E boom")).toBeVisible();
    await page.unroute(/\/api\/crm\/persons\/\?/);

    await page.route(/\/api\/crm\/persons\/$/, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 403, json: { detail: "forbidden" } })
        : route.continue(),
    );
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: "E2E Person refused" });
    await expect(shell.toast("You don’t have permission to do that")).toBeVisible({
      timeout: 20_000,
    });
  });
});

test.describe("Journey 15: Error States — touch pass", () => {
  test("err-05: an unknown route shows the app's own not-found page, with Go home and no sign-out", async ({
    shell,
    page,
  }) => {
    const org = await shell.goto("");
    await page.goto(platformUrl(org, "/no-such-page"));
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in again" })).toHaveCount(0);
    await expect(page.getByRole("main")).toHaveCount(1);
  });
});

test.describe("Journey 15: Error States — offline", () => {
  test("err-06: a save that fails offline keeps the record on screen", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
    context,
  }) => {
    const who = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const job = record.field("Job title");
    await job.locator("dd").getByRole("button").first().click();
    const refetch = page.waitForEvent("requestfailed", {
      predicate: (r) =>
        r.method() === "GET" && /\/api\/crm\/persons\/[0-9a-f-]{36}\/$/.test(r.url()),
      timeout: 30_000,
    });
    await context.setOffline(true);
    try {
      await job.getByRole("textbox").fill("Offline");
      await job.getByRole("textbox").press("Enter");
      await expect(shell.toast("No connection to the server.")).toBeVisible({ timeout: 20_000 });
      // The failed save's refetch fails as well; the record stays.
      await refetch;
      await expect(record.title(who)).toBeVisible();
      await expect(page.getByText("Couldn’t load this")).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
    await page.keyboard.press("Escape");
    await record.deleteRecord("Delete person");
  });

  test("err-07: what failed to load offline loads again once the connection is back", async ({
    lists,
    page,
    context,
  }) => {
    const people = lists("people");
    await people.goto();
    await expect(people.rows.nth(1)).toBeVisible({ timeout: 30_000 });
    await context.setOffline(true);
    try {
      await people.searchFor("zz-offline");
      await expect(page.getByText("Couldn’t load this")).toBeVisible({ timeout: 20_000 });
    } finally {
      await context.setOffline(false);
    }
    await expect(page.getByText("Couldn’t load this")).toHaveCount(0, { timeout: 20_000 });
    await expect(people.main.getByText("No one matches “zz-offline”")).toBeVisible();
  });
});

test.describe("Journey 15: Error States — QA pass 1", () => {
  test("err-08: admin's save the platform itself fails on says it couldn't, nothing changed, and the control tries again", async ({
    page,
    lists,
    dialogs,
    record,
    shell,
  }) => {
    const { person } = await makeRecords(page, lists, dialogs);
    await page.goto(person);
    const title = activityTitle();
    await record.log(title);
    const row = record.timelineRow(title);
    // A logged note is done from the start: its control marks it not done.
    const undo = row.getByRole("button", { name: "Mark as not done" });
    await expect(undo).toBeVisible({ timeout: 20_000 });
    // A gateway's HTML page in place of the platform's answer.
    await page.route(/\/api\/crm\/activities\/\d+\/$/, (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad gateway</h1>" })
        : route.continue(),
    );
    await undo.click();
    await expect(
      shell.toast("The platform couldn’t do that, so nothing changed. Try again."),
    ).toBeVisible({ timeout: 20_000 });
    await expect(undo).toBeEnabled();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await undo.click();
    await expect(row.getByRole("button", { name: "Mark as done" })).toBeVisible({
      timeout: 20_000,
    });
  });
});
