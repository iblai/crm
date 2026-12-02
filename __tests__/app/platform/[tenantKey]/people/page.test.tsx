import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, describe, expect, it, onTestFinished, vi } from "vitest";
import PeoplePage from "@/app/platform/[tenantKey]/people/page";
import { crmApi } from "@/lib/crm/api";
import type { Person, SavedView } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../utils/render";

const AT = "2026-11-01T10:00:00Z";
const person = (n: number): Person => ({
  id: `p-${n}`,
  platform: 1,
  name: `Person ${n}`,
  owner: 7,
  platform_user: null,
  active: true,
  tags: [],
  created_at: AT,
  updated_at: AT,
});
const page = (results: Person[], count = results.length, next: number | null = null): Reply => ({
  body: { count, next_page: next, previous_page: null, results },
});
const persons = (query = "", at = 1) =>
  `GET ${CRM}/persons/?active=true${query ? `&${query}` : ""}&page=${at}&page_size=50`;

const CHURNED: SavedView = {
  id: 5,
  platform: 1,
  object_type: "persons",
  name: "Churned",
  type: "table",
  columns: [{ id: "owner", visible: false }],
  filters: [{ field: "lifecycle_stage", op: "is", value: "churned" }],
  sorts: [],
  group_by: "",
  created_at: AT,
  updated_at: AT,
};
const VIEWS = {
  [`GET ${CRM}/views/?object_type=persons&page=1&page_size=20`]: {
    body: { count: 1, next_page: null, previous_page: null, results: [CHURNED] },
  },
};

/** The page on a platform of its own, answering only `replies` and its saved views. */
const show = (replies: Record<string, Reply>, search = "") =>
  renderWithProviders(<PeoplePage />, {
    path: "/platform/acme/people",
    params: { tenantKey: "acme" },
    search,
    replies: { ...VIEWS, ...replies },
  });

const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("link")
    .map((link) => link.textContent);

// A closing dialog's animation frame can outlive the last cleanup; let it run before jsdom closes.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("PeoplePage", () => {
  it("lists the sample's people on the community platform, fifty to a page", async () => {
    renderWithProviders(<PeoplePage />, {
      path: "/platform/main/people",
      params: { tenantKey: "main" },
    });
    expect(await screen.findByRole("link", { name: "Ava Thompson" })).toBeDefined();
    expect(screen.getByText("1–24 of 24 people")).toBeDefined();
    // Owners read as the platform leaves them: by id (FR-043).
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toContain("Owner");
    expect(screen.getAllByText(/^User #\d+$/).length).toBeGreaterThan(0);
  });

  it("pages through the platform's count", async () => {
    const user = userEvent.setup();
    show({
      [persons()]: page([person(1)], 51, 2),
      [persons("", 2)]: page([person(51)], 51),
    });
    expect(await screen.findByText("1–50 of 51 people")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("link", { name: "Person 51" })).toBeDefined();
    expect(screen.getByText("51–51 of 51 people")).toBeDefined();
  });

  it("keeps the rows on screen, marked busy, while they reload", async () => {
    const { store } = show({ [persons()]: page([person(1), person(2)]) });
    await screen.findByRole("link", { name: "Person 1" });
    const region = screen.getByRole("table").closest("[aria-busy]")!;
    expect(region.getAttribute("aria-busy")).toBe("false");
    const stall = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    onTestFinished(() => stall.mockRestore());
    act(() => {
      store.dispatch(crmApi.util.invalidateTags([{ type: "Person", id: "LIST" }]));
    });
    await vi.waitFor(() => expect(region.getAttribute("aria-busy")).toBe("true"));
    expect(names()).toEqual(["Person 1", "Person 2"]);
    expect(screen.getByText("Loading people")).toBeDefined();
    expect(screen.queryByRole("status", { name: "Loading…" })).toBeNull();
  });

  it("searches on the platform, and says when no one matches, with a way back", async () => {
    const user = userEvent.setup();
    show({ [persons()]: page([person(1)]), [persons("search=zzz")]: page([]) });
    await screen.findByRole("link", { name: "Person 1" });
    await user.type(screen.getByRole("textbox", { name: "Search people" }), "zzz");
    expect(await screen.findByText("No one matches “zzz”")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByRole("link", { name: "Person 1" })).toBeDefined();
  });

  it("applies a saved view's filters and columns, and clears the filters when nothing matches", async () => {
    const user = userEvent.setup();
    show({ [persons()]: page([person(1)]), [persons("lifecycle_stage=churned")]: page([]) });
    await screen.findByRole("link", { name: "Person 1" });
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toContain("Owner");
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(await screen.findByRole("menuitem", { name: "Churned" }));
    expect(await screen.findByText("No people match these filters")).toBeDefined();
    // The empty state's, after the view bar's own.
    await user.click(screen.getAllByRole("button", { name: "Clear filters" }).at(-1)!);
    await screen.findByRole("link", { name: "Person 1" });
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).not.toContain("Owner");
  });

  it("clears the search and the filters from the toolbar", async () => {
    const user = userEvent.setup();
    show({ [persons()]: page([person(1)]), [persons("search=per")]: page([person(1)]) });
    await screen.findByRole("link", { name: "Person 1" });
    await user.type(screen.getByRole("textbox", { name: "Search people" }), "per");
    await user.click(await screen.findByRole("button", { name: "Clear" }));
    expect((screen.getByRole("textbox", { name: "Search people" }) as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("says why the people couldn’t load", async () => {
    show({ [persons()]: { status: 500, body: { detail: "The CRM is down." } } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down.")).toBeDefined();
  });

  it("invites the first person when there are none", async () => {
    const user = userEvent.setup();
    show({ [persons()]: page([]) });
    await user.click(await screen.findByRole("button", { name: "Add your first person" }));
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
  });

  it("opens New person from the header, and from ?new=1 without keeping the flag", async () => {
    const user = userEvent.setup();
    show({ [persons()]: page([person(1)]) }, "new=1");
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
    expect(router.replace).toHaveBeenCalledWith("/platform/acme/people");
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "New person" }));
    expect(await screen.findByRole("dialog", { name: "New person" })).toBeDefined();
  });

  it("keeps the rest of the address when it drops ?new=1", async () => {
    show({ [persons()]: page([person(1)]) }, "new=1&from=home");
    await screen.findByRole("dialog", { name: "New person" });
    expect(router.replace).toHaveBeenCalledWith("/platform/acme/people?from=home");
  });
});
