import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import PersonDetailPage from "@/app/platform/[tenantKey]/people/[id]/page";
import { BreadcrumbProvider, Breadcrumbs } from "@/components/crm/breadcrumbs";
import type { Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

// cmdk (the tag and organization pickers) measures its list; jsdom has no ResizeObserver.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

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

// Ava Thompson of Alder Health: the community platform's first sample person.
const AVA = "5a3e0001-0000-4000-8000-000000000001";
const ALDER = "5a3e0002-0000-4000-8000-000000000001";

const ID = "p-1";
/** An email's name in jsdom, which counts each <wbr> as a space; a browser counts none. */
const spaced = (email: string) => (name: string) => name.replace(/(?<=[@.]) /g, "") === email;
const RECORD = `${CRM}/persons/${ID}/`;
const EMPTY = { count: 0, next_page: null, previous_page: null, results: [] };

const grace = (over: Partial<Person> = {}): Person => ({
  id: ID,
  platform: 1,
  name: "Grace Hopper",
  primary_email: "grace@navy.example",
  emails: [],
  contact_numbers: [],
  job_title: "Rear Admiral",
  organization: null,
  organization_name: null,
  owner: null,
  platform_user: null,
  lifecycle_stage: "lead",
  unique_id: "",
  active: true,
  tags: [{ id: 3, name: "Navy", color: "#0058cc" }],
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  ...over,
});

/** What a loaded person also asks for: its star, the owners and its timeline. */
const AROUND: Record<string, Reply> = {
  [`GET ${CRM}/favorites/?page_size=100&person=${ID}`]: { body: EMPTY },
  [`GET ${CRM}/members/`]: { body: EMPTY },
  [`GET ${CRM}/activities/?person=${ID}&is_done=false&ordering=schedule_from&page=1&page_size=50`]:
    {
      body: EMPTY,
    },
  [`GET ${CRM}/activities/?person=${ID}&is_done=true&ordering=-updated_at&page=1&page_size=50`]: {
    body: EMPTY,
  },
};

const page = (
  <BreadcrumbProvider>
    <Breadcrumbs />
    <main>
      <PersonDetailPage />
    </main>
  </BreadcrumbProvider>
);

/** The page on the community platform, whose sample answers every read. */
const showSample = (id = AVA) =>
  renderWithProviders(page, {
    path: `/platform/main/people/${id}`,
    params: { tenantKey: "main", id },
  });

/** The page on a platform of its own, given the person's answer and anything else it asks. */
const show = (person: Reply, replies: Record<string, Reply> = {}) =>
  renderWithProviders(page, {
    path: `/platform/acme/people/${ID}`,
    params: { tenantKey: "acme", id: ID },
    replies: { [`GET ${RECORD}`]: person, ...replies },
  });

/** Grace's page, loaded, with these writes answered. */
async function showGrace(over: Partial<Person> = {}, replies: Record<string, Reply> = {}) {
  const view = show({ body: grace(over) }, { ...AROUND, ...replies });
  await screen.findByRole("button", { name: "Add to favorites" });
  return view;
}

const moreActions = () => screen.getAllByRole("button", { name: "More actions" })[0];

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

describe("PersonDetailPage", () => {
  it("shows the spinner alone, named for screen readers, until the person arrives", () => {
    show({ pending: true });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(main.textContent).toBe("");
    expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toContain("Person");
  });

  it("lays out the person: header, fields, tabs and actions", async () => {
    showSample();
    expect(await screen.findByRole("button", { name: "Ava Thompson" })).toBeDefined();
    // The record is the page's heading, its sections the next level down.
    expect(screen.getByRole("heading", { level: 1, name: "Ava Thompson" })).toBeDefined();

    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "People" }).getAttribute("href")).toBe(
      "/platform/main/people",
    );
    expect(crumbs.textContent).toContain("Ava Thompson");

    expect(
      screen
        .getByRole("link", { name: spaced("ava.thompson@alderhealth.example.com") })
        .getAttribute("href"),
    ).toBe("mailto:ava.thompson%40alderhealth.example.com");
    expect(screen.getByRole("button", { name: "+1 555 0110" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Head of Operations" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Open Alder Health" }).getAttribute("href")).toBe(
      `/platform/main/organizations/${ALDER}`,
    );
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toContain("Ann Lee");
    expect(screen.getByRole("combobox", { name: "Lifecycle" }).textContent).toContain("Customer");
    expect(screen.getByRole("button", { name: "Remove tag Enterprise" })).toBeDefined();

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Timeline",
      "Deals",
      "History",
    ]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Timeline");
    expect(await screen.findByText("Renewal sign-off")).toBeDefined();

    expect(
      screen.getByRole("button", { name: "Invite to platform" }).hasAttribute("disabled"),
    ).toBe(false);
    expect(
      screen.getByRole("button", { name: "Remove from favorites" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(moreActions()).toBeDefined();
  });

  it("opens the person’s deals and history", async () => {
    const user = userEvent.setup({ delay: null });
    showSample();
    await user.click(await screen.findByRole("tab", { name: "Deals" }));
    expect(
      await screen.findByRole("link", { name: "Alder Health — Annual renewal" }),
    ).toBeDefined();
    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText(/created this record/)).toBeDefined();
  });

  it("says an unknown person no longer exists, with a way back to People", async () => {
    const user = userEvent.setup({ delay: null });
    showSample("nobody");
    expect(await screen.findByText("This person no longer exists")).toBeDefined();
    expect(
      screen.getByText("The record may have been deleted by someone on your team."),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Back to People" }));
    expect(router.push).toHaveBeenCalledWith("/platform/main/people");
  });

  it("says why the person couldn’t load, rather than an empty page", async () => {
    show({ status: 500, body: { detail: "The CRM is down for maintenance." } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
  });

  it("keeps the person on screen, marked busy, while it reloads after a save", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`PATCH ${RECORD}`]: { body: grace() } });
    const region = screen.getByRole("main").firstElementChild!;
    expect(region.getAttribute("aria-busy")).toBe("false");
    held.add(`GET ${RECORD}`);
    await user.click(screen.getByRole("button", { name: "Rear Admiral" }));
    await user.type(screen.getByRole("textbox", { name: "Job title" }), " (ret.){Enter}");
    await waitFor(() => expect(region.getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByRole("button", { name: "Rear Admiral" })).toBeDefined();
    expect(screen.getByRole("main").firstElementChild).toBe(region);
  });

  it.each([
    ["Name", "Grace Hopper", " Amazing Grace ", { name: "Amazing Grace" }],
    ["Email", "Edit Email", "grace@fleet.example", { primary_email: "grace@fleet.example" }],
    [
      "Other emails",
      "Add emails, comma separated",
      "a@x.example, , b@y.example",
      { emails: ["a@x.example", "b@y.example"] },
    ],
    [
      "Phones",
      "Add phone numbers",
      "+1 555 0100,+1 555 0101",
      { contact_numbers: ["+1 555 0100", "+1 555 0101"] },
    ],
    ["Job title", "Rear Admiral", "Commodore", { job_title: "Commodore" }],
    ["External id", "Add an external id", " NAVY-1 ", { unique_id: "NAVY-1" }],
  ])("saves the %s field under the API’s name for it", async (field, open, text, body) => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`PATCH ${RECORD}`]: { body: grace() } });
    await user.click(screen.getByRole("button", { name: open }));
    await user.clear(screen.getByRole("textbox", { name: field }));
    await user.paste(text);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: field })).toBeNull());
    expect(sent).toContain(`PATCH /persons/${ID}/ ${JSON.stringify(body)}`);
    expect(failure).not.toHaveBeenCalled();
  });

  it.each([
    ["Email", "Edit Email", "grace@", "Enter an email like ada@example.com."],
    [
      "Other emails",
      "Add emails, comma separated",
      "a@x.example, nope",
      "Enter an email like ada@example.com.",
    ],
    [
      "Phones",
      "Add phone numbers",
      "+1 555 0100, call me",
      "Enter a phone number with at least one digit.",
    ],
  ])(
    "refuses a malformed %s where it is typed, sending nothing (ppl-27)",
    async (field, open, text, why) => {
      const user = userEvent.setup({ delay: null });
      await showGrace();
      await user.click(screen.getByRole("button", { name: open }));
      await user.clear(screen.getByRole("textbox", { name: field }));
      await user.paste(text);
      await user.keyboard("{Enter}");
      expect(await screen.findByText(why)).toBeDefined();
      expect(sent.filter((s) => s.startsWith("PATCH"))).toEqual([]);
    },
  );

  it("shows another tool's labelled entries as “label: value”, keeping them while plain ones are added", async () => {
    const user = userEvent.setup({ delay: null });
    const work = { label: "work", email: "grace@fleet.example" };
    const mobile = { label: "mobile", number: "+1 555 0199" };
    await showGrace(
      { emails: ["a@x.example", work], contact_numbers: [mobile, { number: "+1 555 0100" }] },
      { [`PATCH ${RECORD}`]: { body: grace() } },
    );
    // An entry with no label reads as its value alone.
    expect(screen.getByRole("button", { name: "mobile: +1 555 0199, +1 555 0100" })).toBeDefined();
    await user.click(
      screen.getByRole("button", { name: spaced("a@x.example, work: grace@fleet.example") }),
    );
    await user.type(screen.getByRole("textbox", { name: "Other emails" }), ", c@z.example{Enter}");
    // The unchanged entry goes back as it was written; what the user typed is a plain value.
    await waitFor(() =>
      expect(sent).toContain(
        `PATCH /persons/${ID}/ ${JSON.stringify({ emails: ["a@x.example", work, "c@z.example"] })}`,
      ),
    );
  });

  it.each([
    ["Lifecycle", "Qualified", { lifecycle_stage: "qualified" }],
    ["Owner", "Ann Lee (me)", { owner: 7 }],
  ])("saves the %s as it is picked", async (field, option, body) => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`PATCH ${RECORD}`]: { body: grace() } });
    await user.click(screen.getByRole("combobox", { name: field }));
    await user.click(await screen.findByRole("option", { name: option }));
    await waitFor(() => expect(sent).toContain(`PATCH /persons/${ID}/ ${JSON.stringify(body)}`));
  });

  it("saves the organization found by search", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace(
      {},
      {
        [`PATCH ${RECORD}`]: { body: grace() },
        [`GET ${CRM}/search/?q=Alder&limit=10`]: {
          body: { q: "Alder", persons: [], organizations: [{ id: "o-1", name: "Alder Health" }] },
        },
      },
    );
    await user.click(screen.getByRole("button", { name: "No organization" }));
    await user.click(await screen.findByPlaceholderText("Type to search…"));
    await user.paste("Alder");
    // The option's name starts with the avatar's initials.
    await user.click(await screen.findByRole("option", { name: /Alder Health$/ }));
    await waitFor(() => expect(sent).toContain(`PATCH /persons/${ID}/ {"organization":"o-1"}`));
  });

  it("keeps the editor open, saying why, when the platform refuses a save", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace(
      {},
      { [`PATCH ${RECORD}`]: { status: 400, body: { detail: "Enter a valid email address." } } },
    );
    await user.click(screen.getByRole("button", { name: "Edit Email" }));
    const input = screen.getByRole("textbox", { name: "Email" });
    await user.clear(input);
    await user.type(input, "grace@fleet.example{Enter}");
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Enter a valid email address."));
    expect((screen.getByRole("textbox", { name: "Email" }) as HTMLInputElement).value).toBe(
      "grace@fleet.example",
    );
  });

  it("attaches a tag and removes one", async () => {
    const user = userEvent.setup({ delay: null });
    const pacific = { id: 4, name: "Pacific", color: "#0891b2" };
    await showGrace(
      {},
      {
        [`GET ${CRM}/tags/?page_size=100`]: {
          body: { ...EMPTY, count: 2, results: [grace().tags[0], pacific] },
        },
        [`POST ${CRM}/persons/${ID}/tags/`]: {
          status: 201,
          body: { assignment_id: 9, tag: pacific },
        },
        [`DELETE ${CRM}/persons/${ID}/tags/3/`]: { status: 204 },
      },
    );
    await user.click(screen.getByRole("button", { name: "Add", expanded: false }));
    await user.click(await screen.findByRole("option", { name: "Pacific" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove tag Navy" }));
    await waitFor(() =>
      expect(sent).toEqual(
        expect.arrayContaining([
          `POST /persons/${ID}/tags/ {"tag_id":4}`,
          `DELETE /persons/${ID}/tags/3/`,
        ]),
      ),
    );
    expect(failure).not.toHaveBeenCalled();
  });

  it("stars the person into Favorites", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace(
      {},
      { [`POST ${CRM}/favorites/`]: { status: 201, body: { id: 1, person: ID } } },
    );
    await user.click(screen.getByRole("button", { name: "Add to favorites" }));
    await waitFor(() => expect(sent).toContain(`POST /favorites/ {"person":"${ID}"}`));
  });

  it("deletes the person once confirmed, then goes back to People", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`DELETE ${RECORD}`]: { status: 204 } });
    await user.click(moreActions());
    await user.click(await screen.findByRole("menuitem", { name: "Delete person" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Grace Hopper?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete person" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/people"));
    expect(success).toHaveBeenCalledWith("Grace Hopper deleted");
  });

  it("keeps the person when the delete fails, saying so", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`DELETE ${RECORD}`]: { status: 500 } });
    await user.click(moreActions());
    await user.click(await screen.findByRole("menuitem", { name: "Delete person" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Grace Hopper?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete person" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith(
        "The platform couldn’t do that, so nothing changed. Try again.",
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "Delete Grace Hopper?" })).toBeDefined();
  });

  it("invites a person with an email and no account yet", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace();
    await user.click(screen.getByRole("button", { name: "Invite to platform" }));
    expect(
      await screen.findByRole("alertdialog", { name: "Invite Grace Hopper to the platform?" }),
    ).toBeDefined();
  });

  it("marks a linked or inactive person, and says why a linked one can’t be invited", async () => {
    await showGrace({ platform_user: 42, active: false });
    expect(screen.getByText("Linked to platform user #42")).toBeDefined();
    expect(screen.getByText("Inactive")).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "Invite to platform — Already linked to a platform user",
      }),
    ).toBeDefined();
  });

  it("asks for a primary email before an invitation", async () => {
    await showGrace({ primary_email: "" });
    expect(
      screen.getByRole("button", { name: "Invite to platform — Add a primary email first" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Add an email" })).toBeDefined();
  });

  it("links the person to a user and merges duplicates from the menu", async () => {
    const user = userEvent.setup({ delay: null });
    await showGrace({}, { [`GET ${CRM}/persons/?active=true&page_size=50`]: { body: EMPTY } });
    await user.click(moreActions());
    await user.click(await screen.findByRole("menuitem", { name: "Link to user" }));
    expect(await screen.findByRole("dialog", { name: "Link to a platform user" })).toBeDefined();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(moreActions());
    await user.click(await screen.findByRole("menuitem", { name: "Merge duplicates" }));
    expect(
      await screen.findByRole("dialog", { name: "Merge duplicates into Grace Hopper" }),
    ).toBeDefined();
  });

  it("links to an organization whose name it doesn’t carry", async () => {
    await showGrace(
      { organization: "o-1" },
      {
        [`GET ${CRM}/organizations/o-1/`]: {
          body: { id: "o-1", platform: 1, name: "Alder Health", tags: [] },
        },
      },
    );
    expect(screen.getByRole("link", { name: "Open organization" }).getAttribute("href")).toBe(
      "/platform/acme/organizations/o-1",
    );
    expect(await screen.findByRole("button", { name: "Alder Health" })).toBeDefined();
  });
});

describe("PersonDetailPage for a CRM Viewer (FR-004, mem-09)", () => {
  it("keeps the star and offers nothing to edit, invite, link, merge, delete, tag or log", async () => {
    renderWithProviders(page, {
      path: `/platform/acme/people/${ID}`,
      params: { tenantKey: "acme", id: ID },
      replies: {
        [`GET ${RECORD}`]: { body: grace({ primary_email: "grace@navy.example" }) },
        ...AROUND,
      },
      canWrite: () => false,
    });
    await screen.findByRole("button", { name: "Add to favorites" });
    expect(screen.queryByRole("button", { name: /Invite to platform/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole("button", { name: /add a tag/i })).toBeNull();
    expect(screen.queryByPlaceholderText("Write a note…")).toBeNull();
    const name = screen.getByText("Grace Hopper", { selector: "h1 span" }).closest("button");
    expect(name?.disabled).toBe(true);
  });
});
