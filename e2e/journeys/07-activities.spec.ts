/**
 * Journey 7 — Activities
 *
 * A scheduled task from the dialog, the Activities page's sections and
 * filters, the dashboard's Up next, edit, done and delete. Serial on one
 * activity.
 */
import { test, expect } from "../fixtures/crm-test";
import { activityTitle, personName, tomorrowAtTen } from "../fixtures/test-data";

test.describe.configure({ mode: "serial" });

const person = personName();
const title = activityTitle();
const edited = `${title} edited`;

test.describe("Journey 7: Activities — Admin", () => {
  test("act-01: admin schedules a task for a person from the Activities page", async ({
    lists,
    dialogs,
    activities,
    page,
    shell,
  }) => {
    test.setTimeout(180_000);
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });

    await activities.goto();
    await activities.newButton.click();
    await dialogs.createActivity({ title, person, startsAt: tomorrowAtTen() });
    await expect(shell.toast("Activity created")).toBeVisible({ timeout: 20_000 });
  });

  test("act-02: the task is listed under Upcoming for tomorrow", async ({ activities }) => {
    await activities.goto();
    await expect(activities.section("Upcoming").filter({ hasText: title })).toBeVisible({
      timeout: 30_000,
    });
    await expect(activities.row(title)).toContainText(/Tomorrow · /);
  });

  test("act-03: the owner scope switches between Mine and Everyone", async ({
    activities,
    page,
  }) => {
    await activities.goto();
    const everyone = page.waitForRequest(
      (r) => r.url().includes("/activities/") && !/[?&]owner=/.test(r.url()),
      { timeout: 20_000 },
    );
    await activities.setScope("Everyone");
    await everyone;
    await expect(activities.scope.getByRole("button", { name: "Everyone" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("act-04: the status filter asks for done, open or every activity", async ({
    activities,
    page,
  }) => {
    await activities.goto();
    const done = page.waitForRequest(
      (r) => r.url().includes("/activities/") && r.url().includes("is_done=true"),
      { timeout: 20_000 },
    );
    await activities.setStatus("Done");
    await done;
    // All is every section at once: the open ones' and Done's queries, both already asked.
    await activities.setStatus("All");
    await expect(activities.section("Upcoming").filter({ hasText: title })).toBeVisible({
      timeout: 30_000,
    });
    // Open is the page's initial query, served again from the cache: assert the control.
    await activities.setStatus("Open");
    await expect(
      activities.status.getByRole("button", { name: "Open", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("act-05: the date range narrows the schedule window", async ({ activities, page }) => {
    await activities.goto();
    const ranged = page.waitForRequest(
      (r) =>
        r.url().includes("/activities/") &&
        r.url().includes("schedule_from__gte") &&
        r.url().includes("schedule_from__lte"),
      { timeout: 20_000 },
    );
    await activities.setRange("Next 7 days");
    await ranged;
  });

  test("act-06: the dashboard's Up next lists the task", async ({ home }) => {
    await home.goto();
    await expect(home.panel("Up next").getByText(title)).toBeVisible({ timeout: 60_000 });
  });

  test("act-07: the row's Edit button renames the task", async ({ activities, shell }) => {
    await activities.goto();
    await activities.edit(title, edited);
    await expect(shell.toast("Activity updated")).toBeVisible({ timeout: 20_000 });
    await expect(activities.row(edited)).toBeVisible();
  });

  test("act-08: Mark as done moves the task to the Done section", async ({ activities }) => {
    await activities.goto();
    await activities.markDone(edited);
    await expect(activities.section("Upcoming").filter({ hasText: edited })).toHaveCount(0, {
      timeout: 20_000,
    });
    await activities.setStatus("Done");
    // Asking for Done opens the Done section.
    await expect(activities.doneToggle).toHaveAttribute("aria-expanded", "true");
    await expect(
      activities.row(edited).getByRole("button", { name: "Mark as not done" }),
    ).toBeVisible({
      timeout: 20_000,
    });
  });

  test("act-09: admin deletes the task", async ({ activities, shell }) => {
    await activities.goto();
    await activities.setStatus("Done");
    await activities.remove(edited);
    await expect(shell.toast("Activity deleted")).toBeVisible({ timeout: 20_000 });
    await expect(activities.row(edited)).toHaveCount(0);
  });
});

test.describe("Journey 7: Activities — touch pass", () => {
  test("act-10: without the session's user id, Mine says so instead of listing everyone's", async ({
    activities,
    page,
  }) => {
    await page.addInitScript(() => {
      const raw = localStorage.getItem("userData");
      if (!raw) return;
      const user = JSON.parse(raw);
      delete user.user_id;
      localStorage.setItem("userData", JSON.stringify(user));
    });
    const everyone: string[] = [];
    page.on("request", (r) => {
      if (/\/api\/crm\/activities\/\?/.test(r.url()) && !/[?&]owner=/.test(r.url()))
        everyone.push(r.url());
    });
    await activities.goto();
    await expect(page.getByText(/doesn’t say who you are/)).toBeVisible({ timeout: 30_000 });
    expect(everyone).toEqual([]);
  });

  test("act-11: deleting an activity hands the focus to the next one, not the page", async ({
    lists,
    dialogs,
    activities,
    page,
    record,
    shell,
  }) => {
    test.setTimeout(180_000);
    const who = personName();
    const [first, second] = [activityTitle(), activityTitle()];
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    await activities.goto();
    for (const title of [first, second]) {
      await activities.newButton.click();
      await dialogs.createActivity({ title, person: who, startsAt: tomorrowAtTen() });
      await expect(activities.row(title)).toBeVisible({ timeout: 30_000 });
    }
    await activities.remove(first);
    await expect(activities.row(first)).toHaveCount(0, { timeout: 20_000 });
    expect(await page.evaluate(() => !!document.activeElement?.closest("li"))).toBe(true);
    await activities.remove(second);
    await expect(shell.toast("Activity deleted").first()).toBeVisible({ timeout: 20_000 });
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
  });

  test("act-12: the Activities sections are lists of items, each row an item of its list", async ({
    lists,
    dialogs,
    activities,
    page,
    record,
  }) => {
    test.setTimeout(180_000);
    const who = personName();
    const title = activityTitle();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    await activities.goto();
    await activities.newButton.click();
    await dialogs.createActivity({ title, person: who, startsAt: tomorrowAtTen() });
    await expect(activities.row(title)).toBeVisible({ timeout: 30_000 });
    // axe's list/listitem rules: a <ul> holds only <li>.
    await expect(activities.main.locator("ul > :not(li, script, template)")).toHaveCount(0);
    await activities.edit(title, `${title} edited`);
    await expect(activities.row(`${title} edited`)).toBeVisible({ timeout: 20_000 });
    await activities.remove(`${title} edited`);
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
  });
});

test.describe("Journey 7: Activities — sections", () => {
  test("act-13: with more activities than one page holds, each section is the platform's own query, most urgent first, Done by last change, with its own count and paging", async ({
    activities,
    page,
  }) => {
    // More than one page of overdue work, and two done, as the platform would order them (R14).
    const DAY = 86_400_000;
    const row = (n: number, more: object) => ({
      id: 950_000 + n,
      platform: 1,
      title: `${activityTitle()} ${n}`,
      type: "task",
      schedule_from: null,
      is_done: false,
      owner: null,
      reminder_sent: false,
      created_at: new Date(Date.now() - 90 * DAY).toISOString(),
      updated_at: new Date(Date.now() - 90 * DAY).toISOString(),
      ...more,
    });
    const overdue = Array.from({ length: 51 }, (_, n) =>
      row(n, { schedule_from: new Date(Date.now() - (60 - n) * DAY).toISOString() }),
    );
    const done = [
      row(100, { is_done: true, updated_at: new Date(Date.now() - DAY).toISOString() }),
      row(101, { is_done: true, updated_at: new Date(Date.now() - 9 * DAY).toISOString() }),
    ];
    const asked: URL[] = [];
    await page.route(
      (url) => url.pathname.endsWith("/api/crm/activities/"),
      (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const url = new URL(route.request().url());
        asked.push(url);
        const at = Number(url.searchParams.get("page") ?? 1);
        const late =
          url.searchParams.has("schedule_from__lte") && !url.searchParams.has("schedule_from__gte");
        const rows = url.searchParams.get("is_done") === "true" ? done : late ? overdue : [];
        return route.fulfill({
          json: {
            count: rows.length,
            next_page: at * 50 < rows.length ? at + 1 : null,
            previous_page: at > 1 ? at - 1 : null,
            results: rows.slice((at - 1) * 50, at * 50),
          },
        });
      },
    );
    await activities.goto();
    const late = activities.section("Overdue");
    await expect(late.getByText("1–50 of 51 activities")).toBeVisible({ timeout: 30_000 });
    await expect(late.getByRole("heading")).toContainText("51");
    // Each open section asks the platform for its own rows, most urgent first.
    const open = asked.filter((u) => u.searchParams.get("is_done") === "false");
    expect(open.length, "three open sections").toBeGreaterThanOrEqual(3);
    expect(open.every((u) => u.searchParams.get("ordering") === "schedule_from")).toBe(true);
    await expect(late.locator("li").first()).toContainText(overdue[0].title);
    await late.getByRole("button", { name: "Next" }).click();
    await expect(late.locator("li").first()).toContainText(overdue[50].title, { timeout: 20_000 });
    await expect(late.getByText("51–51 of 51 activities")).toBeVisible();

    await activities.setStatus("Done");
    await expect(activities.doneToggle).toHaveAttribute("aria-expanded", "true", {
      timeout: 20_000,
    });
    // The toggle by role from the page: `has` searches inside each section, where `#main-content` isn't.
    const finished = activities.main
      .locator("section")
      .filter({ has: page.getByRole("button", { name: /^Done \d+$/ }) });
    await expect(finished.locator("li").first()).toContainText(done[0].title);
    expect(
      asked.some(
        (u) =>
          u.searchParams.get("is_done") === "true" &&
          u.searchParams.get("ordering") === "-updated_at",
      ),
      "Done asks by last change",
    ).toBe(true);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 7: Activities — QA pass 1", () => {
  test("act-14: admin's Overdue range lists the Overdue section's activities, and not one scheduled earlier today", async ({
    page,
    lists,
    dialogs,
    activities,
  }) => {
    const name = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const pad = (n: number) => String(n).padStart(2, "0");
    const local = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    // A minute past midnight: earlier today for any run after it.
    const today = new Date();
    today.setHours(0, 1, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    yesterday.setHours(10, 0);
    const late = activityTitle();
    const early = activityTitle();
    await activities.goto();
    for (const [title, at] of [
      [late, yesterday],
      [early, today],
    ] as const) {
      await activities.newButton.click();
      await dialogs.createActivity({ title, person: name, startsAt: local(at) });
      await expect(activities.row(title)).toBeVisible({ timeout: 20_000 });
    }
    await activities.setRange("Overdue");
    await expect(activities.row(late)).toBeVisible({ timeout: 20_000 });
    await expect(activities.row(early)).toHaveCount(0);
  });
});
