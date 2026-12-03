import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ViewBar } from "@/components/crm/view-bar";
import type { SavedView } from "@/lib/crm/types";
import { draftFrom, emptyDraft, type ViewDraft } from "@/lib/crm/views";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const changed = vi.fn<(draft: ViewDraft) => void>();
const selected = vi.fn<(view: SavedView | null) => void>();

/** The JSON each write sent, by `"METHOD url"`; the render helper's `fetch` still answers. */
const sent = new Map<string, unknown>();
/** How many POSTs were sent: a Map keeps one per address. */
let posts = 0;
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.body) {
    posts += request.method === "POST" ? 1 : 0;
    sent.set(`${request.method} ${request.url}`, await request.clone().json());
  }
  return answer(request);
});

// cmdk, under the person and organization pickers, measures its list and scrolls it; jsdom can't.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = vi.fn<() => void>();

type Props = Omit<ComponentProps<typeof ViewBar>, "draft" | "onChange" | "onSelectView"> & {
  initial?: ViewDraft;
};

/** A list page around the bar: it owns the draft, as People, Organizations and Deals do. */
function List({ initial, ...props }: Props) {
  const [draft, setDraft] = useState(initial ?? emptyDraft(props.objectType));
  return (
    <ViewBar
      {...props}
      draft={draft}
      onChange={(next) => {
        changed(next);
        setDraft(next);
      }}
      onSelectView={(view) => {
        selected(view);
        setDraft(view ? draftFrom(view) : emptyDraft(props.objectType));
      }}
    />
  );
}

/** The bar on the community platform, whose sample answers every read. */
const onSample = (props: Props) =>
  renderWithProviders(<List {...props} />, {
    path: "/platform/main",
    params: { tenantKey: "main" },
  });

const VIEW: SavedView = {
  id: 7,
  platform: 1,
  object_type: "persons",
  name: "Hot leads",
  type: "table",
  columns: [],
  filters: [{ field: "lifecycle_stage", op: "is", value: "lead" }],
  sorts: [],
  group_by: "",
  created_at: "2026-11-01T09:00:00Z",
  updated_at: "2026-11-01T09:00:00Z",
};
/** The user's views, a page of twenty at a time, searched on the platform (FR-092). */
const views = (query = "", at = 1) =>
  `GET ${CRM}/views/?object_type=persons${query ? `&search=${query}` : ""}&page=${at}&page_size=20`;
const VIEWS = views();

/** The bar on a platform of the user's own, holding `VIEW`, whose server answers only `replies`. */
const onAcme = (props: Props, replies: Record<string, Reply> = {}) =>
  renderWithProviders(<List {...props} />, {
    path: "/platform/acme",
    params: { tenantKey: "acme" },
    replies: {
      [VIEWS]: { body: { count: 1, next_page: null, previous_page: null, results: [VIEW] } },
      ...replies,
    },
  });

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
  sent.clear();
});

/** The draft the bar last handed the page. */
const last = () => changed.mock.lastCall?.[0];
const items = () => screen.getAllByRole("menuitem").map((item) => item.textContent?.trim());
const ticked = () =>
  screen
    .getAllByRole("menuitem")
    .filter((item) => item.querySelector(".lucide-check"))
    .map((item) => item.textContent);

/** Opens a toolbar menu and lists its items. */
async function openMenu(name: string | RegExp) {
  await user.click(screen.getByRole("button", { name }));
  await screen.findAllByRole("menuitem");
  return items();
}

async function addFilter(field: string) {
  await openMenu("Filter");
  await user.click(screen.getByRole("menuitem", { name: field }));
}

/** Picks `option` in the select named `name`. */
async function choose(name: string, option: string | RegExp) {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("the view picker", () => {
  it("opens on All, ticked, and lists this list's saved views, a board marked as one", async () => {
    onSample({ objectType: "deals" });
    await user.click(screen.getByRole("button", { name: "All" }));
    const closing = await screen.findByRole("menuitem", { name: "Closing soon" });
    expect(items()).toEqual(["All", "Closing soon", "Save as new view"]);
    expect(ticked()).toEqual(["All"]);
    expect(closing.querySelector("[class*=kanban]")).not.toBeNull();
  });

  it("picks a saved view with its filters and sort, and goes back to All", async () => {
    onSample({ objectType: "persons" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Qualified people" }));
    expect(selected).toHaveBeenCalledWith(
      expect.objectContaining({ id: 401, name: "Qualified people" }),
    );
    expect(screen.getByRole("combobox", { name: "Lifecycle" }).textContent).toContain("Qualified");
    expect(screen.getByRole("button", { name: /^Sort/ }).textContent).toContain("Name ↑");
    expect(screen.queryByLabelText("Unsaved changes")).toBeNull();

    expect(await openMenu("Qualified people")).toEqual([
      "All",
      "Qualified people",
      "Save as new view",
      "Delete view",
    ]);
    expect(ticked()).toEqual(["Qualified people"]);
    await user.click(screen.getByRole("menuitem", { name: "All" }));
    expect(selected).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("button", { name: "All" })).toBeDefined();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("says why the saved views didn't load, and still offers All", async () => {
    onAcme(
      { objectType: "persons" },
      { [VIEWS]: { status: 500, body: { detail: "Views are unavailable." } } },
    );
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(await screen.findByText("Views are unavailable.")).toBeDefined();
    expect(items()).toEqual(["All", "Save as new view"]);
  });

  /** Twenty of 25 views, the platform's first page; the rest on page 2. */
  const many = (at: number): Reply => {
    const all = Array.from({ length: 25 }, (_, i) => ({ ...VIEW, id: 100 + i, name: `View ${i}` }));
    return {
      body: {
        count: 25,
        next_page: at === 1 ? 2 : null,
        previous_page: at === 1 ? null : 1,
        results: all.slice((at - 1) * 20, at * 20),
      },
    };
  };

  it("pages through the user's views on the platform", async () => {
    onAcme({ objectType: "persons" }, { [VIEWS]: many(1), [views("", 2)]: many(2) });
    await user.click(screen.getByRole("button", { name: "All" }));
    await screen.findByRole("menuitem", { name: "View 19" });
    expect(items()).not.toContain("View 20");
    await user.click(screen.getByRole("menuitem", { name: "More views" }));
    expect(await screen.findByRole("menuitem", { name: "View 24" })).toBeDefined();
    expect(items()).not.toContain("View 0");
    await user.click(screen.getByRole("menuitem", { name: "Previous views" }));
    expect(await screen.findByRole("menuitem", { name: "View 0" })).toBeDefined();
  });

  it("finds a view beyond the first page through the platform's search, and names it once picked", async () => {
    const zebra = { ...VIEW, id: 140, name: "Zebra leads" };
    onAcme(
      { objectType: "persons" },
      {
        [VIEWS]: many(1),
        [views("zebra")]: {
          body: { count: 1, next_page: null, previous_page: null, results: [zebra] },
        },
      },
    );
    await user.click(screen.getByRole("button", { name: "All" }));
    await screen.findByRole("menuitem", { name: "View 0" });
    await user.click(screen.getByRole("textbox", { name: "Find a view" }));
    await user.paste("zebra");
    await user.click(await screen.findByRole("menuitem", { name: "Zebra leads" }));
    expect(selected).toHaveBeenCalledWith(zebra);
    // Not on the first page, yet the picker names it.
    expect(await screen.findByRole("button", { name: "Zebra leads" })).toBeDefined();
  });

  it("offers no search while every view fits on one page", async () => {
    onAcme({ objectType: "persons" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await screen.findByRole("menuitem", { name: "Hot leads" });
    expect(screen.queryByRole("textbox", { name: "Find a view" })).toBeNull();
    expect(items()).not.toContain("More views");
  });
});

describe("saving", () => {
  it("offers to save only once the draft changes, and marks it unsaved", async () => {
    onSample({ objectType: "persons" });
    expect(screen.queryByRole("button", { name: "Save as new view" })).toBeNull();
    expect(screen.queryByLabelText("Unsaved changes")).toBeNull();
    await openMenu("Sort");
    await user.click(screen.getByRole("menuitem", { name: "Email" }));
    expect(screen.getByLabelText("Unsaved changes")).toBeDefined();
    expect(screen.getByRole("button", { name: "Save as new view" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Update view" })).toBeNull();
  });

  it("saves the draft as a new view under the trimmed name, and opens it", async () => {
    const draft: ViewDraft = {
      ...emptyDraft("persons"),
      filters: [{ field: "lifecycle_stage", op: "is", value: "customer" }],
      sorts: [{ field: "name", dir: "asc" }],
    };
    const created: SavedView = { ...VIEW, id: 8, name: "Customers", filters: draft.filters };
    onAcme(
      { objectType: "persons", initial: draft },
      { [`POST ${CRM}/views/`]: { body: created } },
    );
    await user.click(screen.getByRole("button", { name: "Save as new view" }));
    const name = screen.getByRole("textbox", { name: "View name" });
    expect(document.activeElement).toBe(name);
    await user.type(name, "  Customers  {Enter}");
    await waitFor(() => expect(success).toHaveBeenCalledWith("View “Customers” saved"));
    expect(sent.get(`POST ${CRM}/views/`)).toEqual({ ...draft, name: "Customers" });
    expect(selected).toHaveBeenCalledWith(created);
    expect(screen.queryByRole("textbox", { name: "View name" })).toBeNull();
  });

  it("saves one view for two submits in the same tick, before any re-render", async () => {
    const created: SavedView = { ...VIEW, id: 8, name: "Customers" };
    onAcme(
      {
        objectType: "persons",
        initial: { ...emptyDraft("persons"), sorts: [{ field: "name", dir: "asc" }] },
      },
      { [`POST ${CRM}/views/`]: { body: created } },
    );
    await user.click(screen.getByRole("button", { name: "Save as new view" }));
    const name = screen.getByRole("textbox", { name: "View name" });
    await user.type(name, "Customers");
    posts = 0;
    const form = name.closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(selected).toHaveBeenCalledWith(created));
    expect(posts).toBe(1);
  });

  it("names a view from the picker too, saves nothing under a blank name, and cancels", async () => {
    onAcme({ objectType: "persons" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Save as new view" }));
    const save = screen.getByRole("button", { name: "Save" });
    expect(save.hasAttribute("disabled")).toBe(true);
    await user.type(screen.getByRole("textbox", { name: "View name" }), "   {Enter}");
    expect(save.hasAttribute("disabled")).toBe(true);
    expect(success).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: "View name" })).toBeNull();
  });

  it("keeps the name and says why a save was refused", async () => {
    onAcme(
      { objectType: "persons" },
      { [`POST ${CRM}/views/`]: { status: 400, body: { detail: "That name is taken." } } },
    );
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Save as new view" }));
    await user.type(screen.getByRole("textbox", { name: "View name" }), "Hot leads{Enter}");
    await waitFor(() => expect(failure).toHaveBeenCalledWith("That name is taken."));
    expect(screen.getByDisplayValue("Hot leads")).toBeDefined();
    expect(selected).not.toHaveBeenCalled();
  });

  it("offers the upgrade instead of saving on the community platform's sample", async () => {
    const { store } = onSample({ objectType: "persons" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Save as new view" }));
    await user.type(screen.getByRole("textbox", { name: "View name" }), "Mine{Enter}");
    await waitFor(() => expect(store.getState().subscription.openPricingModal).toBe(true));
    expect(selected).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Mine")).toBeDefined();
  });

  it("updates the saved view it changed", async () => {
    const updated: SavedView = { ...VIEW, filters: [] };
    onAcme(
      { objectType: "persons", initial: draftFrom(VIEW) },
      { [`PATCH ${CRM}/views/7/`]: { body: updated } },
    );
    await screen.findByRole("button", { name: "Hot leads" });
    expect(screen.queryByRole("button", { name: "Update view" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Remove filter" }));
    await user.click(screen.getByRole("button", { name: "Update view" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("View “Hot leads” updated"));
    expect(sent.get(`PATCH ${CRM}/views/7/`)).toEqual({
      object_type: "persons",
      type: "table",
      columns: emptyDraft("persons").columns,
      filters: [],
      sorts: [],
      group_by: "",
    });
    expect(selected).toHaveBeenCalledWith(updated);
  });

  it("says why an update was refused", async () => {
    onAcme(
      { objectType: "persons", initial: draftFrom(VIEW) },
      { [`PATCH ${CRM}/views/7/`]: { status: 403, body: { detail: "Only its owner can." } } },
    );
    await screen.findByRole("button", { name: "Hot leads" });
    await user.click(screen.getByRole("button", { name: "Remove filter" }));
    await user.click(screen.getByRole("button", { name: "Update view" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(selected).not.toHaveBeenCalled();
  });

  it("deletes the current view once confirmed, back to All", async () => {
    onAcme(
      { objectType: "persons", initial: draftFrom(VIEW) },
      { [`DELETE ${CRM}/views/7/`]: { status: 204 } },
    );
    await user.click(await screen.findByRole("button", { name: "Hot leads" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete view" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete the view “Hot leads”?" });
    expect(within(dialog).getByText("Only the saved view goes; the records stay.")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Delete view" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("View “Hot leads” deleted"));
    expect(selected).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps the dialog open and says why a delete was refused", async () => {
    onAcme(
      { objectType: "persons", initial: draftFrom(VIEW) },
      { [`DELETE ${CRM}/views/7/`]: { status: 403, body: { detail: "Only its owner can." } } },
    );
    await user.click(await screen.findByRole("button", { name: "Hot leads" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete view" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete view" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(screen.getByRole("alertdialog")).toBe(dialog);
    expect(selected).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("layout, sort and columns", () => {
  it("switches deals between the board and the table; the page's default board is no change", async () => {
    const board: ViewDraft = { ...emptyDraft("deals"), type: "kanban" };
    onSample({ objectType: "deals", initial: board, defaultDraft: board, canKanban: true });
    const pressed = () =>
      ["Table", "Board"].map((name) =>
        screen.getByRole("button", { name }).getAttribute("aria-pressed"),
      );
    expect(pressed()).toEqual(["false", "true"]);
    expect(screen.queryByLabelText("Unsaved changes")).toBeNull();
    expect(screen.queryByRole("button", { name: "Columns" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Table" }));
    expect(last()?.type).toBe("table");
    expect(pressed()).toEqual(["true", "false"]);
    expect(screen.getByLabelText("Unsaved changes")).toBeDefined();
    expect(screen.getByRole("button", { name: "Columns" })).toBeDefined();
  });

  it("sorts on one field, flips its direction, and clears it", async () => {
    onSample({ objectType: "persons" });
    const sortable = ["Email", "Job title", "Lifecycle", "Created", "Updated"];
    expect(await openMenu("Sort")).toEqual(["Name", ...sortable]);
    await user.click(screen.getByRole("menuitem", { name: "Name" }));
    expect(last()?.sorts).toEqual([{ field: "name", dir: "asc" }]);
    expect(await openMenu(/^Sort/)).toEqual(["Name↑", ...sortable, "Clear sort"]);
    await user.click(screen.getByRole("menuitem", { name: /^Name/ }));
    expect(last()?.sorts).toEqual([{ field: "name", dir: "desc" }]);
    expect(screen.getByRole("button", { name: /^Sort/ }).textContent).toContain("Name ↓");
    expect(await openMenu(/^Sort/)).toContain("Name↓");
    await user.click(screen.getByRole("menuitem", { name: "Clear sort" }));
    expect(last()?.sorts).toEqual([]);
    expect(screen.getByRole("button", { name: /^Sort/ }).textContent?.trim()).toBe("Sort");
  });

  it("shows and hides the table's columns", async () => {
    onSample({ objectType: "persons" });
    await user.click(screen.getByRole("button", { name: "Columns" }));
    expect(screen.getByText("Choose the columns to show")).toBeDefined();
    const checked = () =>
      screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-checked"));
    expect(checked()).toEqual(["true", "true", "true", "true", "true"]);
    await user.click(screen.getByRole("checkbox", { name: "Owner" }));
    expect(last()?.columns).toEqual([
      { id: "job_title", visible: true },
      { id: "organization", visible: true },
      { id: "owner", visible: false },
      { id: "tags", visible: true },
      { id: "created_at", visible: true },
    ]);
    expect(checked()).toEqual(["true", "true", "false", "true", "true"]);
  });

  it("offers no columns on a list whose table has none to hide", () => {
    onSample({ objectType: "activities" });
    expect(screen.getByRole("button", { name: "Sort" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Columns" })).toBeNull();
  });
});

describe("filters", () => {
  it("offers each field once, a date once per bound, and People no text chip", async () => {
    const filters = [
      { field: "lifecycle_stage", op: "is", value: "lead" },
      { field: "created_at", op: "isAfter", value: "2026-11-01" },
    ];
    onSample({ objectType: "persons", initial: { ...emptyDraft("persons"), filters } });
    // Search covers name, email and job title; a chip for one would match all of them.
    expect(await openMenu("Filter")).toEqual([
      "Organization",
      "Owner",
      "Tags",
      "Active",
      "Created",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Created" }));
    expect(last()?.filters).toEqual([...filters, { field: "created_at", op: "isBefore" }]);
    expect(await openMenu("Filter")).not.toContain("Created");
  });

  it("applies the Organizations Name chip once typing pauses, and offers it once", async () => {
    onSample({ objectType: "organizations" });
    expect(await openMenu("Filter")).toEqual(["Name", "Owner", "Tags"]);
    await user.click(screen.getByRole("menuitem", { name: "Name" }));
    changed.mockClear();
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Ald");
    // Nothing applies while the user types, then the whole word at once.
    expect(changed).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(last()?.filters).toEqual([{ field: "name", op: "contains", value: "Ald" }]),
    );
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await openMenu("Filter")).toEqual(["Owner", "Tags"]);
  });

  it("keeps a sort picked while the Name chip waits for typing to pause", async () => {
    onSample({ objectType: "organizations" });
    await openMenu("Filter");
    await user.click(screen.getByRole("menuitem", { name: "Name" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Ald");
    // Inside the chip's pause: a sort on Created, which the chip must not undo.
    await openMenu("Sort");
    await user.click(screen.getByRole("menuitem", { name: "Created" }));
    await waitFor(() =>
      expect(last()?.filters).toEqual([{ field: "name", op: "contains", value: "Ald" }]),
    );
    expect(last()?.sorts).toEqual([{ field: "created_at", dir: "asc" }]);
  });

  it.each([
    ["persons", "lifecycle_stage", "Lifecycle", "Customer", "customer"],
    ["persons", "active", "Active", "No", false],
    ["deals", "status", "Status", "Won", "won"],
    ["activities", "type", "Type", "Meeting", "meeting"],
    ["organizations", "tags", "Tags", "Priority", 2],
  ] as const)("filters %s on a choice: %s", async (objectType, field, label, option, value) => {
    onSample({ objectType });
    await addFilter(label);
    await choose(label, option);
    expect(last()?.filters).toEqual([{ field, op: "is", value }]);
  });

  it("filters on dates, keeping the date when its bound flips", async () => {
    onSample({ objectType: "persons" });
    await addFilter("Created");
    await user.type(screen.getByLabelText("Created"), "2026-11-01");
    expect(last()?.filters[0]).toEqual({ field: "created_at", op: "isAfter", value: "2026-11-01" });
    await user.click(screen.getByRole("combobox", { name: "Condition" }));
    // The list opens a tick after the click.
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([
      "is on or after",
      "is on or before",
    ]);
    await user.click(screen.getByRole("option", { name: "is on or before" }));
    expect(last()?.filters[0]).toEqual({
      field: "created_at",
      op: "isBefore",
      value: "2026-11-01",
    });
  });

  it("filters on an owner found among the platform's members, and on anyone again", async () => {
    onSample({ objectType: "persons" });
    await addFilter("Owner");
    // A member reads by name and username, and email when the platform returns one.
    await choose("Owner", "Daniel Okafor daniel.okafor · daniel.okafor@example.com");
    expect(last()?.filters).toEqual([{ field: "owner", op: "is", value: 9002 }]);
    // The empty choice filters nothing, and says so.
    await choose("Owner", "Any owner");
    expect(last()?.filters[0].value).toBeUndefined();
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toBe("Any owner");
  });

  it("names the tag a saved view filters on", async () => {
    onSample({ objectType: "organizations" });
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Enterprise accounts" }));
    const tags = screen.getByRole("combobox", { name: "Tags" });
    await waitFor(() => expect(tags.textContent).toContain("Enterprise"));
  });

  it("filters on a tag beyond the platform's first hundred, found by its search", async () => {
    const page = (results: object[], count = results.length): Reply => ({
      body: { count, next_page: null, previous_page: null, results },
    });
    const vip = { id: 140, platform: 1, name: "VIP", color: "#7c3aed" };
    onAcme(
      { objectType: "persons" },
      {
        [`GET ${CRM}/tags/?page_size=100`]: page([{ id: 2, name: "Priority" }], 140),
        [`GET ${CRM}/tags/?page_size=100&search=VIP`]: page([vip]),
        [`GET ${CRM}/tags/140/`]: { body: vip },
      },
    );
    await addFilter("Tags");
    await user.click(screen.getByRole("combobox", { name: "Tags" }));
    await user.click(await screen.findByPlaceholderText("Type to search…"));
    await user.paste("VIP");
    await user.click(await screen.findByRole("option", { name: "VIP" }));
    expect(last()?.filters).toEqual([{ field: "tags", op: "is", value: 140 }]);
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Tags" }).textContent).toBe("VIP"),
    );
  });

  it("filters on an organization found by search, and clears it", async () => {
    onSample({ objectType: "persons" });
    await addFilter("Organization");
    await user.click(screen.getByRole("button", { name: "Pick an organization" }));
    await user.type(screen.getByPlaceholderText("Type to search…"), "Alder");
    await user.click(await screen.findByRole("option", { name: /Alder Health/ }));
    const alder = "5a3e0002-0000-4000-8000-000000000001";
    expect(last()?.filters).toEqual([{ field: "organization", op: "is", value: alder }]);
    await user.click(await screen.findByRole("button", { name: "Alder Health" }));
    await user.click(await screen.findByRole("option", { name: "Clear" }));
    expect(last()?.filters[0].value).toBeUndefined();
  });

  it("filters deals on a stage of the page's pipeline, and on a source found on the platform", async () => {
    onSample({
      objectType: "deals",
      stageOptions: [
        { value: "11", label: "Lead" },
        { value: "12", label: "Qualified" },
      ],
    });
    await addFilter("Stage");
    await choose("Stage", "Qualified");
    await addFilter("Source");
    await choose("Source", "Referral");
    expect(last()?.filters).toEqual([
      { field: "stage", op: "is", value: 12 },
      { field: "source", op: "is", value: 2 },
    ]);
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Source" }).textContent).toBe("Referral"),
    );
  });

  it("removes one filter, or clears them all", async () => {
    const filters = [
      { field: "owner", op: "is", value: 9002 },
      { field: "lifecycle_stage", op: "is", value: "lead" },
      { field: "active", op: "is", value: true },
    ];
    onSample({ objectType: "persons", initial: { ...emptyDraft("persons"), filters } });
    await user.click(screen.getAllByRole("button", { name: "Remove filter" })[1]);
    expect(last()?.filters).toEqual([filters[0], filters[2]]);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(last()?.filters).toEqual([]);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("shows no chip for a field the list lacks, and plain text for one it has no picker for", async () => {
    onSample({
      objectType: "deals",
      initial: {
        ...emptyDraft("deals"),
        filters: [
          { field: "probability", op: "is", value: 50 },
          { field: "lead_value", op: "is", value: 5000 },
        ],
      },
    });
    expect(screen.getAllByRole("button", { name: "Remove filter" })).toHaveLength(1);
    await user.clear(screen.getByRole("textbox", { name: "Value" }));
    expect(last()?.filters[1]).toEqual({ field: "lead_value", op: "is", value: undefined });
    await user.type(screen.getByRole("textbox", { name: "Value" }), "7");
    expect(last()?.filters[1].value).toBe("7");
  });
});
