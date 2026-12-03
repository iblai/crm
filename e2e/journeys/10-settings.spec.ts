/**
 * Journey 10 — Settings (admin)
 *
 * The three tabs, a pipeline with stages, the default pipeline (restored),
 * stage and pipeline deletion, a lead source, the About tab's organization
 * key, roles table and Manage roles. Serial on one pipeline.
 */
import { test, expect } from "../fixtures/crm-test";
import { pipelineName, SDK, sourceName } from "../fixtures/test-data";
import { checkAdminStatus, pickOption } from "../utils/app";
import { makeRecords } from "../utils/records";

test.describe.configure({ mode: "serial" });

const pipeline = pipelineName();
const source = sourceName();

test.describe("Journey 10: Settings — Admin", () => {
  test.beforeEach(async ({ shell, page }) => {
    const org = await shell.goto("");
    test.skip(!(await checkAdminStatus(page, org)), "Requires admin access");
  });

  test("set-01: the tabs switch with the ?tab= query", async ({ settings, page }) => {
    await settings.goto();
    await settings.tab("Lead sources").click();
    await expect(page).toHaveURL(/\/settings\?tab=sources$/);
    await settings.tab("About").click();
    await expect(page).toHaveURL(/\/settings\?tab=about$/);
    await settings.tab("Pipelines").click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("set-02: admin creates a pipeline and adds two stages", async ({
    settings,
    dialogs,
    shell,
  }) => {
    await settings.goto();
    await settings.newPipeline.click();
    await dialogs.createPipeline(pipeline);
    await expect(shell.toast(`Pipeline “${pipeline}” created`)).toBeVisible({ timeout: 20_000 });
    await settings.selectPipeline(pipeline);
    for (const stage of ["Qualify", "Proposal"]) {
      await settings.addStage.click();
      await dialogs.addStage(stage);
      await expect(shell.toast("Stage added")).toBeVisible({ timeout: 20_000 });
      await expect(settings.main.getByText(stage, { exact: true })).toBeVisible();
    }
  });

  test("set-03: Make default marks the pipeline and the original is restored", async ({
    settings,
    shell,
  }) => {
    await settings.goto();
    const current = settings.list
      .getByRole("button")
      .filter({ has: settings.page.getByText("Default", { exact: true }) })
      .first();
    await expect(current).toBeVisible({ timeout: 30_000 });
    const original = (await current.locator("span span").first().innerText()).trim();
    try {
      await settings.selectPipeline(pipeline);
      await settings.makeDefault.click();
      await expect(shell.toast(`“${pipeline}” is now the default pipeline`)).toBeVisible({
        timeout: 20_000,
      });
      await expect(settings.pipeline(pipeline)).toContainText("Default");
    } finally {
      await settings.selectPipeline(original);
      await settings.makeDefault.click();
      await expect(shell.toast(`“${original}” is now the default pipeline`)).toBeVisible({
        timeout: 20_000,
      });
    }
  });

  test("set-04: admin deletes a stage", async ({ settings, shell }) => {
    await settings.goto();
    await settings.selectPipeline(pipeline);
    await settings.deleteStage("Proposal");
    await expect(shell.toast("Stage deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("set-05: admin deletes the pipeline", async ({ settings, shell }) => {
    await settings.goto();
    await settings.selectPipeline(pipeline);
    await settings.removePipeline();
    await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
    await expect(settings.pipeline(pipeline)).toHaveCount(0);
  });

  test("set-06: admin creates and deletes a lead source", async ({ settings, dialogs, shell }) => {
    await settings.goto("sources");
    await settings.newLeadSource.click();
    await dialogs.createLeadSource(source);
    await expect(shell.toast(`Lead source “${source}” created`)).toBeVisible({ timeout: 20_000 });
    await settings.deleteLeadSource(source);
    await expect(shell.toast("Lead source deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("set-07: About shows the organization key and the CRM roles, and Manage roles opens Management", async ({
    settings,
    shell,
    page,
  }) => {
    await settings.goto("about");
    await expect(settings.orgKey).toHaveText(shell.orgKey);
    for (const role of ["CRM Viewer", "CRM User", "CRM Manager", "CRM Inviter"]) {
      await expect(settings.main.getByRole("cell", { name: role, exact: true })).toBeVisible();
    }
    await settings.manageRoles.click();
    await expect(
      shell.settings.getByRole("heading", { name: SDK.management, exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
  });
});

test.describe("Journey 10: Settings — touch pass", () => {
  test("set-08: deleting a stage or the pipeline asks first, and Cancel keeps both", async ({
    shell,
    page,
    settings,
    dialogs,
  }) => {
    await shell.goto("/settings");
    const stages = page.getByRole("button", { name: /^Delete stage / });
    await expect(stages.first()).toBeVisible({ timeout: 30_000 });
    const before = await stages.count();
    await stages.first().click();
    const stage = page.getByRole("alertdialog", { name: /^Delete stage/ });
    await expect(stage).toContainText("have to be moved before it can go");
    await stage.getByRole("button", { name: "Cancel" }).click();
    await expect(stage).toBeHidden();
    await expect(stages).toHaveCount(before);
    // The default pipeline has no Delete (set-09): a new one shows the question.
    const name = pipelineName();
    await settings.newPipeline.click();
    await dialogs.createPipeline(name);
    await expect(shell.toast(`Pipeline “${name}” created`)).toBeVisible({ timeout: 20_000 });
    await settings.selectPipeline(name);
    await settings.deletePipeline.click();
    const pipeline = page.getByRole("alertdialog", { name: /^Delete “/ });
    await expect(pipeline).toContainText("Every stage of this pipeline goes with it");
    await pipeline.getByRole("button", { name: "Cancel" }).click();
    await expect(pipeline).toBeHidden();
    await settings.removePipeline();
    await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
  });

  test("set-09: the default pipeline, where new deals land, offers no Delete", async ({
    shell,
    settings,
  }) => {
    await shell.goto("/settings");
    await expect(settings.main.getByText("Default pipeline", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(settings.deletePipeline).toHaveCount(0);
  });

  test("set-10: a pipeline takes one Won stage: the second is refused in Add stage", async ({
    shell,
    page,
    settings,
    dialogs,
  }) => {
    const name = pipelineName();
    await shell.goto("/settings");
    await settings.newPipeline.click();
    await dialogs.createPipeline(name);
    await expect(shell.toast(`Pipeline “${name}” created`)).toBeVisible({ timeout: 20_000 });
    try {
      await settings.selectPipeline(name);
      await settings.addStage.click();
      await dialogs.addStage("Closed", "Won");
      await expect(shell.toast("Stage added")).toBeVisible({ timeout: 20_000 });
      await settings.addStage.click();
      await dialogs.stage.getByRole("combobox", { name: "Stage outcome" }).click();
      await expect(page.getByRole("option", { name: "Won" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await expect(page.getByRole("option", { name: "Lost" })).not.toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await page.keyboard.press("Escape");
      await dialogs.stage.getByRole("button", { name: "Cancel" }).click();
    } finally {
      // A reload closes whatever an early failure left open.
      await page.reload();
      await settings.selectPipeline(name);
      await settings.removePipeline();
      await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
    }
  });

  test("set-11: Rotten after or a stage probability out of range is refused in place, and nothing is sent", async ({
    shell,
    page,
    settings,
    dialogs,
  }) => {
    const name = pipelineName();
    await shell.goto("/settings");
    await settings.newPipeline.click();
    await dialogs.createPipeline(name);
    await expect(shell.toast(`Pipeline “${name}” created`)).toBeVisible({ timeout: 20_000 });
    const patches: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes("/api/crm/pipelines/")) patches.push(r.url());
    });
    try {
      await settings.selectPipeline(name);
      await settings.addStage.click();
      await dialogs.addStage("Qualify");
      await expect(shell.toast("Stage added")).toBeVisible({ timeout: 20_000 });
      for (const [shown, field, typed, why] of [
        ["30", "Rotten after", "-3", "Enter a whole number of days; 0 means never."],
        ["50", "Probability of Qualify", "150", "Enter a whole number from 0 to 100."],
      ]) {
        await settings.main.getByRole("button", { name: shown, exact: true }).click();
        const input = settings.main.getByRole("spinbutton", { name: field });
        await input.fill(typed);
        await input.press("Enter");
        await expect(settings.main.getByText(why)).toBeVisible();
        await expect(input).toHaveAttribute("aria-invalid", "true");
        await input.press("Escape");
        await expect(settings.main.getByRole("button", { name: shown, exact: true })).toBeVisible();
      }
      expect(patches).toEqual([]);
    } finally {
      await page.reload();
      await settings.selectPipeline(name);
      await settings.removePipeline();
      await expect(shell.toast("Pipeline deleted")).toBeVisible({ timeout: 20_000 });
    }
  });
});

test.describe("Journey 10: Settings — QA pass 1", () => {
  test("set-13: admin's typed dashes and underscores stay in every Code field", async ({
    page,
    settings,
  }) => {
    const typed = "a-b_c-";
    const check = async (field: string) => {
      const code = page.locator(field);
      await code.fill("");
      await code.pressSequentially(typed);
      await expect(code).toHaveValue(typed);
      await page.keyboard.press("Escape");
    };
    await settings.goto();
    await settings.newPipeline.click();
    await check("#pipeline-code");
    await settings.addStage.click();
    await check("#stage-code");
    await settings.goto("sources");
    await settings.newLeadSource.click();
    await check("#source-code");
  });

  test("set-12: admin's outcome change on a stage that holds deals is refused in place, saying how many to move first", async ({
    page,
    lists,
    dialogs,
    record,
    settings,
  }) => {
    const { deal } = await makeRecords(page, lists, dialogs);
    await page.goto(deal);
    await record.win();
    await expect(page.getByRole("main").getByText("Won", { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    });
    const patches: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && /\/stages\/\d+\/$/.test(new URL(r.url()).pathname))
        patches.push(r.url());
    });
    await settings.goto();
    const won = settings.main
      .getByRole("combobox", { name: /^Outcome of / })
      .filter({ hasText: "Won" })
      .first();
    await won.click();
    await pickOption(page, "In flight");
    await expect(
      settings.main.getByRole("alert").filter({
        hasText: /^Move this stage’s \d+ deals? to another stage first\.$/,
      }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(won).toContainText("Won");
    expect(patches).toEqual([]);
  });
});
