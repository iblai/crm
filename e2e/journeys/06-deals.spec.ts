/**
 * Journey 6 — Deals
 *
 * A deal from the dialog, the board (card, move through the card menu, the
 * table layout), the deal page's status machine (stepper, lost, reopen, won),
 * its Activity and History tabs, the board's owner filter and deletion.
 * Serial: every test works on the deal deal-01 creates. The organization's
 * seeded default pipeline supplies the stages.
 */
import { test, expect } from "../fixtures/crm-test";
import { activityTitle, dealTitle, personName, pipelineName } from "../fixtures/test-data";
import { confirm, dialog, esc, field, pickOption } from "../utils/app";
import type { Dialogs } from "../page-objects/dialogs.page";
import type { SettingsPage } from "../page-objects/settings.page";
import type { Shell } from "../page-objects/shell.page";
import { makeRecords } from "../utils/records";

test.describe.configure({ mode: "serial" });

const person = personName();
const title = dealTitle();
let dealUrl = "";
let stages: string[] = [];

test.describe("Journey 6: Deals — Admin", () => {
  test("deal-01: admin creates a deal for a person from the Deals page", async ({
    lists,
    dialogs,
    page,
    shell,
  }) => {
    test.setTimeout(180_000);
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });

    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await dialogs.createDeal({ title, person });
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    dealUrl = page.url();
    await expect(shell.toast(`Deal “${title}” created`)).toBeVisible({ timeout: 20_000 });
  });

  test("deal-02: the board shows the new deal in the first stage", async ({ lists }) => {
    const deals = lists("deals");
    await deals.goto();
    await deals.searchFor(title);
    await expect(deals.stages().first()).toBeVisible({ timeout: 60_000 });
    stages = (await deals
      .stages()
      .evaluateAll((els) =>
        els.map((el) => (el.getAttribute("aria-label") ?? "").replace(/ stage$/, "")),
      )) as string[];
    expect(stages.length, "the default pipeline has stages").toBeGreaterThan(1);
    await expect(
      deals
        .stages()
        .first()
        .getByRole("button", { name: new RegExp(esc(title)) }),
    ).toBeVisible();
  });

  test("deal-03: the card's menu moves the deal to the next stage", async ({ lists }) => {
    const deals = lists("deals");
    await deals.goto();
    await deals.searchFor(title);
    await expect(deals.card(title).first()).toBeVisible({ timeout: 60_000 });
    await deals.moveCard(title, stages[1]);
    await expect(
      deals.stage(stages[1]).getByRole("button", { name: new RegExp(esc(title)) }),
    ).toBeVisible({
      timeout: 20_000,
    });
  });

  test("deal-21: admin's move the platform refuses puts the card back in its stage and says why", async ({
    lists,
    page,
    shell,
  }) => {
    const deals = lists("deals");
    await deals.goto();
    await deals.searchFor(title);
    await expect(deals.card(title).first()).toBeVisible({ timeout: 60_000 });
    // A refusal the throwaway platform won't give on its own (R14).
    await page.route(/\/api\/crm\/deals\/\d+\/move-stage\/$/, (route) =>
      route.fulfill({ status: 400, json: { detail: "This deal is locked." } }),
    );
    await deals.moveCard(title, stages[0]);
    await expect(shell.toast("This deal is locked.")).toBeVisible({ timeout: 20_000 });
    await expect(
      deals.stage(stages[1]).getByRole("button", { name: new RegExp(esc(title)) }),
    ).toBeVisible();
    await expect(
      deals.stage(stages[0]).getByRole("button", { name: new RegExp(esc(title)) }),
    ).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("deal-04: the Table layout lists the deal and the choice survives a reload", async ({
    lists,
    page,
  }) => {
    const deals = lists("deals");
    await deals.goto();
    try {
      await deals.table.click();
      await expect(deals.table).toHaveAttribute("aria-pressed", "true");
      await deals.searchFor(title);
      await expect(deals.row(title).first()).toBeVisible({ timeout: 30_000 });
      expect(await page.evaluate(() => localStorage.getItem("crm.deals.view"))).toBe("table");
      await page.reload();
      await expect(deals.table).toHaveAttribute("aria-pressed", "true", { timeout: 60_000 });
    } finally {
      await deals.board.click();
      await expect(deals.board).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("deal-05: the deal page moves, loses, reopens and wins the deal", async ({
    page,
    record,
    shell,
  }) => {
    test.setTimeout(180_000);
    await page.goto(dealUrl);
    await expect(record.stepper).toBeVisible({ timeout: 60_000 });
    await record.moveTo(stages[0]);
    await expect(shell.toast(`Moved to ${stages[0]}`)).toBeVisible({ timeout: 20_000 });
    await expect(record.currentStage(stages[0])).toBeVisible();

    await record.lose("Price");
    await expect(shell.toast("Deal marked lost")).toBeVisible({ timeout: 20_000 });
    await expect(record.main.getByText("Closed lost")).toBeVisible();

    await record.reopenDeal();
    await expect(shell.toast("Deal reopened")).toBeVisible({ timeout: 20_000 });
    await expect(record.markWon).toBeVisible();

    await record.win();
    await expect(shell.toast("Deal won 🎉")).toBeVisible({ timeout: 20_000 });
    await expect(record.main.getByText("Closed won")).toBeVisible();
  });

  test("deal-06: the Activity tab logs a call on the deal, done now, and Activities lists it under Done", async ({
    activities,
    page,
    record,
    shell,
  }) => {
    const call = activityTitle();
    await page.goto(dealUrl);
    await record.tab("Activity");
    await record.log(call, "Call");
    await expect(shell.toast("Activity logged")).toBeVisible({ timeout: 20_000 });
    await expect(record.timelineRow(call)).toBeVisible();
    // No time means it happened now (FR-064): it is not left unscheduled and out of Activities.
    await activities.goto();
    await activities.setStatus("Done");
    await expect(
      activities.row(call).getByRole("button", { name: "Mark as not done" }),
    ).toBeVisible({
      timeout: 20_000,
    });
  });

  test("deal-07: the History tab records the stage changes", async ({ page, record }) => {
    await page.goto(dealUrl);
    await record.tab("History");
    await expect(record.tabpanel.getByText("Stage", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    // The audit log keeps stage ids, status codes and UTC stamps; with no DM change naming them, a
    // stage reads "Stage #id" (FR-044), a status and a stamp as the record shows them.
    await expect(record.tabpanel).toContainText(/Stage #\d+ → Stage #\d+/);
    await expect(record.tabpanel).toContainText("Open → Won");
    await expect(record.tabpanel).not.toContainText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
  });

  test("deal-08: the board's owner filter narrows the request", async ({ lists, page }) => {
    const deals = lists("deals");
    await deals.goto();
    await expect(deals.stages().first()).toBeVisible({ timeout: 60_000 });
    const request = page.waitForRequest(
      (r) => r.url().includes("/deals/board/") && /[?&]owner=/.test(r.url()),
      { timeout: 20_000 },
    );
    await deals.filter.click();
    await deals.shell.menuItem("Owner").click();
    await deals.main.getByRole("combobox", { name: "Owner" }).click();
    // The listbox's first option is the empty "Unassigned", which sends no owner; pick a member.
    await page.getByRole("listbox").getByRole("option", { name: /E2E/ }).first().click();
    await request;
  });

  test("deal-10: on the board, Lost asks why and a reopen or Won asks first; nothing moves before", async ({
    lists,
    page,
    record,
  }) => {
    test.setTimeout(180_000);
    // The deal closed won in deal-05; the stepper names the pipeline's won and lost stages.
    await page.goto(dealUrl);
    await expect(record.stepper).toBeVisible({ timeout: 60_000 });
    const won = await record.stepper.locator('[aria-current="step"] span.truncate').innerText();
    const lost = await record.stepper
      .getByRole("button", { name: /: close this deal as lost$/ })
      .locator("span.truncate")
      .innerText();

    const deals = lists("deals");
    await deals.goto();
    await deals.searchFor(title);
    const cardIn = (stage: string) =>
      deals.stage(stage).getByRole("button", { name: new RegExp(esc(title)) });
    await expect(cardIn(won)).toBeVisible({ timeout: 60_000 });

    // The card's menu ends in the same move as a drop. A modal hides the board from the
    // accessibility tree, so where the card is is read once the dialog has closed.
    await deals.moveCard(title, lost);
    const why = dialog(page, "Mark this deal lost?");
    await expect(why).toBeVisible();
    await why.getByRole("button", { name: "Cancel" }).click();
    await expect(why).toBeHidden();
    await expect(cardIn(won)).toBeVisible();

    await deals.moveCard(title, lost);
    await why.locator("#lost-reason").fill("Price");
    await why.getByRole("button", { name: "Mark lost", exact: true }).click();
    await expect(cardIn(lost)).toBeVisible({ timeout: 20_000 });

    await deals.moveCard(title, stages[0]);
    await expect(page.getByRole("alertdialog", { name: "Reopen this deal?" })).toBeVisible();
    await confirm(page, "Reopen");
    await expect(cardIn(stages[0])).toBeVisible({ timeout: 20_000 });

    await deals.moveCard(title, won);
    const sure = page.getByRole("alertdialog", { name: `Move to ${won}?` });
    await expect(sure).toBeVisible();
    await sure.getByRole("button", { name: "Cancel" }).click();
    await expect(sure).toBeHidden();
    await expect(cardIn(stages[0])).toBeVisible();
  });

  test("deal-11: the deal page changes the person and, while open, the pipeline", async ({
    lists,
    dialogs,
    page,
    record,
    settings,
    shell,
  }) => {
    test.setTimeout(240_000);
    const other = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: other });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });

    const elsewhere = pipelineName();
    await settings.goto();
    await settings.newPipeline.click();
    await dialogs.createPipeline(elsewhere);
    await expect(shell.toast(`Pipeline “${elsewhere}” created`)).toBeVisible({ timeout: 20_000 });
    await settings.selectPipeline(elsewhere);
    await settings.addStage.click();
    await dialogs.addStage("Qualify");
    await expect(shell.toast("Stage added")).toBeVisible({ timeout: 20_000 });

    // deal-10 left the deal open, so its pipeline can change.
    await page.goto(dealUrl);
    await expect(record.stepper).toBeVisible({ timeout: 60_000 });
    const personLink = record.main.getByRole("link", { name: other, exact: true }).first();
    await dialogs.pick(record.field("Person"), new RegExp(esc(person)), other);
    await expect(personLink).toBeVisible({ timeout: 20_000 });

    // Another pipeline takes the deal to its first open stage.
    const pipelineSelect = record.field("Pipeline").getByRole("combobox");
    const home = (await pipelineSelect.innerText()).trim();
    await record.selectField("Pipeline", elsewhere);
    await expect(record.currentStage("Qualify")).toBeVisible({ timeout: 20_000 });

    await page.reload();
    await expect(record.currentStage("Qualify")).toBeVisible({ timeout: 60_000 });
    await expect(pipelineSelect).toContainText(elsewhere);
    await expect(personLink).toBeVisible();

    // Back home, so the new pipeline holds nothing and can go.
    await record.selectField("Pipeline", home);
    await expect(record.currentStage(stages[0])).toBeVisible({ timeout: 20_000 });
    await settings.goto();
    await settings.selectPipeline(elsewhere);
    await settings.removePipeline();
    await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("deal-09: admin deletes the deal", async ({ page, record, shell }) => {
    await page.goto(dealUrl);
    await expect(record.deleteDeal).toBeVisible({ timeout: 60_000 });
    await record.removeDeal();
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
    await page.waitForURL(/\/deals$/, { timeout: 30_000 });
  });
});

test.describe("Journey 6: Deals — touch pass", () => {
  test("deal-12: Mark won asks first, naming the deal, and Cancel keeps it open", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const title = dealTitle();
    const person = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await dialogs.createDeal({ title, person });
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    const won = page.getByRole("button", { name: "Mark won", exact: true });
    await won.click();
    const sure = page.getByRole("alertdialog", { name: "Mark this deal won?" });
    await expect(sure).toContainText(title);
    await sure.getByRole("button", { name: "Cancel" }).click();
    await expect(sure).toBeHidden();
    await expect(won).toBeVisible();
    await page.getByRole("button", { name: "Delete deal" }).click();
    await confirm(page, "Delete");
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${person} deleted`)).toBeVisible({ timeout: 20_000 });
  });

  test("deal-13: a deal's title in the Table layout is a link: Tab reaches it, Enter opens the deal", async ({
    lists,
    page,
  }) => {
    const deals = lists("deals");
    await deals.goto();
    try {
      await deals.table.click();
      await expect(deals.table).toHaveAttribute("aria-pressed", "true");
      const link = deals.rows.nth(1).locator('a[href*="/deals/"]');
      await expect(link).toHaveCount(1, { timeout: 30_000 });
      await link.focus();
      await expect(link).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/deals\/\d+$/, { timeout: 30_000 });
    } finally {
      await deals.goto();
      await deals.board.click();
      await expect(deals.board).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("deal-14: a deal title stops at 255 characters, and a toast that repeats it stays short", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const person = personName();
    const long = `${dealTitle()} ${"long ".repeat(60)}`.slice(0, 255);
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await expect(dialogs.deal.locator("#deal-title")).toHaveAttribute("maxlength", "255");
    await dialogs.createDeal({ title: long, person });
    const created = shell.toast(/^Deal “/);
    await expect(created).toBeVisible({ timeout: 30_000 });
    const box = await created.boundingBox();
    expect(box?.height ?? 0, "a toast with a 255-character title").toBeLessThan(120);
    // The whole sentence shows, its outcome word included: nothing is cut off at the end.
    const title = created.locator("[data-title]");
    await expect(title).toContainText(/created$/);
    expect(
      await title.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
      "the toast's text is not cut",
    ).toBe(true);
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    await page.getByRole("button", { name: "Delete deal" }).click();
    await confirm(page, "Delete");
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
    await expect(shell.toast(`${person} deleted`)).toBeVisible({ timeout: 20_000 });
  });

  test("deal-16: on the deal page, a click on a formatted value opens its editor", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const person = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await dialogs.createDeal({ title: dealTitle(), person });
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    const value = field(page, "Value");
    await value.locator("dd").getByRole("button").first().click();
    await value.locator("dd input").fill("1000");
    await value.locator("dd input").press("Enter");
    // The amount itself, not a pencil beside it, opens the editor.
    await value.locator("dd").getByText(/1,000/).click();
    await expect(value.locator("dd input")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Delete deal" }).click();
    await confirm(page, "Delete");
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
  });

  test("deal-17: every select in the deal page's Details has a name", async ({
    lists,
    dialogs,
    page,
    record,
    shell,
  }) => {
    const person = personName();
    const people = lists("people");
    await people.goto();
    await people.newButton.click();
    await dialogs.createPerson({ name: person });
    await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const personUrl = page.url();
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await dialogs.createDeal({ title: dealTitle(), person });
    await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
    // Pipeline is a select only while another pipeline has stages; Currency and Source always are.
    await expect(record.main.getByText("Currency", { exact: true })).toBeVisible();
    const selects = record.main.locator("dl").getByRole("combobox");
    expect(await selects.count()).toBeGreaterThanOrEqual(2);
    for (const select of await selects.all()) await expect(select).toHaveAccessibleName(/\S/);
    await page.getByRole("button", { name: "Delete deal" }).click();
    await confirm(page, "Delete");
    await expect(shell.toast("Deal deleted")).toBeVisible({ timeout: 20_000 });
    await page.goto(personUrl);
    await record.deleteRecord("Delete person");
  });

  test("deal-18: New deal drops the stage when the pipeline picked has none open", async ({
    lists,
    dialogs,
    page,
    settings,
    shell,
  }) => {
    await withStagelessPipeline({ settings, dialogs, shell }, async (name) => {
      const deals = lists("deals");
      await deals.goto();
      await deals.newButton.click();
      const d = dialogs.deal;
      const stage = d.getByRole("combobox", { name: "Stage", exact: true });
      // The default pipeline's first stage is picked first…
      await expect(stage).not.toHaveText(/^Stage\W*$/, { timeout: 30_000 });
      await d.getByRole("combobox", { name: "Pipeline", exact: true }).click();
      await pickOption(page, name);
      // …and does not stay behind as a raw id once a pipeline without stages is picked.
      // The trigger's text ends with its chevron ("Stage▼"; before the fix "7525▼").
      await expect(stage).toHaveText(/^Stage\W*$/);
      await expect(
        d.getByText("This pipeline has no open stage to start a deal in."),
      ).toBeVisible();
      await d.getByRole("button", { name: "Cancel" }).click();
    });
  });

  test("deal-19: the board of a pipeline without stages says so, not “No deals yet”", async ({
    lists,
    dialogs,
    page,
    settings,
    shell,
  }) => {
    await withStagelessPipeline({ settings, dialogs, shell }, async (name) => {
      const deals = lists("deals");
      await deals.goto();
      await deals.board.click();
      await deals.main.getByRole("combobox", { name: "Pipeline", exact: true }).click();
      await pickOption(page, name);
      await expect(deals.main.getByText(/This pipeline has no stages yet/)).toBeVisible({
        timeout: 30_000,
      });
      await expect(deals.main.getByText("No deals yet")).toHaveCount(0);
    });
  });

  test("deal-20: a stage's “N more deals” lists that stage's deals in the table", async ({
    lists,
    page,
  }) => {
    let stageId = 0;
    await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
      const response = await route.fetch();
      const board = await response.json();
      const first = board.stages[0];
      stageId = first.stage.id;
      first.count = first.deals.length + 3;
      first.has_more = true;
      await route.fulfill({ response, json: board });
    });
    const deals = lists("deals");
    await deals.goto();
    try {
      await deals.board.click();
      await expect(deals.board).toHaveAttribute("aria-pressed", "true");
      const more = deals.main.getByRole("button", { name: "3 more deals", exact: true });
      await expect(more).toBeVisible({ timeout: 30_000 });
      const listed = page.waitForRequest(
        (r) => /\/api\/crm\/deals\/\?/.test(r.url()) && r.url().includes(`stage=${stageId}`),
      );
      await more.click();
      await listed;
      await expect(deals.table).toHaveAttribute("aria-pressed", "true");
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await deals.goto();
      await deals.board.click();
      await expect(deals.board).toHaveAttribute("aria-pressed", "true");
    }
  });
});

test.describe("Journey 6: Deals — no default pipeline", () => {
  test("deal-22: on a platform without a default pipeline, Deals and New deal say so and pick none", async ({
    lists,
    page,
    dialogs,
  }) => {
    // A platform whose pipelines include no default one (R14).
    await page.route(
      (url) =>
        url.pathname.endsWith("/api/crm/pipelines/") &&
        url.searchParams.get("is_default") === "true",
      (route) =>
        route.fulfill({ json: { count: 0, next_page: null, previous_page: null, results: [] } }),
    );
    const deals = lists("deals");
    await deals.goto();
    await expect(deals.main.getByText("This platform has no default pipeline")).toBeVisible({
      timeout: 60_000,
    });
    const pipeline = deals.main.getByRole("combobox", { name: "Pipeline" });
    await expect(pipeline).toHaveText("Select…");
    await expect(deals.stages()).toHaveCount(0);
    await deals.newButton.click();
    await expect(
      dialogs.deal.getByText("This platform has no default pipeline: pick one."),
    ).toBeVisible();
    await expect(dialogs.deal.getByRole("combobox", { name: "Pipeline" })).toHaveText("Select…");
    await expect(dialogs.deal.getByRole("button", { name: "Create deal" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

/** A new pipeline with no stages for `run`, deleted afterwards. */
async function withStagelessPipeline(
  { settings, dialogs, shell }: { settings: SettingsPage; dialogs: Dialogs; shell: Shell },
  run: (name: string) => Promise<void>,
) {
  const name = pipelineName();
  await settings.goto();
  await settings.newPipeline.click();
  await dialogs.createPipeline(name);
  await expect(shell.toast(`Pipeline “${name}” created`)).toBeVisible({ timeout: 20_000 });
  try {
    await run(name);
  } finally {
    await settings.goto();
    await settings.selectPipeline(name);
    await settings.removePipeline();
    await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
  }
}

test.describe("Journey 6: Deals — QA pass 1", () => {
  test("deal-25: admin's deal page offers New deal's currencies, the configured default first", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const options = () => page.getByRole("option").allInnerTexts();
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    await dialogs.deal.getByRole("combobox", { name: "Currency" }).click();
    await expect(page.getByRole("option").first()).toBeVisible();
    const offered = await options();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    expect(offered.length).toBeGreaterThan(1);

    const { deal } = await makeRecords(page, lists, dialogs);
    await page.goto(deal);
    await record.field("Currency").getByRole("combobox").click();
    await expect(page.getByRole("option").first()).toBeVisible();
    expect(await options()).toEqual(offered);
    await page.keyboard.press("Escape");
  });

  test("deal-23: admin's cleared, negative or thirteen-digit Value is refused where it is typed, and nothing is sent", async ({
    page,
    lists,
    dialogs,
    record,
  }) => {
    const { deal } = await makeRecords(page, lists, dialogs);
    await page.goto(deal);
    const patches: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && /\/api\/crm\/deals\//.test(r.url())) patches.push(r.url());
    });
    const row = record.field("Value");
    const tooBig = "Enter 0 or more, with at most twelve digits before the point.";
    for (const [text, why] of [
      ["", "This can’t be empty."],
      ["-5", tooBig],
      ["1234567890123", tooBig],
    ]) {
      await row.locator("dd").getByRole("button").first().click();
      const box = row.locator("input");
      await box.fill(text);
      await box.press("Enter");
      await expect(row.getByText(why)).toBeVisible();
      await box.press("Escape");
    }
    expect(patches).toEqual([]);
  });

  test("deal-24: admin's Reopen names the stage the deal left and returns it there", async ({
    page,
    lists,
    dialogs,
    record,
    shell,
  }) => {
    const { deal } = await makeRecords(page, lists, dialogs);
    await page.goto(deal);
    const steps = page.getByRole("navigation", { name: "Pipeline stage" }).getByRole("button");
    const second = steps.nth(1);
    // "Qualified 25%: move this deal here" → the stage's name alone.
    const left = ((await second.getAttribute("aria-label")) ?? "")
      .split(":")[0]
      .replace(/ \d+%$/, "");
    await second.click();
    await expect(shell.toast(`Moved to ${left}`)).toBeVisible({ timeout: 20_000 });
    await record.win();
    await page.getByRole("button", { name: "Reopen", exact: true }).click();
    const question = page.getByRole("alertdialog", { name: "Reopen this deal?" });
    await expect(question).toContainText(`“${left}”`);
    await question.getByRole("button", { name: "Reopen", exact: true }).click();
    await expect(shell.toast("Deal reopened")).toBeVisible({ timeout: 20_000 });
    await expect(steps.and(page.locator('[aria-current="step"]'))).toHaveAccessibleName(
      new RegExp(`^${left}\\b`),
    );
  });
});
