/**
 * Journey 20 — Find leads
 *
 * A course in, the Lead finder agent's searches, and the people it found saved
 * in People. The agent's answer is canned and the CRM's people, organizations
 * and tags are kept in memory, so a run costs no credits and writes nothing.
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "../fixtures/crm-test";
import { editListedMetadata, expectNoSidewaysOverflow, gotoHome, platformUrl } from "../utils/app";

const COURSE = "How to Use Claude";

const lead = (over: Record<string, string>) => ({
  organisation: "Riverbend College",
  website: "https://riverbend.example",
  type: "college",
  location: "Ohio, USA",
  why_it_fits: "Its evening program is for working adults.",
  contact_name: "Dana Rivera",
  contact_role: "Head of Continuing Education",
  contact_email: "dana.rivera@riverbend.example",
  contact_phone: "",
  contact_url: "https://riverbend.example/staff",
  source_url: "https://riverbend.example/staff",
  ...over,
});

const NEW = lead({});
const KNOWN = lead({
  organisation: "Northgate University",
  website: "https://northgate.example",
  contact_name: "Priya Nair",
  contact_email: "Priya.Nair@northgate.example",
  contact_url: "https://northgate.example/team",
});
/** One lead per reason to leave one out. */
const LEFT_OUT = [
  lead({ contact_name: "Education Committee", contact_email: "info@riverbend.example" }),
  lead({ contact_name: "Lee Chen", contact_email: "lee.chen@gmail.com" }),
  lead({ contact_name: "Omar Haddad", contact_email: "omar@elsewhere.example" }),
  lead({
    organisation: "Lakeside Guild",
    website: "https://lakeside.example",
    contact_name: "Ines Duarte",
    contact_email: "ines@lakeside.example",
    contact_url: "https://lakeside.example/people",
  }),
];
/** The pages the agent opened: Lakeside's is not among them. */
const OPENED = ["https://riverbend.example/staff", "https://northgate.example/team"];

type Row = Record<string, unknown> & { id: string | number };

/** People, organizations and tags held in memory; every other CRM call goes to the platform. */
async function fakeCrm(page: Page, seed: { people?: Row[]; tags?: Row[] } = {}) {
  const people: Row[] = [...(seed.people ?? [])];
  const tags: Row[] = [...(seed.tags ?? [])];
  const orgs: Row[] = [];
  const tagged = new Map<string, Set<string>>();
  const created: Record<string, unknown>[] = [];
  const list = (results: Row[]) => ({
    count: results.length,
    next_page: null,
    previous_page: null,
    results,
  });

  await page.route(/\/dm\/api\/crm\/(tags|organizations|persons)\//, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const [, kind, id, sub] = url.pathname.match(/\/crm\/(\w+)\/(?:([^/]+)\/)?(?:(\w+)\/)?$/) ?? [];
    const method = req.method();
    const body =
      method === "GET" || method === "DELETE"
        ? {}
        : ((req.postDataJSON() ?? {}) as Record<string, unknown>);

    if (kind === "tags") {
      if (method === "GET" && id) {
        return route.fulfill({ json: tags.find((t) => String(t.id) === id) });
      }
      if (method === "GET") {
        const name = url.searchParams.get("name");
        return route.fulfill({ json: list(tags.filter((t) => !name || t.name === name)) });
      }
      if (method === "DELETE") {
        tags.splice(
          tags.findIndex((t) => String(t.id) === id),
          1,
        );
        return route.fulfill({ status: 204 });
      }
      if (method === "POST") {
        const row = { id: 9000 + tags.length, created_at: new Date().toISOString(), ...body };
        tags.push(row);
        return route.fulfill({ status: 201, json: row });
      }
      const row = tags.find((t) => String(t.id) === id);
      return route.fulfill({ json: Object.assign(row ?? {}, body) });
    }
    if (kind === "organizations") {
      if (method === "GET") {
        return route.fulfill({
          json: list(orgs.filter((o) => o.name === url.searchParams.get("name"))),
        });
      }
      const row = { id: `org-${orgs.length + 1}`, ...body };
      orgs.push(row);
      return route.fulfill({ status: 201, json: row });
    }
    if (sub === "tags" && id) {
      const tag = String(body.tag_id);
      // As the platform: a tag already on the person is a 409.
      if (tagged.get(tag)?.has(id)) {
        return route.fulfill({ status: 409, json: { detail: "Tag already attached." } });
      }
      tagged.set(tag, (tagged.get(tag) ?? new Set<string>()).add(id));
      return route.fulfill({ status: 201, json: { assignment_id: 1, tag: { id: body.tag_id } } });
    }
    if (method === "POST") {
      created.push(body);
      if (people.some((p) => p.unique_id === body.unique_id)) {
        return route.fulfill({ status: 400, json: { unique_id: ["already exists"] } });
      }
      const org = orgs.find((o) => o.id === body.organization);
      const row = {
        id: `person-${people.length + 1}`,
        organization_name: org?.name,
        tags: [],
        ...body,
      };
      people.push(row);
      return route.fulfill({ status: 201, json: row });
    }
    const tag = url.searchParams.get("tags");
    const search = url.searchParams.get("search")?.toLowerCase();
    const withTags = (p: Row) => ({
      ...p,
      tags: [...tagged]
        .filter(([, ids]) => ids.has(String(p.id)))
        .map(([t]) => ({ id: Number(t) })),
    });
    if (tag) {
      return route.fulfill({
        json: list(people.filter((p) => tagged.get(tag)?.has(String(p.id))).map(withTags)),
      });
    }
    // The platform's search matches names and emails.
    const matches = (p: Row) =>
      [p.name, p.primary_email].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(search ?? ""),
      );
    return route.fulfill({ json: list(people.filter(matches).map(withTags)) });
  });
  return { created, tagged, tags };
}

/** The agent: one chat session per place; each run's first finds the leads, the others find none. */
async function fakeAgent(page: Page, opts: { session?: number } = {}) {
  let sessions = 0;
  let asked = 0;
  await editListedMetadata(page, (metadata) => ({ ...metadata, crm_lead_finder_agent: "e2e" }));
  await page.route(/\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/sessions\//, (route) => {
    asked += 1;
    return opts.session
      ? route.fulfill({ status: opts.session, json: { detail: "refused" } })
      : route.fulfill({ json: { session_id: `session-${++sessions}` } });
  });
  await page.route(/\/api\/agent\/chat\//, (route) => {
    const session = new URL(route.request().url()).searchParams.get("session_id") ?? "";
    const first = Number(session.split("-")[1]) % 6 === 1;
    const leads = first ? [NEW, KNOWN, ...LEFT_OUT] : [];
    const events = [
      ...OPENED.map((url) => ({
        type: "tool_call",
        value: { tool_input: { type: "open_page", url } },
      })),
      { data: JSON.stringify({ understood: {}, leads }), eos: false },
      { data: "", eos: true },
    ];
    return route.fulfill({
      contentType: "text/event-stream",
      headers: { "access-control-allow-origin": "*" },
      body: events.map((e) => `${JSON.stringify(e)}\n\n`).join(""),
    });
  });
  return { sessions: () => sessions, asked: () => asked };
}

async function openLeads(page: Page) {
  const org = await gotoHome(page);
  await page.goto(platformUrl(org, "/leads"));
  await expect(page.getByLabel("Course")).toBeVisible({ timeout: 60_000 });
}

async function findLeads(page: Page) {
  await page.getByLabel("Course").fill(COURSE);
  await page.locator("form").getByRole("button", { name: "Find leads" }).click();
}

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

const known = {
  id: "person-known",
  name: "Priya Nair",
  primary_email: "priya.nair@northgate.example",
  unique_id: "priya.nair@northgate.example",
  organization_name: "Northgate University",
  tags: [],
};

test.describe("Journey 20: Find leads", () => {
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("lead-01: a course finds people, and only named people with their own work email are saved", async ({
    page,
  }) => {
    const crm = await fakeCrm(page);
    const agent = await fakeAgent(page);
    await openLeads(page);
    await findLeads(page);

    await page.waitForURL(/\/leads\?search=\d+/, { timeout: 30_000 });
    expect(agent.sessions()).toBe(6);
    await expect(row(page, "Dana Rivera")).toBeVisible({ timeout: 30_000 });
    await expect(row(page, "Priya Nair")).toBeVisible();
    for (const l of LEFT_OUT) await expect(page.getByText(l.contact_name)).toHaveCount(0);

    expect(crm.created.map((p) => p.unique_id).sort()).toEqual([
      "dana.rivera@riverbend.example",
      "priya.nair@northgate.example",
    ]);
    expect(crm.created[0]).toMatchObject({ lifecycle_stage: "lead" });
  });

  test("lead-02: a person already in People is counted as already there, never added twice", async ({
    page,
  }) => {
    const crm = await fakeCrm(page, { people: [known] });
    await fakeAgent(page);
    await openLeads(page);
    await findLeads(page);
    await expect(
      page.getByText("Last search: 1 new in People, 1 already there, 4 left out"),
    ).toBeVisible({ timeout: 30_000 });
    expect(crm.created.map((p) => p.unique_id)).toEqual(["dana.rivera@riverbend.example"]);
  });

  test("lead-10: the same course again counts everyone as already there and saves nobody twice", async ({
    page,
  }) => {
    const crm = await fakeCrm(page);
    await fakeAgent(page);
    await openLeads(page);
    await findLeads(page);
    await page.waitForURL(/\/leads\?search=\d+/, { timeout: 30_000 });
    await page.getByRole("link", { name: "New search" }).click();
    await findLeads(page);
    await expect(
      page.getByText("Last search: 0 new in People, 2 already there, 4 left out"),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/couldn’t be saved/)).toHaveCount(0);
    expect(crm.created).toHaveLength(2);
  });

  test("lead-03: a past search is listed and opens its people again", async ({ page }) => {
    await fakeCrm(page);
    await fakeAgent(page);
    await openLeads(page);
    await findLeads(page);
    await page.waitForURL(/\/leads\?search=\d+/, { timeout: 30_000 });
    await page.getByRole("link", { name: "New search" }).click();
    await page.getByRole("link", { name: new RegExp(COURSE) }).click();
    await expect(row(page, "Dana Rivera")).toBeVisible({ timeout: 30_000 });
  });

  test("lead-04: when no search finishes, the page says so and keeps what was typed", async ({
    page,
  }) => {
    await fakeCrm(page);
    await fakeAgent(page, { session: 500 });
    await openLeads(page);
    await findLeads(page);
    await expect(page.getByText("The search didn’t finish. Try again in a minute.")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByLabel("Course")).toHaveValue(COURSE);
  });

  test("lead-09: when the platform is out of credits, the page says so and keeps no empty search", async ({
    page,
  }) => {
    const crm = await fakeCrm(page);
    const agent = await fakeAgent(page, { session: 402 });
    await openLeads(page);
    await findLeads(page);
    await expect(page.getByText(/This platform is out of credits/)).toBeVisible({
      timeout: 30_000,
    });
    // One try per kind of place: out of credits is not tried again.
    expect(agent.asked()).toBe(6);
    await expect.poll(() => crm.tags.length).toBe(0);
    await expect(page.getByLabel("Course")).toHaveValue(COURSE);
  });

  test("lead-05: on a phone nothing scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fakeCrm(page);
    await fakeAgent(page);
    await openLeads(page);
    await findLeads(page);
    await expect(row(page, "Dana Rivera")).toBeVisible({ timeout: 30_000 });
    await expectNoSidewaysOverflow(page);
  });

  test("lead-06: without a Lead finder agent the menu has no Find leads and the page says so", async ({
    page,
    shell,
  }) => {
    await editListedMetadata(page, ({ crm_lead_finder_agent: _unset, ...rest }) => rest);
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/leads"));
    await expect(page.getByText("Find leads isn’t set up here")).toBeVisible({ timeout: 60_000 });
    await expect(shell.sidebar.getByRole("link", { name: "Find leads" })).toHaveCount(0);
  });
});

test.describe("Journey 20: Find leads, other roles", () => {
  test("lead-07: a CRM User the agent is not shared with is told whom to ask", async ({
    memberPage,
  }) => {
    await fakeCrm(memberPage);
    await fakeAgent(memberPage, { session: 403 });
    await openLeads(memberPage);
    await findLeads(memberPage);
    await expect(memberPage.getByText(/You can’t use the Lead finder yet/)).toBeVisible({
      timeout: 30_000,
    });
    await memberPage.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("lead-08: a CRM Viewer sees past searches and no form", async ({ viewerPage }) => {
    await fakeCrm(viewerPage, {
      tags: [{ id: 9000, name: `Leads: ${COURSE}`, created_at: "2026-12-01T12:00:00Z" }],
    });
    await fakeAgent(viewerPage);
    const org = await gotoHome(viewerPage);
    await viewerPage.goto(platformUrl(org, "/leads"));
    await expect(viewerPage.getByRole("link", { name: new RegExp(COURSE) })).toBeVisible({
      timeout: 60_000,
    });
    await expect(viewerPage.getByLabel("Course")).toHaveCount(0);
    await viewerPage.unrouteAll({ behavior: "ignoreErrors" });
  });
});
