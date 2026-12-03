import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminModeProvider } from "@/components/crm/admin-mode";
import { CommandPaletteProvider, useCommandPalette } from "@/components/crm/command-palette";
import type { SearchResponse } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../utils/render";

const rbac = vi.hoisted(() => ({ permissions: {} as object, loaded: true }));

vi.mock("@iblai/iblai-js/web-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  selectRbacPermissions: () => rbac.permissions,
}));

vi.mock("@/providers/iblai-providers", () => ({ usePermissionsLoaded: () => rbac.loaded }));

/** The requests sent, as `"METHOD url"`; the render helper's `fetch` still answers them. */
const sent: string[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  sent.push(`${request.method} ${request.url}`);
  return answer(request);
});

/** The CRM Manager flag, as the SDK's RBAC map holds it. */
const manager = (key: string) => ({ [`/platforms/${key}/`]: { can_write_crm_pipelines: true } });

/** The platform search the palette sends for `q`. */
const search = (q: string) => `GET ${CRM}/search/?q=${q}&limit=6`;

/** What the platform finds for "ava": a person with an email and one without. */
const AVA: SearchResponse = {
  q: "ava",
  persons: [
    { id: "p1", name: "Ava Stone", primary_email: "ava@acme.test" },
    { id: "p2", name: "Avery Lee" },
  ],
  organizations: [{ id: "o1", name: "Avalon Labs" }],
  deals: [
    {
      id: 7,
      title: "Avalanche renewal",
      status: "open",
      lead_value: "12500.00",
      currency: "EUR",
      person: "p1",
      pipeline: 1,
      stage: 2,
    },
  ],
};

/** The sidebar's Search, which opens the palette. */
function SearchButton() {
  const { open } = useCommandPalette();
  return <button onClick={open}>Search</button>;
}

/** The shell's providers around the palette, for an admin or a member of `org`. */
const shell = (admin: boolean, org: string) => (
  <AdminModeProvider isAdmin={admin} tenantKey={org}>
    <CommandPaletteProvider>
      <SearchButton />
    </CommandPaletteProvider>
  </AdminModeProvider>
);

/** The palette on `org`, whose server answers only `replies`; `main`'s sample answers every read. */
const show = ({ admin = false, org = "acme", replies = {} as Record<string, Reply> } = {}) =>
  renderWithProviders(shell(admin, org), {
    path: `/platform/${org}`,
    params: { tenantKey: org },
    replies,
  });

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
  Object.assign(rbac, { permissions: {}, loaded: true });
  sent.length = 0;
});

const box = () => screen.getByPlaceholderText("Search people, organizations, deals…");
const searchButton = () => screen.getByRole("button", { name: "Search" });
const opened = () => screen.findByRole("dialog", { name: "Search" });
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

/** Opens the palette from Search, as the sidebar does. */
async function open() {
  await user.click(searchButton());
  await opened();
}

/** Types `q` in one go, so no shorter query reaches the platform. */
async function find(q: string) {
  await user.click(box());
  await user.paste(q);
}

/** The options under `heading`, as they read (a record's starts with its avatar's initials). */
const listed = (heading: string) =>
  within(screen.getByRole("group", { name: heading }))
    .getAllByRole("option")
    .map((option) => option.textContent?.trim());

const PAGES = ["Home", "People", "Organizations", "Deals", "Activities", "Tags"];

describe("opening and closing", () => {
  it("opens on ⌘K or Ctrl+K anywhere with its search focused, and the same keys close it", async () => {
    show();
    await user.keyboard("{Meta>}k{/Meta}");
    await opened();
    await waitFor(() => expect(document.activeElement).toBe(box()));
    await user.keyboard("{Control>}k{/Control}");
    await closed();
    await user.keyboard("{Control>}k{/Control}");
    await opened();
  });

  it("opens from the sidebar's Search and hands the focus back to it, on Escape or ⌘K", async () => {
    show();
    await open();
    await waitFor(() => expect(document.activeElement).toBe(box()));
    await user.keyboard("{Escape}");
    await closed();
    await waitFor(() => expect(document.activeElement).toBe(searchButton()));
    await open();
    await user.keyboard("{Meta>}k{/Meta}");
    await closed();
    await waitFor(() => expect(document.activeElement).toBe(searchButton()));
  });
});

describe("Go to", () => {
  it("offers an admin in Admin mode every page and Settings, and opens the one chosen", async () => {
    show({ admin: true });
    await open();
    expect(listed("Go to")).toEqual([...PAGES, "Settings"]);
    await user.click(screen.getByRole("option", { name: "Settings" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/settings");
    await closed();
  });

  it("keeps Settings from an admin in User mode", async () => {
    localStorage.setItem("crm:user-mode:acme", "1");
    show({ admin: true });
    await open();
    expect(listed("Go to")).toEqual(PAGES);
  });

  it("offers Settings to a member holding the CRM Manager flag here", async () => {
    rbac.permissions = manager("acme");
    show();
    await open();
    expect(listed("Go to")).toEqual([...PAGES, "Settings"]);
  });

  it("keeps Settings from a plain member, and takes them to People", async () => {
    show();
    await open();
    expect(listed("Go to")).toEqual(PAGES);
    await user.click(screen.getByRole("option", { name: "People" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/people");
    await closed();
  });

  it("offers a CRM Manager Settings only once the SDK has delivered their permissions", async () => {
    Object.assign(rbac, { permissions: manager("acme"), loaded: false });
    const { rerender } = show();
    await open();
    expect(listed("Go to")).toEqual(PAGES);
    rbac.loaded = true;
    rerender(shell(false, "acme"));
    expect(listed("Go to")).toEqual([...PAGES, "Settings"]);
  });
});

describe("Closing", () => {
  it("opens again on an empty search after Escape (pal-09)", async () => {
    // Answered in case the search starts before Escape lands.
    show({ replies: { [search("ada")]: { body: { q: "ada" } } } });
    await open();
    await user.type(box(), "ada");
    await user.keyboard("{Escape}");
    await closed();
    await open();
    expect((box() as HTMLInputElement).value).toBe("");
  });
});

describe("Create", () => {
  it("lists only the New actions the role allows, and none for a CRM Viewer (FR-004)", async () => {
    const view = renderWithProviders(shell(false, "acme"), {
      path: "/platform/acme",
      params: { tenantKey: "acme" },
      canWrite: (what) => what === "activities",
    });
    await open();
    expect(listed("Create")).toEqual(["New activity"]);
    await user.keyboard("{Escape}");
    await closed();
    view.unmount();
    renderWithProviders(shell(false, "acme"), {
      path: "/platform/acme",
      params: { tenantKey: "acme" },
      canWrite: () => false,
    });
    await open();
    expect(screen.queryByRole("group", { name: "Create" })).toBeNull();
  });

  it("lists the four New actions and opens the one chosen", async () => {
    show();
    await open();
    expect(listed("Create")).toEqual([
      "New person",
      "New organization",
      "New deal",
      "New activity",
    ]);
    await user.click(screen.getByRole("option", { name: "New person" }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/people?new=1");
    await closed();
  });

  it("narrows to what is typed, so Enter opens that action, or that page, from an empty box", async () => {
    show({ org: "main" });
    await open();
    await user.type(box(), "new d");
    expect(listed("Create")).toEqual(["New deal"]);
    expect(screen.queryByRole("group", { name: "Go to" })).toBeNull();
    await user.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/platform/main/deals?new=1");
    await closed();
    await open();
    expect(box()).toHaveProperty("value", "");
    await user.type(box(), "deals{Enter}");
    expect(router.push).toHaveBeenLastCalledWith("/platform/main/deals");
  });
});

describe("search", () => {
  it("lists the people, organizations and deals the platform finds, and opens the one chosen", async () => {
    show({ replies: { [search("ava")]: { body: AVA } } });
    await open();
    await find("ava");
    await screen.findByRole("group", { name: "People" });
    expect(listed("People")).toEqual(["ASAva Stoneava@acme.test", "ALAvery Lee"]);
    expect(listed("Organizations")).toEqual(["ALAvalon Labs"]);
    expect(listed("Deals")).toEqual(["Avalanche renewal€12,500"]);
    expect(screen.queryByRole("group", { name: "Create" })).toBeNull();
    await user.click(screen.getByRole("option", { name: /Ava Stone/ }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/people/p1");
    await closed();
  });

  it("moves through the results with the arrow keys and opens one with Enter", async () => {
    show({ replies: { [search("ava")]: { body: AVA } } });
    await open();
    await find("ava");
    const deal = await screen.findByRole("option", { name: /Avalanche renewal/ });
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(deal.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/platform/acme/deals/7");
  });

  it("searches the sample on the community platform", async () => {
    show({ org: "main" });
    await open();
    await user.type(box(), "health");
    await screen.findByRole("group", { name: "People" });
    expect(listed("People")).toEqual([
      "ATAva Thompsonava.thompson@alderhealth.example.com",
      "NFNoah Fischernoah.fischer@alderhealth.example.com",
    ]);
    expect(listed("Organizations")).toEqual(["AHAlder Health"]);
    expect(listed("Deals")).toEqual([
      "Alder Health — Patient portal rollout$48,000",
      "Alder Health — Annual renewal$21,000",
      "Harborview Clinics — Telehealth pilot$26,000",
    ]);
    const organizations = screen.getByRole("group", { name: "Organizations" });
    await user.click(within(organizations).getByRole("option"));
    expect(router.push).toHaveBeenCalledWith(
      "/platform/main/organizations/5a3e0002-0000-4000-8000-000000000001",
    );
  });

  it("says a query that matches nothing found nothing, and lists nothing", async () => {
    show({ org: "main" });
    await open();
    await user.type(box(), "zzqx");
    expect(await screen.findByText("No results.")).toBeDefined();
    expect(screen.queryAllByRole("option")).toEqual([]);
  });

  it("claims no results only once the platform has answered", async () => {
    show({ replies: { [search("zzqx")]: { pending: true } } });
    await open();
    await find("zzqx");
    await waitFor(() => expect(sent).toContain(search("zzqx")));
    expect(screen.queryByText("No results.")).toBeNull();
  });

  it("says why the search failed, in the platform's words", async () => {
    show({ replies: { [search("ava")]: { status: 500, body: { detail: "Search is down." } } } });
    await open();
    await find("ava");
    expect((await screen.findByRole("alert")).textContent).toBe("Search is down.");
  });
});
