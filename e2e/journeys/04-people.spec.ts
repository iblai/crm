/**
 * Journey 4 — People
 *
 * The person record end to end: create, find, inline edit and history,
 * favourite, lifecycle, tags, invite, link, merge, the delete guard, the
 * pagination bar, delete. Serial: every test works on the person ppl-01
 * creates (and the duplicate ppl-07 adds).
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/crm-test";
import type { Dialogs } from "../page-objects/dialogs.page";
import type { ListPage } from "../page-objects/list.page";
import { activityTitle, dealTitle, personName, stamp, tagName } from "../fixtures/test-data";
import { confirm, confirmDialog, esc } from "../utils/app";
import { makeRecords } from "../utils/records";

test.describe.configure({ mode: "serial" });

const name = personName();
const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@example.com`;
const duplicate = personName();
let personUrl = "";
let duplicateUrl = "";

test.describe("Journey 4: People — Admin", () => {
  test("ppl-01: admin creates a person and lands on the record", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name, email, jobTitle: "Head of Learning" });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    personUrl = page.url();
    await expect(shell.toast(`${name} added`)).toBeVisible({ timeout: 20_000 });
    await expect(record.title(name)).toBeVisible();
    await expect(shell.breadcrumbCurrent()).toHaveText(name);
  });

  test("ppl-02: the People list finds the person and its row opens the record", async ({
    lists,
    page,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.searchFor(name);
    await expect(people.row(name).first()).toBeVisible({ timeout: 30_000 });
    await people.open(name);
    await expect(page).toHaveURL(personUrl, { timeout: 30_000 });
  });

  test("ppl-03: an inline edit of the job title shows up in the History tab", async ({
    page,
    record,
  }) => {
    await page.goto(personUrl);
    await record.editField("Job title", "Learning Lead");
    await record.tab("History");
    await expect(record.tabpanel.getByText("Job title").first()).toBeVisible({ timeout: 30_000 });
    await expect(record.tabpanel.getByText("Learning Lead").first()).toBeVisible();
    await expect(record.tabpanel.getByText("changed").first()).toBeVisible();
  });

  test("ppl-04: starring the person lists it under the sidebar's Favorites", async ({
    page,
    record,
    shell,
  }) => {
    await page.goto(personUrl);
    await expect(record.favorite).toHaveAttribute("aria-label", "Add to favorites");
    await record.favorite.click();
    await expect(record.favorite).toHaveAttribute("aria-label", "Remove from favorites", {
      timeout: 20_000,
    });
    const row = shell.sidebar.getByRole("link", { name: new RegExp(esc(name)) });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await record.favorite.click();
    await expect(record.favorite).toHaveAttribute("aria-label", "Add to favorites", {
      timeout: 20_000,
    });
    await expect(row).toHaveCount(0);
  });

  test("ppl-05: the lifecycle select moves the person to Qualified", async ({ page, record }) => {
    await page.goto(personUrl);
    await record.selectField("Lifecycle", "Qualified");
    await expect(record.field("Lifecycle").getByRole("combobox")).toHaveText(/Qualified/, {
      timeout: 20_000,
    });
  });

  test("ppl-06: the tag picker creates a tag and attaches it", async ({ page, record, shell }) => {
    const tag = tagName();
    await page.goto(personUrl);
    await record.addNewTag(tag);
    await expect(shell.toast(`Tag “${tag}” created`)).toBeVisible({ timeout: 20_000 });
    await expect(record.tagChip(tag)).toBeVisible();
  });

  test("ppl-07: Invite to platform needs an email, then opens the invitation confirm", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: duplicate });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    duplicateUrl = page.url();
    await expect(record.invite).toHaveAttribute("aria-label", /Add a primary email first/);

    await page.goto(personUrl);
    await record.invite.click();
    const confirm = page.getByRole("alertdialog", { name: `Invite ${name} to the platform?` });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
  });

  test("ppl-13: the invitation offers Invite as admin to an admin in Admin mode only", async ({
    page,
    record,
    shell,
  }) => {
    const confirm = page.getByRole("alertdialog", { name: `Invite ${name} to the platform?` });
    const asAdmin = confirm.getByText("Invite as admin", { exact: true });
    await page.goto(personUrl);
    await record.invite.click();
    await expect(asAdmin).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();

    await shell.setAdminMode(false);
    await record.invite.click();
    await expect(confirm).toBeVisible();
    await expect(asAdmin).toHaveCount(0);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await shell.setAdminMode(true);
  });

  test("ppl-08: More actions offers link, merge and delete; Link to user opens its dialog", async ({
    page,
    record,
    dialogs,
    shell,
  }) => {
    await page.goto(personUrl);
    await record.moreActions.click();
    for (const item of ["Link to user", "Merge duplicates", "Delete person"]) {
      await expect(shell.menuItem(item)).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await record.menu("Link to user");
    await expect(dialogs.linkUser).toBeVisible();
    await dialogs.linkUser.getByRole("button", { name: "Cancel" }).click();
    await expect(dialogs.linkUser).toBeHidden();
  });

  test("ppl-09: merging a duplicate folds it into the person", async ({ page, record, shell }) => {
    await page.goto(personUrl);
    await record.merge(duplicate);
    await expect(shell.toast(`Merged 1 record into ${name}`)).toBeVisible({ timeout: 30_000 });
  });

  test("ppl-10: a person with a deal cannot be deleted until the deal goes", async ({
    page,
    record,
    dialogs,
    shell,
  }) => {
    test.setTimeout(180_000);
    await page.goto(personUrl);
    await record.tab("Deals");
    await record.tabpanel.getByRole("button", { name: "New deal" }).click();
    await dialogs.createDeal({ title: dealTitle() });
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    const dealUrl = page.url();

    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(/1 deal still references this record/)).toBeVisible({
      timeout: 20_000,
    });
    await page.keyboard.press("Escape");

    await page.goto(dealUrl);
    await record.removeDeal();
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("ppl-11: the pagination bar counts the matching people", async ({ lists }) => {
    const people = lists("people");
    await people.goto();
    await people.searchFor(name);
    await expect(people.pagination).toHaveText("1–1 of 1 person", { timeout: 30_000 });
    await expect(people.main.getByText(/^Page 1 of \d+$/)).toBeVisible();
  });

  test("ppl-12: admin deletes the person and the list no longer finds them", async ({
    page,
    record,
    lists,
    shell,
  }) => {
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${name} deleted`)).toBeVisible({ timeout: 20_000 });
    await page.waitForURL(/\/people$/, { timeout: 30_000 });
    const people = lists("people");
    await people.searchFor(name);
    await expect(people.main.getByText(`No one matches “${name}”`)).toBeVisible({
      timeout: 30_000,
    });
    // The merged duplicate is inactive but still a record.
    await page.goto(duplicateUrl);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${duplicate} deleted`)).toBeVisible({ timeout: 20_000 });
    expect(confirmDialog(page)).toBeDefined();
  });
});

test.describe("Journey 4: People — form edges", () => {
  test("ppl-14: New person keeps Create disabled without a name and refuses a malformed email, sending nothing", async ({
    lists,
    dialogs,
    page,
  }) => {
    const people = lists("people");
    await people.goto();
    let posts = 0;
    await page.route(/\/api\/crm\/persons\/$/, (route) => {
      if (route.request().method() === "POST") posts++;
      return route.continue();
    });
    await people.newButton.click();
    const d = dialogs.person;
    await expect(d).toBeVisible();
    const create = d.getByRole("button", { name: "Create person" });
    await expect(create).toBeDisabled();
    await d.getByRole("textbox", { name: /^Name/ }).fill(personName());
    await expect(create).toBeEnabled();
    const emailBox = d.getByRole("textbox", { name: "Email" });
    await emailBox.fill("not-an-email");
    await create.click();
    await expect(d).toBeVisible();
    await expect(d.getByText("Enter an email like ada@example.com.")).toBeVisible();
    expect(posts).toBe(0);
    await d.getByRole("button", { name: "Cancel" }).click();
    await expect(d).toBeHidden();
  });

  test("ppl-15: a double click on Create person makes one person", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const twice = personName();
    const people = lists("people");
    await people.goto();
    let posts = 0;
    await page.route(/\/api\/crm\/persons\/$/, (route) => {
      if (route.request().method() === "POST") posts++;
      return route.continue();
    });
    await people.newButton.click();
    await dialogs.person.getByRole("textbox", { name: /^Name/ }).fill(twice);
    await dialogs.person.getByRole("button", { name: "Create person" }).dblclick();
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    expect(posts).toBe(1);
    await people.goto();
    await people.searchFor(twice);
    await expect(people.row(twice)).toHaveCount(1, { timeout: 30_000 });
    await people.open(twice);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${twice} deleted`)).toBeVisible({ timeout: 20_000 });
  });
  test("ppl-16: New person's Name stops at the server's 255-character limit", async ({
    lists,
    dialogs,
  }) => {
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await expect(dialogs.person.getByRole("textbox", { name: /^Name/ })).toHaveAttribute(
      "maxlength",
      "255",
    );
  });

  test("ppl-17: a person's email is a link of its own, and Edit Email opens the editor", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const who = personName();
    const address = `${who.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@example.com`;
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who, email: address });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const link = page.getByRole("link", { name: address });
    await expect(link).toHaveAttribute("href", `mailto:${encodeURIComponent(address)}`);
    await expect(link.locator("xpath=ancestor::button")).toHaveCount(0);
    const edit = page.getByRole("button", { name: "Edit Email" });
    const target = await edit.boundingBox();
    expect(
      Math.min(target?.width ?? 0, target?.height ?? 0),
      "Edit Email is a 24 px target",
    ).toBeGreaterThanOrEqual(24);
    await edit.click();
    await expect(page.locator('input[type="email"]')).toHaveValue(address);
    await page.keyboard.press("Escape");
    await expect(link).toBeVisible();
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${who} deleted`)).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("Journey 4: People — inline editing", () => {
  /** A fresh person's record; the test deletes it. */
  async function newPerson(
    { lists, dialogs, page }: { lists: (kind: "people") => ListPage; dialogs: Dialogs; page: Page },
    who = personName(),
  ) {
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    return who;
  }
  /** Counts the person PATCHes sent from now on. */
  async function patches(page: Page) {
    const sent = { count: 0 };
    await page.route(/\/api\/crm\/persons\/[0-9a-f-]{36}\/$/, (route) => {
      if (route.request().method() === "PATCH") sent.count++;
      return route.continue();
    });
    return sent;
  }

  test("ppl-18: a long name keeps the delete question’s buttons on screen", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    await newPerson({ lists, dialogs, page }, `${personName()}-${"x".repeat(200)}`);
    await record.menu("Delete person");
    const sure = page.getByRole("alertdialog");
    await expect(sure).toBeVisible();
    const width = page.viewportSize()?.width ?? 0;
    for (const name of ["Cancel", "Delete person"]) {
      const box = await sure.getByRole("button", { name, exact: true }).boundingBox();
      expect(!!box && box.x >= 0 && box.x + box.width <= width, `${name} on screen`).toBe(true);
    }
    await confirm(page, "Delete person");
    await expect(shell.toast(/ deleted$/)).toBeVisible({ timeout: 20_000 });
  });

  test("ppl-19: one Enter in an inline editor saves once", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    await newPerson({ lists, dialogs, page });
    const sent = await patches(page);
    await record.editField("Job title", "Saved once");
    expect(sent.count, "PATCHes for one Enter").toBe(1);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await record.deleteRecord("Delete person");
  });

  test("ppl-20: a refused save keeps the editor and its text, and names the field in the user’s words", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const who = await newPerson({ lists, dialogs, page });
    await page.route(/\/api\/crm\/persons\/[0-9a-f-]{36}\/$/, (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 400, json: { primary_email: ["Enter a valid email address."] } })
        : route.continue(),
    );
    const email = record.field("Email");
    await email.locator("dd").getByRole("button").first().click();
    const box = email.getByRole("textbox");
    // Well-formed, so the CRM sends it and the platform's refusal is what answers (ppl-27 refuses the rest).
    await box.fill("someone@example.com");
    await box.press("Enter");
    await expect(shell.toast(/Email: Enter a valid email address\./)).toBeVisible({
      timeout: 20_000,
    });
    await expect(shell.toast(/primary_email/)).toHaveCount(0);
    await expect(box).toHaveValue("someone@example.com");
    await page.keyboard.press("Escape");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    // An emptied name is refused on the spot: nothing is sent, the editor stays.
    const sent = await patches(page);
    await record.title(who).click();
    const name = record.main.getByRole("textbox", { name: "Name" });
    await name.fill("");
    await name.press("Enter");
    await expect(record.main.getByText("This can’t be empty.")).toBeVisible();
    await expect(name).toBeVisible();
    expect(sent.count).toBe(0);
    await page.keyboard.press("Escape");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await record.deleteRecord("Delete person");
  });

  test("ppl-21: Lifecycle is one named select, in Details; the header only shows the stage", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    await newPerson({ lists, dialogs, page });
    const lifecycle = record.main.getByRole("combobox", { name: "Lifecycle", exact: true });
    await expect(lifecycle).toHaveCount(1);
    await expect(record.field("Lifecycle").getByRole("combobox")).toHaveAccessibleName("Lifecycle");
    await record.deleteRecord("Delete person");
  });

  test("ppl-22: an open editor is named after its field, and Escape, Enter and Tab keep the focus on the page", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    await newPerson({ lists, dialogs, page });
    const job = record.field("Job title");
    const read = job.locator("dd").getByRole("button").first();
    const box = job.getByRole("textbox", { name: "Job title" });
    await read.click();
    await expect(box).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(read).toBeFocused();
    await read.press("Enter");
    await box.fill("Kept");
    await box.press("Enter");
    await expect(read).toContainText("Kept");
    await expect(read).toBeFocused();
    await read.press("Enter");
    await box.fill("Moved on");
    await page.keyboard.press("Tab");
    await expect(read).toContainText("Moved on");
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
    await record.deleteRecord("Delete person");
  });
});

test.describe("Journey 4: People — beyond the first page", () => {
  /** A fresh person's record and its id; the test deletes it. */
  async function newPerson({
    lists,
    dialogs,
    page,
  }: {
    lists: (kind: "people") => ListPage;
    dialogs: Dialogs;
    page: Page;
  }) {
    const who = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: who });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    return { who, id: page.url().split("/").pop()! };
  }
  const crm = (url: URL, path: string) => url.pathname.endsWith(`/api/crm/${path}`);
  const pageOf = (results: object[], count: number, at = 1) => ({
    count,
    next_page: at * 50 < count ? at + 1 : null,
    previous_page: at > 1 ? at - 1 : null,
    results,
  });

  test("ppl-23: admin finds a tag beyond the platform's first hundred through its search, in the tag picker and the Tags filter", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const { who } = await newPerson({ lists, dialogs, page });
    const tag = tagName();
    await record.addNewTag(tag);
    await expect(record.tagChip(tag)).toBeVisible({ timeout: 20_000 });
    await record.tagChip(tag).click();
    await expect(record.tagChip(tag)).toHaveCount(0, { timeout: 20_000 });
    // A platform with 140 tags: its first page is a hundred others, ours not among them (R14).
    const others = Array.from({ length: 100 }, (_, i) => ({
      id: 990_000 + i,
      name: `Aardvark ${String(i).padStart(3, "0")}`,
      color: "#64748b",
    }));
    await page.route(
      (url) => crm(url, "tags/") && !url.searchParams.get("search"),
      (route) => route.fulfill({ json: pageOf(others, 140) }),
    );
    await record
      .field("Tags")
      .getByRole("button", { name: /^Add( tag)?$/ })
      .click();
    await expect(page.getByRole("option", { name: "Aardvark 000" })).toBeVisible();
    await expect(page.getByRole("option", { name: tag })).toHaveCount(0);
    await page.getByPlaceholder("Find or create a tag…").fill(tag);
    await page.getByRole("option", { name: tag, exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(record.tagChip(tag)).toBeVisible({ timeout: 20_000 });

    const people = lists("people");
    await people.goto();
    await people.filter.click();
    await shell.menuItem("Tags").click();
    await people.main.getByRole("combobox", { name: "Tags" }).click();
    await expect(page.getByRole("option", { name: tag })).toHaveCount(0);
    await page.getByPlaceholder("Type to search…").fill(tag);
    await page.getByRole("option", { name: tag, exact: true }).click();
    await expect(people.main.getByRole("combobox", { name: "Tags" })).toHaveText(tag);
    await expect(people.row(who)).toHaveCount(1, { timeout: 30_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await people.open(who);
    await record.deleteRecord("Delete person");
  });

  test("ppl-24: admin pressing Enter twice in the timeline composer logs one activity", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    await newPerson({ lists, dialogs, page });
    const title = activityTitle();
    // The create takes a moment on the way: the second Enter lands while it is in flight.
    let posts = 0;
    await page.route(
      (url) => crm(url, "activities/"),
      async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        posts++;
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        return route.continue();
      },
    );
    await record.composerTitle.fill(title);
    await record.composerTitle.press("Enter");
    await record.composerTitle.press("Enter");
    await expect(record.timelineRow(title)).toHaveCount(1, { timeout: 30_000 });
    expect(posts, "activities created by two Enters").toBe(1);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await record.deleteRecord("Delete person");
  });

  test("ppl-25: admin pages the Deals tab and the timeline through every record, every owner read as “User #id”", async ({
    lists,
    dialogs,
    page,
    record,
  }) => {
    const { id } = await newPerson({ lists, dialogs, page });
    // More of each than one page holds, owned by members no capped list names (R14).
    const deal = (n: number) => ({
      id: 980_000 + n,
      title: `${dealTitle()} ${n}`,
      status: "open",
      lead_value: "100.00",
      currency: "USD",
      stage: 4_242,
      expected_close_date: null,
      owner: 4_100 + n,
    });
    const activity = (n: number) => ({
      id: 970_000 + n,
      title: `${activityTitle()} ${n}`,
      type: "task",
      schedule_from: null,
      is_done: false,
      owner: 4_100 + n,
      person: id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    const deals = Array.from({ length: 51 }, (_, n) => deal(n));
    const open = Array.from({ length: 51 }, (_, n) => activity(n));
    const at = (url: URL) => Number(url.searchParams.get("page") ?? 1);
    await page.route(
      (url) => crm(url, "deals/") && url.searchParams.get("person") === id,
      (route) => {
        const n = at(new URL(route.request().url()));
        return route.fulfill({ json: pageOf(deals.slice((n - 1) * 50, n * 50), 51, n) });
      },
    );
    await page.route(
      (url) => crm(url, "activities/") && url.searchParams.get("is_done") === "false",
      (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const n = at(new URL(route.request().url()));
        return route.fulfill({ json: pageOf(open.slice((n - 1) * 50, n * 50), 51, n) });
      },
    );
    await page.reload();
    const openSection = record.timelineSection("Open");
    await expect(page.getByRole("heading", { name: /^Open · 51/ })).toBeVisible({
      timeout: 30_000,
    });
    await expect(record.timelineRow(open[0].title)).toContainText("User #4100");
    await expect(openSection.getByText("1–50 of 51 activities")).toBeVisible();
    await openSection.getByRole("button", { name: "Next" }).click();
    await expect(record.timelineRow(open[50].title)).toContainText("User #4150", {
      timeout: 20_000,
    });
    await expect(record.timelineRow(open[0].title)).toHaveCount(0);

    await record.tab("Deals");
    await expect(record.tabpanel.getByText("51 deals", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(record.tabpanel.getByRole("row", { name: deals[0].title })).toContainText(
      "Stage #4242",
    );
    await record.tabpanel.getByRole("button", { name: "Next" }).click();
    await expect(record.tabpanel.getByRole("link", { name: deals[50].title })).toBeVisible({
      timeout: 20_000,
    });
    await expect(record.tabpanel.getByText("51–51 of 51 deals")).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await record.deleteRecord("Delete person");
  });
});

test.describe("Journey 4: People — QA pass 1", () => {
  test("ppl-28: admin typing an active person's email into New person sees a note linking to them, and Create still works", async ({
    page,
    lists,
    dialogs,
  }) => {
    const name = personName();
    const email = `e2e-${stamp()}@example.com`;
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name, email });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const first = new URL(page.url()).pathname;

    await people.goto();
    await people.newButton.click();
    const d = dialogs.person;
    await d.locator("#person-name").fill(personName());
    await d.locator("#person-email").fill(email);
    await expect(d.getByRole("link", { name })).toHaveAttribute("href", first, {
      timeout: 20_000,
    });
    await d.getByRole("button", { name: "Create person" }).click();
    await page.waitForURL(
      (u) => /\/people\/[0-9a-f-]{36}$/.test(u.pathname) && u.pathname !== first,
      { timeout: 30_000 },
    );
  });

  test("ppl-29: admin's merge candidates each show their email, organization and created date", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const { person } = await makeRecords(page, lists, dialogs);
    const name = personName();
    const email = `e2e-${stamp()}@example.com`;
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name, email });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.goto(person);
    await record.menu("Merge duplicates");
    await page.getByRole("textbox", { name: "Search people to merge" }).fill(name);
    const candidate = page.getByRole("dialog").getByRole("listitem").filter({ hasText: name });
    await expect(candidate).toContainText(
      new RegExp(`${esc(email)} · Created [A-Z][a-z]{2} \\d{1,2}, \\d{4}`),
      { timeout: 30_000 },
    );
    await page.keyboard.press("Escape");
  });

  test("ppl-30: admin sees whole-character initials for a name with emoji and non-Latin letters, in the list, on the record and among merge candidates", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const { person } = await makeRecords(page, lists, dialogs);
    // "E2E Person …" first, "Ñúñez" last: the initials are E and Ñ, whatever the emoji.
    const name = `${personName()} 🚀 Ñúñez`;
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const avatar = (scope: Locator) => scope.locator('[data-slot="avatar-fallback"]').first();
    await expect(avatar(page.getByRole("main"))).toHaveText("EÑ");

    await people.goto();
    await people.searchFor("Ñúñez");
    await expect(avatar(people.row(name).first())).toHaveText("EÑ", { timeout: 30_000 });

    await page.goto(person);
    await record.menu("Merge duplicates");
    await page.getByRole("textbox", { name: "Search people to merge" }).fill("Ñúñez");
    const candidate = page
      .getByRole("dialog")
      .getByRole("listitem")
      .filter({ has: page.getByRole("checkbox", { name: /^Merge E2E Person .* Ñúñez/ }) });
    await expect(avatar(candidate)).toHaveText("EÑ", { timeout: 30_000 });
    await page.keyboard.press("Escape");
  });

  test("ppl-26: admin re-picking the member a person is linked to sends nothing, and the dialog says they are already linked", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const { person } = await makeRecords(page, lists, dialogs);
    await page.goto(person);
    const me = await page.evaluate(() =>
      String(JSON.parse(localStorage.getItem("userData") ?? "{}").user_id ?? ""),
    );
    expect(me).not.toBe("");
    const d = dialogs.linkUser;
    const id = d.getByLabel("…or enter a user id");
    await record.menu("Link to user");
    await id.fill(me);
    await d.getByRole("button", { name: "Link user" }).click();
    await expect(d).toBeHidden({ timeout: 20_000 });

    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname.endsWith("/link-user/"))
        posts.push(r.url());
    });
    await record.menu("Link to user");
    await expect(d.getByRole("status")).toHaveText(/is already linked to this member\.$/);
    await expect(d.getByRole("button", { name: "Link user" })).toBeDisabled();
    await id.fill(me);
    await id.press("Enter");
    expect(posts).toEqual([]);
    await d.getByRole("button", { name: "Cancel" }).click();
  });

  test("ppl-27: admin's malformed email or phone without digits is refused where it is typed, in the CRM's words, and nothing is sent", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const { person } = await makeRecords(page, lists, dialogs);
    await page.goto(person);
    const patches: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && /\/api\/crm\/persons\//.test(r.url())) patches.push(r.url());
    });
    const email = "Enter an email like ada@example.com.";
    for (const [label, text, why] of [
      ["Email", "grace@", email],
      ["Other emails", "a@x.example, nope", email],
      ["Phones", "+1 555 0100, call me", "Enter a phone number with at least one digit."],
    ]) {
      const row = record.field(label);
      await row.locator("dd").getByRole("button").first().click();
      const box = row.getByRole("textbox");
      await box.fill(text);
      await box.press("Enter");
      await expect(row.getByText(why)).toBeVisible();
      await box.press("Escape");
    }
    expect(patches).toEqual([]);
  });
});
