import { expect, type Locator, type Page } from "@playwright/test";
import { APP_HOST } from "../fixtures/test-data";

export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The organization key in the current URL. */
export function orgFromUrl(page: Page): string {
  const match = page.url().match(/\/platform\/([^/?#]+)/);
  if (!match) throw new Error(`No organization in ${page.url()}`);
  return decodeURIComponent(match[1]);
}

/** Open the app root and land on the signed-in user's organization; returns its key. */
export async function gotoHome(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => /\/platform\/[^/]+/.test(url.pathname), { timeout: 60_000 });
  return orgFromUrl(page);
}

export const platformUrl = (org: string, path = "") =>
  `${APP_HOST}/platform/${encodeURIComponent(org)}${path}`;

/** The page's h1: the title may be followed by a count badge, so never `exact`. */
export function heading(page: Page, title: string): Locator {
  return page.getByRole("heading", { level: 1, name: new RegExp(`^${esc(title)}\\b`) });
}

/** The SDK stores the user's organizations in localStorage; `is_admin` is per organization. */
export function checkAdminStatus(page: Page, org: string): Promise<boolean> {
  return page.evaluate((key) => {
    try {
      const tenants: Array<{ key: string; is_admin?: boolean }> = JSON.parse(
        localStorage.getItem("tenants") ?? "[]",
      );
      return !!tenants.find((t) => t.key === key)?.is_admin;
    } catch {
      return false;
    }
  }, org);
}

/** True when the locator becomes visible within `timeout` (`isVisible()` never waits). */
export function isVisibleWithin(locator: Locator, timeout = 5_000): Promise<boolean> {
  return locator.waitFor({ state: "visible", timeout }).then(
    () => true,
    () => false,
  );
}

/** The document is never wider than the viewport: nothing scrolls sideways. */
export async function expectNoSidewaysOverflow(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      { message: `${page.url()} is wider than the viewport`, timeout: 15_000 },
    )
    .toBeLessThanOrEqual(0);
}

export const SHEET = '[data-sidebar="sidebar"][data-mobile="true"]';

/**
 * Open the phone sidebar sheet and wait out its animation. Measured in the SIS:
 * right after a sheet row navigated, the first toggle tap is swallowed.
 */
export async function openSheet(page: Page) {
  const toggle = page.getByRole("button", { name: "Toggle sidebar" });
  const settled = (sel: string) => {
    const el = document.querySelector(sel);
    return !!el && el.getAttribute("data-state") === "open" && el.getAnimations().length === 0;
  };
  await expect(async () => {
    await toggle.click();
    await page.waitForFunction(settled, SHEET, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });
}

export const main = (page: Page) => page.locator("#main-content");

export const dialog = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });

export const confirmDialog = (page: Page) => page.getByRole("alertdialog");

/** Press the confirm dialog's action button. */
export async function confirm(page: Page, label: string) {
  await confirmDialog(page).getByRole("button", { name: label, exact: true }).click();
}

export const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

/** A labelled row in a record's field panel (`<dt>label</dt><dd>…</dd>`); a help tip's text may follow the label. */
export function field(page: Page, label: string): Locator {
  return main(page)
    .locator("dl > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
}

/** Pick an option in an open Base UI select / menu listbox. */
export async function pickOption(page: Page, name: string | RegExp) {
  await page.getByRole("option", { name, exact: typeof name === "string" }).click();
}

/**
 * What starts off the content line or ends off its twin (FR-027), measured on what is painted:
 * text, `svg`/`img`, and boxes with a visible border or background, skipping rects of 1 px or
 * less and anything as wide as the content (smooth `70f9dc36`, `d65a6407`). The page title's row
 * sets the line, or the title's own box when the header is one (a record's card); the top bar's
 * first item, the toolbar and each block of the page start on it, and the top bar's right cluster
 * ends where the title row's actions, and the toolbar's right-hand cluster, do. Empty on a page
 * without a title.
 */
export async function alignmentMisses(page: Page): Promise<string[]> {
  // Let slide-ins finish; infinite animations (spinners) never do.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  return page.evaluate(() => {
    const main = document.querySelector("main#main-content");
    const bar = main?.parentElement?.querySelector(":scope > header");
    const h1 = main?.querySelector("h1");
    if (!main || !bar || !h1) return [];
    const area = main.getBoundingClientRect();
    const transparent = (c: string) => c === "transparent" || /^rgba\(.*,\s*0\)$/.test(c);
    const edges = (root: Element) => {
      let left = Infinity;
      let right = -Infinity;
      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      );
      for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
        let rect: DOMRect;
        if (node.nodeType === Node.TEXT_NODE) {
          const parent = node.parentElement;
          if (!node.textContent?.trim() || !parent) continue;
          if (getComputedStyle(parent).visibility === "hidden") continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          rect = range.getBoundingClientRect();
        } else {
          const el = node as Element;
          const s = getComputedStyle(el);
          const painted =
            el.tagName.toLowerCase() === "svg" ||
            el.tagName === "IMG" ||
            (parseFloat(s.borderLeftWidth) > 0 && !transparent(s.borderLeftColor)) ||
            !transparent(s.backgroundColor) ||
            s.backgroundImage !== "none";
          if (!painted || s.visibility === "hidden") continue;
          rect = el.getBoundingClientRect();
        }
        if (rect.width <= 1 || rect.height <= 1 || rect.width >= area.width - 1) continue;
        left = Math.min(left, rect.left);
        right = Math.max(right, rect.right);
      }
      return left === Infinity
        ? null
        : { left: Math.round(left - area.left), right: Math.round(area.right - right) };
    };
    const label = (el: Element) =>
      `${el.tagName.toLowerCase()}.${String(el.getAttribute("class")).split(" ").slice(0, 3).join(".")}`;
    const near = (a: number, b: number) => Math.abs(a - b) <= 1;

    // The page header (the block holding the title): its title row, then its toolbar row. A
    // header that is a box of its own (a record's card) lines up by its outer edge instead.
    let root: Element = main;
    while (root.children.length === 1) root = root.children[0];
    const header = [...root.children].find((el) => el.contains(h1)) ?? h1;
    const box = getComputedStyle(header);
    const boxed =
      header.getBoundingClientRect().width < area.width - 1 &&
      ((parseFloat(box.borderLeftWidth) > 0 && !transparent(box.borderLeftColor)) ||
        !transparent(box.backgroundColor));
    const titleRow = boxed
      ? header
      : ([...header.children].find((el) => el.contains(h1)) ?? header);
    const title = edges(titleRow);
    if (!title) return [];
    const line = title.left;
    const off: string[] = [];
    const top = edges(bar);
    if (top && !near(top.left, line))
      off.push(`the top bar starts at ${top.left}, the title at ${line}`);
    const actions = boxed
      ? title
      : titleRow.children.length > 1
        ? edges(titleRow.lastElementChild!)
        : null;
    if (top && actions && !near(top.right, actions.right))
      off.push(`the top bar ends ${top.right} in, the title row's actions ${actions.right}`);
    const toolbar = boxed ? null : titleRow.nextElementSibling;
    if (toolbar) {
      const t = edges(toolbar);
      if (t && !near(t.left, line))
        off.push(`the toolbar starts at ${t.left}, the title at ${line}`);
      const end = [...toolbar.querySelectorAll("*")].find(
        (el) => getComputedStyle(el).justifyContent === "flex-end",
      );
      const e = end ? edges(end) : null;
      if (top && e && !near(e.right, top.right))
        off.push(`the toolbar ends ${e.right} in, the top bar ${top.right}`);
    }
    // Each block of the page after its header.
    for (let block = header.nextElementSibling; block; block = block.nextElementSibling) {
      const b = edges(block);
      if (b && !near(b.left, line))
        off.push(`${label(block)} starts at ${b.left}, the title at ${line}`);
    }
    return off;
  });
}

/** The community platform. */
export const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";

/** web-utils reads an organization's metadata from the membership list: serve `edit` there too. */
export async function editListedMetadata(
  page: Page,
  edit: (metadata: Record<string, unknown>) => Record<string, unknown>,
) {
  await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
    const res = await route.fetch();
    const all = (await res.json()) as { key: string; metadata?: Record<string, unknown> }[];
    await route.fulfill({
      response: res,
      json: all.map((p) => (p.key === MAIN ? p : { ...p, metadata: edit(p.metadata ?? {}) })),
    });
  });
}
