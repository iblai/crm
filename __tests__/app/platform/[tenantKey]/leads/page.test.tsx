import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LeadsPage from "@/app/platform/[tenantKey]/leads/page";
import { LeadFinderError, searchPlace, type PlaceResult } from "@/lib/crm/lead-finder";
import type { FoundLead } from "@/lib/crm/lead-rules";
import { CRM, renderWithProviders, router, type Reply } from "../../../../utils/render";

const platform = vi.hoisted(() => ({ metadata: {} as Record<string, unknown> | null }));
vi.mock("@iblai/iblai-js/web-utils", async (original) => ({
  ...(await original<typeof import("@iblai/iblai-js/web-utils")>()),
  useTenantMetadata: () => platform,
}));
vi.mock("@/lib/crm/lead-finder", async (original) => ({
  ...(await original<typeof import("@/lib/crm/lead-finder")>()),
  searchPlace: vi.fn<typeof searchPlace>(),
}));
const search = vi.mocked(searchPlace);
const failure = vi.spyOn(toast, "error");

const COURSE = "How to Use Claude";
const TAG = {
  id: 7,
  platform: 1,
  name: `Leads: ${COURSE}`,
  color: "",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
};
const RESULT = { course: COURSE, found: 5, saved: 1, already: 1, failed: 1 };
const PAST = `GET ${CRM}/tags/?page_size=20&search=Leads%3A&ordering=-created_at&page=1`;
const PEOPLE = `GET ${CRM}/persons/?tags=7&page=1&page_size=50`;
const TAG_BY_NAME = `GET ${CRM}/tags/?page_size=100&name=Leads%3A+How+to+Use+Claude`;
const COUNT = `GET ${CRM}/persons/?tags=7&page_size=1`;
const lookup = (email: string) => `GET ${CRM}/persons/?search=${encodeURIComponent(email)}`;
const page = (results: object[], count = results.length) => ({
  body: { count, next_page: count > results.length ? 2 : null, previous_page: null, results },
});

const lead = (contact_name: string, organization = "Riverbend College"): FoundLead => ({
  organization,
  website: "https://riverbend.example",
  type: "college",
  location: "Ohio, USA",
  why_it_fits: "Its evening program is for working adults.",
  contact_name,
  contact_role: "Head of Continuing Education",
  contact_email: `${contact_name.split(" ")[0].toLowerCase()}@riverbend.example`,
  contact_phone: contact_name === "Dana Rivera" ? "+1 555 0100" : "",
  contact_url: "https://riverbend.example/staff",
  source_url: "https://riverbend.example/staff",
});

/** Held while a test needs the saving to wait. */
let saving = Promise.resolve();
/** Each person posted; the platform's answer depends on who it is. */
const posted: Record<string, unknown>[] = [];
/** What each PATCH asked to store. */
const stored: { metadata: { lead_search: Record<string, unknown> } }[] = [];
const answer = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const request = new Request(input, init);
  if (request.method === "PATCH") stored.push(await request.clone().json());
  if (request.method !== "POST" || request.url !== `${CRM}/persons/`) return answer(request);
  const body = (await request.json()) as Record<string, unknown>;
  posted.push(body);
  await saving;
  const status = { "Dana Rivera": 201, "Priya Nair": 400, "Lee Chen": 400 }[String(body.name)];
  return Response.json({ id: "dana", ...body }, { status: status ?? 500 });
});

beforeEach(() => {
  posted.length = 0;
  stored.length = 0;
  saving = Promise.resolve();
  platform.metadata = { crm_lead_finder_agent: "finder" };
  search.mockReset().mockResolvedValue({ found: 0, kept: [] });
});

const show = (
  replies: Record<string, Reply> = {},
  {
    tenantKey = "acme",
    ...options
  }: { tenantKey?: string; search?: string; canWrite?: () => boolean } = {},
) =>
  renderWithProviders(<LeadsPage />, {
    path: `/platform/${tenantKey}/leads`,
    params: { tenantKey },
    replies,
    ...options,
  });

async function find(course = COURSE) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Course"), course);
  await user.type(screen.getByLabelText("Who should take it (optional)"), "Office workers");
  await user.click(screen.getByRole("button", { name: "Find leads" }));
}

describe("LeadsPage", () => {
  it("says when the platform has no Lead finder", () => {
    platform.metadata = null;
    show();
    expect(screen.getByText("Find leads isn’t set up here")).toBeDefined();
  });

  it("lists past searches page by page, and says when there are none", async () => {
    show({ [PAST]: page([]) });
    expect(await screen.findByText("No searches yet")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Find leads" }).disabled).toBe(
      true,
    );
  });

  it("opens a past search by its course", async () => {
    const plain = { ...TAG, id: 8, name: "Leads: by hand" };
    const again = {
      ...TAG,
      id: 9,
      metadata: { lead_search: { ...RESULT, course: "Excel", people: 9 } },
    };
    show({ [PAST]: page([{ ...TAG, metadata: { lead_search: RESULT } }, plain, again], 21) });
    const link = await screen.findByRole("link", { name: /How to Use Claude/ });
    expect(link.getAttribute("href")).toBe("/platform/acme/leads?search=7");
    expect(within(link).getByText(/2 people/)).toBeDefined();
    expect(within(screen.getByRole("link", { name: /Excel/ })).getByText(/9 people/)).toBeDefined();
    expect(screen.getByRole("link", { name: /Leads: by hand/ })).toBeDefined();
    expect(screen.getByText(/of 21/)).toBeDefined();
  });

  it("shows no form to a role that can’t save people, and says when the list fails", async () => {
    show({ [PAST]: { status: 403, body: {} } }, { canWrite: () => false });
    expect(screen.queryByLabelText("Course")).toBeNull();
    await waitFor(() => expect(screen.queryByText("Past searches")).toBeNull());
  });

  it("saves who the agent found, once each, under the search’s tag", async () => {
    search.mockResolvedValueOnce({
      found: 3,
      kept: [lead("Dana Rivera"), lead("Priya Nair"), lead("Lee Chen", "Northgate University")],
    });
    search.mockResolvedValueOnce({ found: 2, kept: [lead("Dana Rivera"), lead("Omar Haddad")] });
    search.mockRejectedValueOnce(new LeadFinderError("failed"));
    const organization = { id: "o1", name: "riverbend college" };
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([]),
      [`POST ${CRM}/tags/`]: { status: 201, body: TAG },
      [`PATCH ${CRM}/tags/7/`]: { body: TAG },
      [COUNT]: page([], 2),
      [`GET ${CRM}/organizations/?name=Riverbend+College`]: page([organization]),
      [`GET ${CRM}/organizations/?name=Northgate+University`]: page([]),
      [`POST ${CRM}/organizations/`]: { status: 201, body: { id: "o2" } },
      [lookup("dana@riverbend.example")]: page([]),
      // Added by hand before, with no external id: found by the email, never posted.
      [lookup("priya@riverbend.example")]: page([
        { id: "other", name: "Priya Nair", primary_email: "priya.nair@elsewhere.example" },
        { id: "priya", name: "Priya Nair", primary_email: "Priya@riverbend.example" },
      ]),
      [lookup("lee@riverbend.example")]: page([]),
      [lookup("omar@riverbend.example")]: page([]),
      [`POST ${CRM}/persons/dana/tags/`]: { status: 201, body: {} },
      [`POST ${CRM}/persons/priya/tags/`]: { status: 201, body: {} },
    });
    await find();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/leads?search=7"));
    expect(search).toHaveBeenCalledTimes(6);
    expect(search.mock.calls[0][0]).toMatchObject({ agent: "finder", who: "Office workers" });
    expect(posted.map((p) => p.name).sort()).toEqual(["Dana Rivera", "Lee Chen", "Omar Haddad"]);
    expect(posted.find((p) => p.name === "Dana Rivera")).toMatchObject({
      unique_id: "dana@riverbend.example",
      lifecycle_stage: "lead",
      organization: "o1",
      contact_numbers: ["+1 555 0100"],
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].metadata.lead_search).toEqual({
      course: COURSE,
      found: 5,
      saved: 1,
      already: 1,
      failed: 2,
      left: 0,
      people: 2,
    });
  });

  it("tells apart two people who share a mailbox", async () => {
    const shared = (name: string) => ({ ...lead(name), contact_email: "info@riverbend.example" });
    search.mockResolvedValueOnce({ found: 2, kept: [shared("Dana Rivera"), shared("Sam Lee")] });
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([TAG]),
      [`PATCH ${CRM}/tags/7/`]: { body: TAG },
      [COUNT]: page([], 1),
      [`GET ${CRM}/organizations/?name=Riverbend+College`]: page([
        { id: "o1", name: "Riverbend College" },
      ]),
      [lookup("info@riverbend.example")]: page([
        { id: "dana", name: "Dana Rivera", primary_email: "info@riverbend.example" },
      ]),
      [`POST ${CRM}/persons/dana/tags/`]: { status: 201, body: {} },
    });
    await find();
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    // Dana was already there; Sam is new, with his own external id.
    expect(posted).toMatchObject([
      { name: "Sam Lee", unique_id: "info@riverbend.example#sam lee" },
    ]);
  });

  it("counts people already under the search as already there: the same course again", async () => {
    search.mockResolvedValueOnce({ found: 2, kept: [lead("Dana Rivera"), lead("Lee Chen")] });
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([TAG]),
      [`PATCH ${CRM}/tags/7/`]: { body: TAG },
      [COUNT]: page([], 2),
      [lookup("dana@riverbend.example")]: page([
        { id: "dana", name: "Dana Rivera", primary_email: "dana@riverbend.example", tags: [TAG] },
      ]),
      [lookup("lee@riverbend.example")]: page([
        { id: "lee", name: "Lee Chen", primary_email: "lee@riverbend.example", tags: [] },
      ]),
      // Tagged meanwhile: the platform says so with a 409.
      [`POST ${CRM}/persons/lee/tags/`]: { status: 409, body: { detail: "Tag already attached." } },
    });
    await find();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/leads?search=7"));
    expect(posted).toHaveLength(0);
    expect(stored[0].metadata.lead_search).toMatchObject({ saved: 0, already: 2, failed: 0 });
  });

  it("opens the people even when the search's counts can't be stored", async () => {
    search.mockResolvedValueOnce({ found: 1, kept: [lead("Dana Rivera")] });
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([TAG]),
      [`PATCH ${CRM}/tags/7/`]: { status: 503, body: {} },
      [COUNT]: { status: 500, body: {} },
      [`GET ${CRM}/organizations/?name=Riverbend+College`]: page([
        { id: "o1", name: "Riverbend College" },
      ]),
      [lookup("dana@riverbend.example")]: page([]),
      [`POST ${CRM}/persons/dana/tags/`]: { status: 201, body: {} },
    });
    await find();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/leads?search=7"));
    // Tried twice, then let go.
    expect(stored).toHaveLength(2);
    expect(stored[0].metadata.lead_search).not.toHaveProperty("people");
    expect(failure).not.toHaveBeenCalled();
  });

  it("names each place while it searches and counts what is saved", async () => {
    let finish!: (result: PlaceResult) => void;
    search.mockResolvedValueOnce({ found: 3, kept: [lead("Dana Rivera")] });
    search.mockRejectedValueOnce(new Error("dropped"));
    search.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([TAG]),
      [lookup("dana@riverbend.example")]: { pending: true },
    });
    await find();
    const row = (name: string) => screen.getByText(name).closest("li")!;
    await waitFor(() =>
      expect(within(row("Businesses in the US")).getByText("1 of 3 kept")).toBeDefined(),
    );
    expect(within(row("Businesses in the UK and Ireland")).getByText("Not finished")).toBeDefined();
    expect(within(row("Colleges and universities")).queryByText(/kept/)).toBeNull();
    finish({ found: 0, kept: [] });
    expect(await screen.findByText("Saving in People: 0 of 1")).toBeDefined();
  });

  it("stops when the page is left", async () => {
    let finish!: (result: PlaceResult) => void;
    search.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { unmount } = show({ [PAST]: page([]), [TAG_BY_NAME]: page([TAG]) });
    await find();
    await waitFor(() => expect(search).toHaveBeenCalled());
    unmount();
    expect(search.mock.calls[0][0].signal.aborted).toBe(true);
    finish({ found: 1, kept: [lead("Dana Rivera")] });
    expect(posted).toHaveLength(0);
  });

  it("finishes saving when the page is left then, and stays on the new page", async () => {
    let finish!: () => void;
    saving = new Promise((resolve) => (finish = resolve));
    search.mockResolvedValueOnce({ found: 1, kept: [lead("Dana Rivera")] });
    const { unmount } = show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([TAG]),
      [`GET ${CRM}/organizations/?name=Riverbend+College`]: page([
        { id: "o1", name: "Riverbend College" },
      ]),
      [lookup("dana@riverbend.example")]: page([]),
      [`POST ${CRM}/persons/dana/tags/`]: { status: 201, body: {} },
      [COUNT]: page([], 1),
      [`PATCH ${CRM}/tags/7/`]: { body: TAG },
    });
    await find();
    await waitFor(() => expect(posted).toHaveLength(1));
    unmount();
    finish();
    const patched = () =>
      vi.mocked(globalThis.fetch).mock.calls.some(([r]) => (r as Request).method === "PATCH");
    await waitFor(() => expect(patched()).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    [[new LeadFinderError("no_access")], /can’t use the Lead finder yet/],
    [[new LeadFinderError("no_access"), new LeadFinderError("no_credits")], /out of credits/],
    [[new Error("offline")], /search didn’t finish/],
  ])("keeps the words typed and says why nothing ran: %s", async (errors, message) => {
    for (const error of errors) search.mockRejectedValueOnce(error);
    search.mockRejectedValue(errors[0]);
    show({
      [PAST]: page([]),
      [TAG_BY_NAME]: page([]),
      [`POST ${CRM}/tags/`]: { status: 201, body: TAG },
      [`DELETE ${CRM}/tags/7/`]: { status: 204 },
    });
    await find();
    await waitFor(() => expect(failure).toHaveBeenCalledWith(expect.stringMatching(message)));
    expect(screen.getByLabelText<HTMLInputElement>("Course").value).toBe(COURSE);
    // The tag made for this search is taken away again: no empty past search.
    const methods = () =>
      vi.mocked(globalThis.fetch).mock.calls.map(([r]) => (r as Request).method);
    await waitFor(() => expect(methods()).toContain("DELETE"));
  });

  it("says what the platform answered when the search can’t be kept, before any credits are spent", async () => {
    show({ [PAST]: page([]), [TAG_BY_NAME]: { status: 500, body: {} } });
    await find();
    await waitFor(() => expect(failure).toHaveBeenCalled());
    expect(search).not.toHaveBeenCalled();
  });

  it("shows the sample’s search on the community platform, and a search opens the plan picker and runs nothing", async () => {
    platform.metadata = null;
    const { store } = show({}, { tenantKey: "main" });
    const past = await screen.findByRole("link", { name: /How to Use Claude/ });
    expect(within(past).getByText(/4 people/)).toBeDefined();
    await find();
    expect(search).not.toHaveBeenCalled();
    expect(JSON.stringify(store.getState())).toContain('"openPricingModal":true');
  });

  it("opens the sample’s search on the community platform with the people it found", async () => {
    platform.metadata = null;
    show({}, { tenantKey: "main", search: "search=7" });
    expect(await screen.findByRole("link", { name: "Sara Lindqvist" })).toBeDefined();
    expect(
      screen.getByText("Last search: 1 new in People, 3 already there, 4 left out"),
    ).toBeDefined();
    expect(screen.getAllByRole("link", { name: "Their page" })).toHaveLength(4);
  });

  it("shows a search’s people with what it counted", async () => {
    const person = {
      id: "dana",
      name: "Dana Rivera",
      job_title: "Head of Continuing Education",
      organization_name: "Riverbend College",
      primary_email: "dana@riverbend.example",
      metadata: {
        location: "Ohio, USA",
        why_it_fits: "Its evening program is for working adults.",
        contact_url: "https://riverbend.example/staff",
      },
    };
    const bare = {
      id: "lee",
      name: "Lee Chen",
      metadata: { contact_url: "ftp://northgate.example" },
    };
    show(
      {
        [`GET ${CRM}/tags/7/`]: { body: { ...TAG, metadata: { lead_search: RESULT } } },
        [PEOPLE]: page([person, bare], 51),
      },
      { search: "search=7" },
    );
    const name = await screen.findByRole("link", { name: "Dana Rivera" });
    expect(name.getAttribute("href")).toBe("/platform/acme/people/dana");
    expect(screen.getByRole("heading", { name: COURSE })).toBeDefined();
    expect(
      screen.getByText("Last search: 1 new in People, 1 already there, 2 left out"),
    ).toBeDefined();
    expect(screen.getByText("1 person couldn’t be saved.")).toBeDefined();
    expect(screen.getAllByRole("link", { name: "Their page" })).toHaveLength(1);
    expect(screen.getByText(/of 51/)).toBeDefined();
  });

  it("says when a search found nobody, or can’t be read", async () => {
    const { unmount } = show(
      { [`GET ${CRM}/tags/7/`]: { body: TAG }, [PEOPLE]: page([]) },
      { search: "search=7" },
    );
    expect(await screen.findByText("Nobody found")).toBeDefined();
    expect(screen.getByRole("heading", { name: TAG.name })).toBeDefined();
    unmount();
    show(
      { [`GET ${CRM}/tags/9/`]: { status: 404, body: {} }, [PEOPLE.replace("=7", "=9")]: page([]) },
      { search: "search=9" },
    );
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(screen.queryByText("Nobody found")).toBeNull();
  });
});
