/**
 * Journey 17 — Accessibility (WCAG 2.1 A/AA through axe)
 *
 * Every page route as the admin, and the preview as the member: no serious or
 * critical axe violation, colour contrast included. A rule the SDK fails
 * becomes a `// fixme:` with its id, never a silent exclusion. Each loading
 * screen is the spinner alone, named for screen readers.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/crm-test";
import { APP_HOST, MEMBER_EMAIL, MEMBER_PASSWORD, PAGES, stamp } from "../fixtures/test-data";
import { main, platformUrl } from "../utils/app";
import { makeRecords } from "../utils/records";

/** The serious and critical axe violations on the page, one line each. */
async function violations(page: Page, where: string): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found: string[] = [];
  for (const violation of results.violations) {
    // fixme: label-content-name-mismatch — the SDK's UserProfileDropdown trigger shows the initials but is named "More options".
    const nodes =
      violation.id === "label-content-name-mismatch"
        ? violation.nodes.filter((n) => !n.html.includes('aria-label="More options"'))
        : violation.nodes;
    if (nodes.length && (violation.impact === "serious" || violation.impact === "critical"))
      found.push(
        `${where}: ${violation.id} (${violation.impact}) × ${nodes.length} — ${violation.help}: ${nodes
          .map((n) => {
            const d = n.any[0]?.data as {
              fgColor?: string;
              bgColor?: string;
              contrastRatio?: number;
            };
            const colors = d?.fgColor ? ` ${d.fgColor} on ${d.bgColor} ${d.contrastRatio}:1` : "";
            return `${n.html.replace(/\s+/g, " ").slice(0, 90)}${colors}`;
          })
          .join(" | ")}`,
      );
  }
  return found;
}

test.describe("Journey 17: Accessibility — Admin", () => {
  test("a11y-01: every page has no serious or critical axe violations, colour contrast included", async ({
    shell,
    page,
  }) => {
    test.setTimeout(300_000);
    const org = await shell.goto("");
    const found: string[] = [];
    for (const [path, title] of PAGES) {
      await page.goto(platformUrl(org, path));
      await expect(shell.heading(title)).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      found.push(...(await violations(page, path || "/")));
    }
    expect(found, "serious or critical axe violations").toEqual([]);
  });

  test("a11y-05: every page route of the inventory, the platform preview included, has no serious or critical axe violations", async ({
    shell,
    page,
    lists,
    dialogs,
    memberPage,
  }) => {
    test.setTimeout(420_000);
    const org = await shell.goto("");
    const records = await makeRecords(page, lists, dialogs);
    const found: string[] = [];
    const check = async (who: Page, path: string) => {
      await who.goto(`${APP_HOST}${path}`);
      await expect(who.locator("h1").first()).toBeVisible({ timeout: 60_000 });
      await who.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      found.push(...(await violations(who, path)));
    };
    for (const path of [
      ...Object.values(records),
      `/platform/${encodeURIComponent(org)}/onboarding`,
      "/join",
      "/error/403",
      "/error/404",
      "/no-such-page",
    ])
      await check(page, path);
    if (MEMBER_EMAIL && MEMBER_PASSWORD)
      await check(memberPage, `/platform/e2e-nowhere-${stamp()}`);
    expect(found, "serious or critical axe violations").toEqual([]);
  });

  test("a11y-06: each loading screen, held open by a stalled request, is the spinner alone with an accessible name", async ({
    shell,
    page,
    lists,
    dialogs,
  }) => {
    test.setTimeout(300_000);
    const org = await shell.goto("");
    const records = await makeRecords(page, lists, dialogs);
    // Every CRM read stalls: each page stays on its loading screens.
    await page.route("**/api/crm/**", (route) =>
      route.request().method() === "GET" ? undefined : route.continue(),
    );
    const paths = [
      ...PAGES.filter(([path]) => path !== "/notifications").map(([path]) =>
        platformUrl(org, path),
      ),
      ...Object.values(records).map((path) => `${APP_HOST}${path}`),
    ];
    for (const url of paths) {
      await page.goto(url);
      const spinners = main(page).getByRole("status");
      await expect(spinners.first()).toBeVisible({ timeout: 60_000 });
      for (const spinner of await spinners.all()) {
        await expect(spinner, url).toHaveAccessibleName(/\S/);
        await expect(spinner, url).toHaveText("");
      }
      await expect(main(page).locator('[data-slot="skeleton"]'), url).toHaveCount(0);
    }
  });
});

test.describe("Journey 17: Accessibility — touch pass", () => {
  test("a11y-02: a People row holds a link to its person", async ({ lists }) => {
    const people = lists("people");
    await people.goto();
    await expect(people.rows.nth(1).locator('a[href*="/people/"]')).toHaveCount(1, {
      timeout: 30_000,
    });
  });

  test("a11y-03: dialog fields are named by their labels, never by the help beside them", async ({
    lists,
    dialogs,
    activities,
    page,
  }) => {
    const deals = lists("deals");
    await deals.goto();
    await deals.newButton.click();
    const d = dialogs.deal;
    await expect(d.locator("#deal-value")).toHaveAccessibleName("Value");
    await expect(d.locator("#deal-close")).toHaveAccessibleName("Expected close");
    for (const name of ["Pipeline", "Stage", "Currency", "Source"])
      await expect(d.getByRole("combobox", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden();
    await activities.goto();
    await activities.newButton.click();
    await expect(dialogs.activity.locator("#activity-from")).toHaveAccessibleName("Starts");
  });
});

test.describe("Journey 17: Accessibility — focus", () => {
  test("a11y-04: a sidebar row's focus ring has 3:1 contrast with the sidebar", async ({
    shell,
    page,
  }) => {
    await shell.goto("");
    const row = shell.navRow("People");
    await row.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(row).toBeFocused();
    const ratio = await row.evaluate((el) => {
      const lum = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const sidebar = lum([250, 250, 250]);
      const shadows = getComputedStyle(el).boxShadow.matchAll(
        /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g,
      );
      // Tailwind's unused shadow layers are transparent black: not a ring.
      const rings = [...shadows].filter((m) => m[4] !== "0");
      return Math.max(
        0,
        ...rings.map((m) => {
          const l = lum([+m[1], +m[2], +m[3]]);
          return (Math.max(l, sidebar) + 0.05) / (Math.min(l, sidebar) + 0.05);
        }),
      );
    });
    expect(ratio, "focus ring contrast").toBeGreaterThanOrEqual(3);
  });
});

test.describe("Journey 17: Accessibility — QA pass 1", () => {
  test("a11y-07: admin's every open dialog, menu, picker, sheet and the palette, on a page with rows, has no serious or critical axe violations, colour contrast included", async ({
    page,
    lists,
    dialogs,
    record,
    shell,
  }) => {
    test.setTimeout(300_000);
    const { person, deal } = await makeRecords(page, lists, dialogs);
    const found: string[] = [];
    const scan = async (where: string, open: () => Promise<unknown>) => {
      await open();
      await page.waitForTimeout(300); // the overlay's entry animation
      found.push(...(await violations(page, where)));
      await page.keyboard.press("Escape");
    };
    const people = lists("people");
    await people.goto();
    await scan("New person", () => people.newButton.click());
    await scan("the palette", () => shell.openPalette());

    await page.goto(person);
    await expect(record.main.locator("h1")).toBeVisible({ timeout: 30_000 });
    const row = (label: string) => record.field(label).locator("dd").getByRole("button").first();
    await scan("the record menu", () =>
      record.main.getByRole("button", { name: "More actions" }).first().click(),
    );
    await scan("the owner picker", () => record.field("Owner").getByRole("combobox").click());
    await scan("the search picker", () => row("Organization").click());
    await scan("the tag picker", () =>
      record.main.getByRole("button", { name: "Add tag" }).click(),
    );

    await page.goto(deal);
    await expect(record.main.locator("h1")).toBeVisible({ timeout: 30_000 });
    await scan("the lookup picker", () =>
      record.main.getByRole("combobox", { name: "Pipeline" }).click(),
    );
    await scan("the Mark won question", () =>
      record.main.getByRole("button", { name: "Mark won" }).click(),
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await people.goto();
    await scan("the phone sheet", () => shell.openSheet());
    expect(found, "serious or critical axe violations in an open overlay").toEqual([]);
  });

  test("a11y-08: admin finds every control named from its visible text, and edit cues shown on keyboard focus", async ({
    page,
    lists,
    dialogs,
    record,
    settings,
  }) => {
    const { person, deal } = await makeRecords(page, lists, dialogs);
    const mismatched = () =>
      page.evaluate(() =>
        // A combobox shows its value and is named by its field; the SDK's profile trigger is named
        // "More options" over the initials (fixme, as in violations()).
        [...document.querySelectorAll("button[aria-label], a[aria-label]")]
          .filter(
            (el) =>
              el.getAttribute("role") !== "combobox" &&
              el.getAttribute("aria-label") !== "More options",
          )
          .map((el) => ({
            text: (el as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
            label: el.getAttribute("aria-label")?.trim() ?? "",
          }))
          .filter(
            ({ text, label }) =>
              /\p{L}/u.test(text) && !label.toLowerCase().startsWith(text.toLowerCase()),
          )
          .map(({ text, label }) => `"${label}" on "${text}"`),
      );
    for (const path of [person, deal]) {
      await page.goto(path);
      await expect(record.main.locator("h1")).toBeVisible({ timeout: 30_000 });
      expect(await mismatched(), path).toEqual([]);
    }
    await settings.goto("about");
    expect(await mismatched(), "About").toEqual([]);

    // The pencil a pointer finds on hover, the keyboard finds on focus.
    await page.goto(person);
    const job = record.field("Job title").locator("dd").getByRole("button").first();
    await job.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(job).toBeFocused();
    await expect(job.locator("svg").last()).toHaveCSS("opacity", "1");
  });
});
