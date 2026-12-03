import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import OrganizationDetailPage from "@/app/platform/[tenantKey]/organizations/[id]/page";
import { BreadcrumbProvider, Breadcrumbs } from "@/components/crm/breadcrumbs";
import type { Organization, Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../../utils/render";

// cmdk (the tag picker) measures its list; jsdom has no ResizeObserver.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** Every request the page sends, as `METHOD /path/ body`, the CRM base cut off. */
const sent: string[] = [];
/** Requests left unanswered from now on, by `"METHOD url"`: a reload held in flight. */
const held = new Set<string>();
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const body = await request.clone().text();
  sent.push(`${request.method} ${request.url.replace(CRM, "")}${body ? ` ${body}` : ""}`);
  if (held.has(`${request.method} ${request.url}`)) return new Promise<Response>(() => {});
  return answer(request);
});

// Alder Health, Portland: the community platform's first sample organization.
const ALDER = "5a3e0002-0000-4000-8000-000000000001";

const ID = "o-1";
const RECORD = `${CRM}/organizations/${ID}/`;
const people = (at = 1) => `${CRM}/persons/?organization=${ID}&active=true&page=${at}&page_size=50`;
const PEOPLE = people();
const EMPTY = { count: 0, next_page: null, previous_page: null, results: [] };

const acme = (over: Partial<Organization> = {}): Organization => ({
  id: ID,
  platform: 1,
  name: "Acme",
  address: { city: "Boston", country: "United States" },
  owner: null,
  tags: [{ id: 3, name: "Key account", color: "#0058cc" }],
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  ...over,
});

const wile: Person = {
  id: "p-1",
  platform: 1,
  name: "Wile E. Coyote",
  primary_email: "wile@acme.example",
  job_title: "Head of Research",
  organization: ID,
  organization_name: "Acme",
  platform_user: null,
  lifecycle_stage: "customer",
  active: true,
  tags: [],
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
};
const STAFF = { ...EMPTY, count: 1, results: [wile] };

/** What a loaded organization also asks for: its people, its star and the owners. */
const around = (people: Reply = { body: STAFF }): Record<string, Reply> => ({
  [`GET ${PEOPLE}`]: people,
  [`GET ${CRM}/favorites/?page_size=100&organization=${ID}`]: { body: EMPTY },
  [`GET ${CRM}/members/`]: { body: EMPTY },
});

const page = (
  <BreadcrumbProvider>
    <Breadcrumbs />
    <main>
      <OrganizationDetailPage />
    </main>
  </BreadcrumbProvider>
);

/** The page on the community platform, whose sample answers every read. */
const showSample = (id = ALDER) =>
  renderWithProviders(page, {
    path: `/platform/main/organizations/${id}`,
    params: { tenantKey: "main", id },
  });

/** The page on a platform of its own, given the organization's answer and anything else. */
const show = (organization: Reply, replies: Record<string, Reply> = {}) =>
  renderWithProviders(page, {
    path: `/platform/acme/organizations/${ID}`,
    params: { tenantKey: "acme", id: ID },
    replies: { [`GET ${RECORD}`]: organization, ...replies },
  });

/** Acme's page, loaded with its people, with these writes answered. */
async function showAcme(replies: Record<string, Reply> = {}) {
  const view = show({ body: acme() }, { ...around(), ...replies });
  await screen.findByRole("link", { name: "Wile E. Coyote" });
  return view;
}

const peopleTab = () => screen.getByRole("tabpanel");

beforeEach(() => {
  sent.length = 0;
  held.clear();
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

// The last cleanup can leave a closing dialog's animation frame pending; let it run before jsdom
// closes, or it throws into a closed window.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("OrganizationDetailPage", () => {
  it("shows the spinner alone, named for screen readers, until the organization arrives", () => {
    show({ pending: true }, { [`GET ${PEOPLE}`]: { pending: true } });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(main.textContent).toBe("");
    expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toContain(
      "Organization",
    );
  });

  it("lays out the organization: header, address, people and actions", async () => {
    showSample();
    expect(await screen.findByRole("button", { name: "Alder Health" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: "Alder Health" })).toBeDefined();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Organizations" }).getAttribute("href")).toBe(
      "/platform/main/organizations",
    );
    expect(crumbs.textContent).toContain("Alder Health");
    expect(await screen.findByText("Portland, United States · 2 people")).toBeDefined();

    expect(screen.getByRole("button", { name: "Add a street" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Portland" })).toBeDefined();
    expect(screen.getByRole("button", { name: "OR" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Add a postal code" })).toBeDefined();
    expect(screen.getByRole("button", { name: "United States" })).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toContain("Ann Lee");
    expect(screen.getByRole("button", { name: "Remove tag Enterprise" })).toBeDefined();

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "People",
      "Deals",
      "Timeline",
      "History",
    ]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("People");
    expect(within(peopleTab()).getByText("2 people")).toBeDefined();
    expect(within(peopleTab()).getByRole("link", { name: "Ava Thompson" })).toBeDefined();
    expect(within(peopleTab()).getByText("Head of Operations")).toBeDefined();

    expect(screen.getAllByRole("button", { name: "Add person" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Add to favorites" })).toBeDefined();
    expect(screen.getByRole("button", { name: "More actions" })).toBeDefined();
  });

  it("opens the organization’s deals, timeline and history", async () => {
    const user = userEvent.setup({ delay: null });
    showSample();
    await user.click(await screen.findByRole("tab", { name: "Deals" }));
    expect(
      await screen.findByRole("link", { name: "Alder Health — Patient portal rollout" }),
    ).toBeDefined();
    await user.click(screen.getByRole("tab", { name: "Timeline" }));
    expect(await screen.findByText("Kick-off call")).toBeDefined();
    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText(/created this record/)).toBeDefined();
  });

  it("says an unknown organization no longer exists, with a way back", async () => {
    const user = userEvent.setup({ delay: null });
    showSample("nowhere");
    expect(await screen.findByText("This organization no longer exists")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Back to Organizations" }));
    expect(router.push).toHaveBeenCalledWith("/platform/main/organizations");
  });

  it("says why the organization couldn’t load, rather than an empty page", async () => {
    show(
      { status: 500, body: { detail: "The CRM is down for maintenance." } },
      { [`GET ${PEOPLE}`]: { status: 500 } },
    );
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
  });

  it("shows the People tab’s own spinner while its people load", async () => {
    show({ body: acme() }, around({ pending: true }));
    expect(await screen.findByRole("button", { name: "Acme" })).toBeDefined();
    expect(within(peopleTab()).getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(peopleTab().textContent).toBe("");
    expect(screen.queryByText(/\d+ (person|people)/)).toBeNull();
    // The location stands alone until the count arrives: no dangling separator.
    expect(screen.getByText("Boston, United States").textContent).toBe("Boston, United States");
  });

  it("pages the People tab through the platform's count", async () => {
    const user = userEvent.setup({ delay: null });
    const last = { ...wile, id: "p-51", name: "Road Runner" };
    show(
      { body: acme() },
      {
        ...around({ body: { ...STAFF, count: 51, next_page: 2 } }),
        [`GET ${people(2)}`]: { body: { ...STAFF, count: 51, previous_page: 1, results: [last] } },
      },
    );
    expect(await screen.findByText("Boston, United States · 51 people")).toBeDefined();
    expect(within(peopleTab()).getByText("1–50 of 51 people")).toBeDefined();
    await user.click(within(peopleTab()).getByRole("button", { name: "Next" }));
    expect(await within(peopleTab()).findByRole("link", { name: "Road Runner" })).toBeDefined();
    expect(within(peopleTab()).queryByRole("link", { name: "Wile E. Coyote" })).toBeNull();
    expect(within(peopleTab()).getByText("51–51 of 51 people")).toBeDefined();
  });

  it("says why the people couldn’t load, in the People tab", async () => {
    show({ body: acme() }, around({ status: 403 }));
    await screen.findByRole("button", { name: "Acme" });
    expect(
      await within(peopleTab()).findByText("You don’t have permission to do that"),
    ).toBeDefined();
  });

  it("offers to add the first person when nobody works there yet", async () => {
    const user = userEvent.setup({ delay: null });
    show({ body: acme() }, around({ body: EMPTY }));
    expect(await screen.findByText("No people here yet")).toBeDefined();
    expect(screen.getByText("Add the contacts you work with at Acme.")).toBeDefined();
    await user.click(within(peopleTab()).getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
  });

  it("adds a person from the header and from the people list", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme();
    await user.click(within(peopleTab()).getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getAllByRole("button", { name: "Add person" })[0]);
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
  });

  it("keeps the organization and its people on screen, marked busy, while they reload", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({ [`PATCH ${RECORD}`]: { body: acme() } });
    const region = screen.getByRole("main").firstElementChild!;
    const list = within(peopleTab()).getByText("1 person").closest("[aria-busy]")!;
    expect(region.getAttribute("aria-busy")).toBe("false");
    expect(list.getAttribute("aria-busy")).toBe("false");
    held.add(`GET ${RECORD}`).add(`GET ${PEOPLE}`);
    await user.click(screen.getByRole("button", { name: "Acme" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), " Corp{Enter}");
    await waitFor(() => expect(region.getAttribute("aria-busy")).toBe("true"));
    await waitFor(() => expect(list.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByRole("button", { name: "Acme" })).toBeDefined();
    expect(within(peopleTab()).getByRole("link", { name: "Wile E. Coyote" })).toBeDefined();
  });

  it("saves each part of the address into the whole, keeping the rest", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({ [`PATCH ${RECORD}`]: { body: acme() } });
    const edit = async (open: string, field: string, text: string) => {
      await user.click(screen.getByRole("button", { name: open }));
      await user.clear(screen.getByRole("textbox", { name: field }));
      await user.paste(text);
      await user.keyboard("{Enter}");
      await waitFor(() => expect(screen.queryByRole("textbox", { name: field })).toBeNull());
    };
    await edit("Add a street", "Street", " 1 Main St ");
    await edit("Boston", "City", "");
    expect(sent.filter((line) => line.startsWith("PATCH"))).toEqual([
      `PATCH /organizations/${ID}/ {"address":{"city":"Boston","country":"United States","street":"1 Main St"}}`,
      `PATCH /organizations/${ID}/ {"address":{"country":"United States"}}`,
    ]);
    expect(failure).not.toHaveBeenCalled();
  });

  it("saves the name and the owner", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({ [`PATCH ${RECORD}`]: { body: acme() } });
    await user.click(screen.getByRole("button", { name: "Acme" }));
    await user.clear(screen.getByRole("textbox", { name: "Name" }));
    await user.paste(" Acme Corp ");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull());
    await user.click(screen.getByRole("combobox", { name: "Owner" }));
    await user.click(await screen.findByRole("option", { name: "Ann Lee (me)" }));
    await waitFor(() =>
      expect(sent.filter((line) => line.startsWith("PATCH"))).toEqual([
        `PATCH /organizations/${ID}/ {"name":"Acme Corp"}`,
        `PATCH /organizations/${ID}/ {"owner":7}`,
      ]),
    );
  });

  it("keeps the editor open, saying why, when the platform refuses a save", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({
      [`PATCH ${RECORD}`]: { status: 400, body: { detail: "That name is taken." } },
    });
    await user.click(screen.getByRole("button", { name: "Acme" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), " Corp{Enter}");
    await waitFor(() => expect(failure).toHaveBeenCalledWith("That name is taken."));
    expect((screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe(
      "Acme Corp",
    );
  });

  it("attaches a tag and removes one", async () => {
    const user = userEvent.setup({ delay: null });
    const partner = { id: 4, name: "Partner", color: "#0891b2" };
    await showAcme({
      [`GET ${CRM}/tags/?page_size=100`]: {
        body: { ...EMPTY, count: 2, results: [acme().tags[0], partner] },
      },
      [`POST ${CRM}/organizations/${ID}/tags/`]: {
        status: 201,
        body: { assignment_id: 9, tag: partner },
      },
      [`DELETE ${CRM}/organizations/${ID}/tags/3/`]: { status: 204 },
    });
    await user.click(screen.getByRole("button", { name: "Add", expanded: false }));
    await user.click(await screen.findByRole("option", { name: "Partner" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove tag Key account" }));
    await waitFor(() =>
      expect(sent).toEqual(
        expect.arrayContaining([
          `POST /organizations/${ID}/tags/ {"tag_id":4}`,
          `DELETE /organizations/${ID}/tags/3/`,
        ]),
      ),
    );
    expect(failure).not.toHaveBeenCalled();
  });

  it("stars the organization into Favorites", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({
      [`POST ${CRM}/favorites/`]: { status: 201, body: { id: 1, organization: ID } },
    });
    await user.click(screen.getByRole("button", { name: "Add to favorites" }));
    await waitFor(() => expect(sent).toContain(`POST /favorites/ {"organization":"${ID}"}`));
  });

  it("deletes the organization once confirmed, then goes back to Organizations", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({ [`DELETE ${RECORD}`]: { status: 204 } });
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete organization" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Acme?" });
    expect(
      within(dialog).getByText(
        "The organization is removed. Its people and deals stay and lose their organization; activities attached only to it are deleted.",
      ),
    ).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Delete organization" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/organizations"));
    expect(success).toHaveBeenCalledWith("Acme deleted");
  });

  it("keeps the organization when the delete fails, saying so", async () => {
    const user = userEvent.setup({ delay: null });
    await showAcme({ [`DELETE ${RECORD}`]: { status: 500 } });
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete organization" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Acme?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete organization" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith(
        "The platform couldn’t do that, so nothing changed. Try again.",
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});
