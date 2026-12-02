/**
 * Journey 9 — Saved views (the People list)
 *
 * Sort, save as a view, switch views, add a filter and update, hide a
 * column, clear the filters, delete the view. Serial on one view.
 */
import { test, expect } from "../fixtures/crm-test";
import { organizationName, viewName } from "../fixtures/test-data";

test.describe.configure({ mode: "serial" });

const view = viewName();

test.describe("Journey 9: Saved Views — Admin", () => {
  test("view-01: admin sorts by name and saves the list as a view", async ({ lists, shell }) => {
    const people = lists("people");
    await people.goto();
    await people.sortBy("Name");
    await people.saveView(view);
    await expect(shell.toast(`View “${view}” saved`)).toBeVisible({ timeout: 20_000 });
    await expect(people.picker(view)).toBeVisible();
  });

  test("view-02: switching to All clears the sort and the view brings it back", async ({
    lists,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.selectView(view);
    await expect(people.sort).toHaveText(/Name/, { timeout: 20_000 });
    await people.selectView("All", view);
    await expect(people.sort).toHaveText(/^\s*Sort\s*$/);
    await people.selectView(view);
    await expect(people.sort).toHaveText(/Name/);
  });

  test("view-03: a lifecycle filter is saved into the view", async ({ lists, shell }) => {
    const people = lists("people");
    await people.goto();
    await people.selectView(view);
    await people.addFilter("Lifecycle", "Lead");
    await people.updateView.click();
    await expect(shell.toast(`View “${view}” updated`)).toBeVisible({ timeout: 20_000 });
  });

  test("view-04: the Columns picker hides the job title column", async ({ lists }) => {
    const people = lists("people");
    await people.goto();
    await expect(people.main.getByRole("columnheader", { name: "Job title" })).toBeVisible({
      timeout: 30_000,
    });
    try {
      await people.toggleColumn("Job title", false);
      await expect(people.main.getByRole("columnheader", { name: "Job title" })).toHaveCount(0);
    } finally {
      await people.toggleColumn("Job title", true);
    }
  });

  test("view-05: Clear filters drops the filter chips", async ({ lists }) => {
    const people = lists("people");
    await people.goto();
    await people.selectView(view);
    await expect(people.main.getByRole("combobox", { name: "Lifecycle" })).toBeVisible({
      timeout: 20_000,
    });
    await people.clearFilters.click();
    await expect(people.main.getByRole("combobox", { name: "Lifecycle" })).toHaveCount(0);
  });

  test("view-07: Delete view asks first, naming the view, and Cancel keeps it", async ({
    lists,
    shell,
    page,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.selectView(view);
    await people.picker(view).click();
    await shell.menuItem("Delete view").click();
    const sure = page.getByRole("alertdialog", { name: `Delete the view “${view}”?` });
    await expect(sure).toBeVisible();
    await sure.getByRole("button", { name: "Cancel" }).click();
    await expect(sure).toBeHidden();
    await expect(people.picker(view)).toBeVisible();
  });

  test("view-06: admin deletes the view", async ({ lists, shell }) => {
    const people = lists("people");
    await people.goto();
    await people.selectView(view);
    await people.deleteView(view);
    await expect(shell.toast(`View “${view}” deleted`)).toBeVisible({ timeout: 20_000 });
    await expect(people.picker("All")).toBeVisible();
  });
});

test.describe("Journey 9: Saved Views — every list", () => {
  test("view-08: on Organizations and on Deals, a view saved with a filter and a sort restores both", async ({
    lists,
    shell,
  }) => {
    test.setTimeout(180_000);
    // Organizations: the Name chip and a sort on Created.
    const organizations = lists("organizations");
    const orgView = viewName();
    await organizations.goto();
    await organizations.filter.click();
    await shell.menuItem("Name").click();
    const name = organizations.main.getByRole("textbox", { name: "Name" });
    await name.fill("E2E");
    await organizations.sortBy("Created");
    await organizations.saveView(orgView);
    await expect(shell.toast(`View “${orgView}” saved`)).toBeVisible({ timeout: 20_000 });
    await organizations.selectView("All", orgView);
    await expect(name).toHaveCount(0);
    await expect(organizations.sort).toHaveText(/^\s*Sort\s*$/);
    await organizations.selectView(orgView);
    await expect(name).toHaveValue("E2E");
    await expect(organizations.sort).toHaveText(/Created/);
    await organizations.deleteView(orgView);
    await expect(shell.toast(`View “${orgView}” deleted`)).toBeVisible({ timeout: 20_000 });

    // Deals: the Status chip and a sort on Expected close.
    const deals = lists("deals");
    const dealView = viewName();
    await deals.goto();
    await deals.addFilter("Status", "Open");
    await deals.sortBy("Expected close");
    await deals.saveView(dealView);
    await expect(shell.toast(`View “${dealView}” saved`)).toBeVisible({ timeout: 20_000 });
    const status = deals.main.getByRole("combobox", { name: "Status" });
    await deals.selectView("All", dealView);
    await expect(status).toHaveCount(0);
    await deals.selectView(dealView);
    await expect(status).toHaveText(/Open/);
    await expect(deals.sort).toHaveText(/Expected close/);
    await deals.deleteView(dealView);
    await expect(shell.toast(`View “${dealView}” deleted`)).toBeVisible({ timeout: 20_000 });
  });

  test("view-09: the Organizations Name chip sends one request once typing pauses, and every row's name matches", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const organizations = lists("organizations");
    const org = organizationName();
    await organizations.goto();
    await organizations.newButton.click();
    await dialogs.createOrganization({ name: org });
    await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await organizations.goto();
    const asked: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/api/crm/organizations/") && url.searchParams.has("name"))
        asked.push(url.searchParams.get("name")!);
    });
    await organizations.filter.click();
    await shell.menuItem("Name").click();
    await organizations.main
      .getByRole("textbox", { name: "Name" })
      .pressSequentially(org, { delay: 40 });
    // The new organization is on the first page already: wait for the chip's request, not the row.
    await expect.poll(() => asked, { message: "one request for the whole name" }).toEqual([org]);
    const names = organizations.rows.locator("a[href*='/organizations/']");
    await expect
      .poll(async () => {
        const shown = await names.allTextContents();
        return shown.length > 0 && shown.every((s) => s.toLowerCase().includes(org.toLowerCase()));
      })
      .toBe(true);
    expect(asked, "still one request").toEqual([org]);
    await organizations.open(org);
    await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await record.deleteRecord("Delete organization");
    await expect(shell.toast(`${org} deleted`)).toBeVisible({ timeout: 20_000 });
  });

  test("view-10: with more saved views than one page holds, typing a view's name finds it through the platform's search", async ({
    lists,
    page,
    shell,
  }) => {
    const people = lists("people");
    const mine = viewName();
    await people.goto();
    await people.sortBy("Name");
    await people.saveView(mine);
    await expect(shell.toast(`View “${mine}” saved`)).toBeVisible({ timeout: 20_000 });
    await people.selectView("All", mine);
    // Twenty others fill the first page; ours is on none the picker shows (R14).
    const others = Array.from({ length: 20 }, (_, i) => ({
      id: 960_000 + i,
      platform: 1,
      object_type: "persons",
      name: `Aardvark view ${i}`,
      type: "table",
      columns: [],
      filters: [],
      sorts: [],
      group_by: "",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));
    await page.route(
      (url) => url.pathname.endsWith("/api/crm/views/") && !url.searchParams.get("search"),
      (route) =>
        route.request().method() === "GET"
          ? route.fulfill({
              json: { count: 40, next_page: 2, previous_page: null, results: others },
            })
          : route.continue(),
    );
    await page.reload();
    await expect(people.picker("All")).toBeVisible({ timeout: 30_000 });
    await people.picker("All").click();
    await expect(shell.menuItem("Aardvark view 0")).toBeVisible();
    await expect(shell.menuItem(mine)).toHaveCount(0);
    await page.getByRole("textbox", { name: "Find a view" }).fill(mine);
    await shell.menuItem(mine).click();
    await expect(people.picker(mine)).toBeVisible();
    await expect(people.sort).toHaveText(/Name/);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await people.deleteView(mine);
    await expect(shell.toast(`View “${mine}” deleted`)).toBeVisible({ timeout: 20_000 });
  });
});
