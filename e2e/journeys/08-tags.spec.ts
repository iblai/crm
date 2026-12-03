/**
 * Journey 8 — Tags
 *
 * Create, search, recolour, filter the People list by a tag and delete it.
 * Serial: every test works on the tag tag-01 creates.
 */
import { test, expect } from "../fixtures/crm-test";
import { personName, tagName } from "../fixtures/test-data";

test.describe.configure({ mode: "serial" });

const tag = tagName();
const person = personName();

test.describe("Journey 8: Tags — Admin", () => {
  test("tag-01: admin creates a tag from the Tags page", async ({ lists, dialogs, shell }) => {
    const tags = lists("tags");
    await tags.goto();
    await tags.newButton.click();
    await dialogs.createTag(tag);
    await expect(shell.toast(`Tag “${tag}” created`)).toBeVisible({ timeout: 20_000 });
    await expect(tags.tagDelete(tag)).toBeVisible();
  });

  test("tag-02: the search finds the tag and says when nothing matches", async ({ lists }) => {
    const tags = lists("tags");
    await tags.goto();
    await tags.searchFor(tag);
    await expect(tags.tagDelete(tag)).toBeVisible({ timeout: 20_000 });
    await tags.searchFor("zzqx-no-such-tag-7f3a");
    await expect(tags.main.getByText("No tags match that search")).toBeVisible({ timeout: 20_000 });
  });

  test("tag-03: the colour picker recolours the tag", async ({ lists }) => {
    const tags = lists("tags");
    await tags.goto();
    await tags.searchFor(tag);
    await expect(tags.tagColor(tag)).toBeVisible({ timeout: 20_000 });
    await tags.recolorTag(tag, "#db2777");
    await expect(tags.tagColor(tag)).toHaveCSS("background-color", "rgb(219, 39, 119)");
  });

  test("tag-04: the People list filters by the tag", async ({ lists, dialogs, record, page }) => {
    test.setTimeout(180_000);
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await record
      .field("Tags")
      .getByRole("button", { name: /^Add( tag)?$/ })
      .click();
    await page.getByPlaceholder("Find or create a tag…").fill(tag);
    await page.getByRole("option", { name: tag, exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(record.tagChip(tag)).toBeVisible();

    await people.goto();
    await people.addFilter("Tags", tag);
    await expect(people.row(person).first()).toBeVisible({ timeout: 30_000 });
    await expect(people.rows.filter({ hasText: "E2E Person" })).toHaveCount(1);
  });

  test("tag-05: admin deletes the tag", async ({ lists, shell }) => {
    const tags = lists("tags");
    await tags.goto();
    await tags.searchFor(tag);
    await tags.tagDelete(tag).click();
    await shell.confirm("Delete tag");
    await expect(shell.toast("Tag deleted")).toBeVisible({ timeout: 20_000 });
    await expect(tags.tagDelete(tag)).toHaveCount(0);
  });

  test("tag-06: admin gets one tag for Enter pressed twice, and Create stays disabled while the hex is invalid", async ({
    lists,
    dialogs,
    shell,
    page,
  }) => {
    const name = tagName();
    const tags = lists("tags");
    await tags.goto();
    // Counted at the network: the platform refuses a second tag of the same name, so one card proves nothing.
    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname.endsWith("/api/crm/tags/"))
        posts.push(r.url());
    });
    await tags.newButton.click();
    const d = dialogs.tag;
    const field = d.locator("#tag-name");
    const create = d.getByRole("button", { name: "Create tag" });
    await field.fill(name);
    await d.locator("#tag-hex").fill("#db277");
    await expect(create).toBeDisabled();
    await expect(d.getByText("Use a 6-digit hex like #0058cc.")).toBeVisible();
    await field.press("Enter");
    await d.locator("#tag-hex").fill("#db2777");
    await expect(create).toBeEnabled();
    expect(posts).toHaveLength(0);
    await field.press("Enter");
    await field.press("Enter", { timeout: 1_000 }).catch(() => {}); // the dialog may already be gone
    await expect(shell.toast(`Tag “${name}” created`)).toBeVisible({ timeout: 20_000 });
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    expect(posts).toHaveLength(1);
    await tags.searchFor(name);
    await expect(tags.tagColor(name)).toHaveCSS("background-color", "rgb(219, 39, 119)");
    await tags.tagDelete(name).click();
    await shell.confirm("Delete tag");
    await expect(shell.toast("Tag deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("tag-07: admin's typed hex saves once, on Enter or when the field is left, and never per keystroke", async ({
    lists,
    dialogs,
    shell,
    page,
  }) => {
    const name = tagName();
    const tags = lists("tags");
    await tags.goto();
    await tags.newButton.click();
    await dialogs.createTag(name);
    await tags.searchFor(name);
    const saves: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && /\/api\/crm\/tags\/\d+\/$/.test(new URL(r.url()).pathname))
        saves.push(r.postData() ?? "");
    });
    const hex = page.locator("#tag-hex");
    for (const [color, leave] of [
      ["#123456", "Enter"],
      ["#654321", "Tab"],
    ]) {
      await tags.tagColor(name).click();
      await hex.fill("");
      await hex.pressSequentially(color);
      expect(saves).toHaveLength(color === "#123456" ? 0 : 1);
      await hex.press(leave);
      await expect.poll(() => saves.length).toBe(color === "#123456" ? 1 : 2);
      await page.keyboard.press("Escape");
    }
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    expect(saves.map((body) => JSON.parse(body).color)).toEqual(["#123456", "#654321"]);
    await tags.tagDelete(name).click();
    await shell.confirm("Delete tag");
    await expect(shell.toast("Tag deleted")).toBeVisible({ timeout: 20_000 });
  });
});
