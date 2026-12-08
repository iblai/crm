import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TagsPage from "@/app/platform/[tenantKey]/tags/page";
import { formatDate } from "@/lib/crm/format";
import type { Tag } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../../utils/render";

const CREATED = "2026-03-04T12:00:00Z";
const LIST = `GET ${CRM}/tags/?page_size=100&page=1`;
const TAG = `${CRM}/tags/1/`;

const tag = (id: number, name: string, color: string): Tag => ({
  id,
  platform: 1,
  name,
  color,
  created_at: CREATED,
  updated_at: CREATED,
});
const enterprise = tag(1, "Enterprise", "#7c3aed");
const untinted = tag(2, "Untinted", "");
const page = (results: Tag[], more: object = {}) => ({
  count: results.length,
  next_page: null,
  previous_page: null,
  results,
  ...more,
});

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** Each write's JSON body, by `"METHOD url"`. */
const sent = new Map<string, unknown>();
const answer = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const request = new Request(input, init);
  if (request.method !== "GET") {
    const text = await request.clone().text();
    sent.set(`${request.method} ${request.url}`, text ? JSON.parse(text) : undefined);
  }
  return answer(request);
});

beforeEach(() => sent.clear());

const show = (replies: Record<string, Reply> = {}, tenantKey = "acme") =>
  renderWithProviders(<TagsPage />, {
    path: `/platform/${tenantKey}/tags`,
    params: { tenantKey },
    replies,
  });

const search = () => screen.getByRole("textbox", { name: "Search tags" });

describe("TagsPage", () => {
  it("waits on the spinner alone, under the header with its search and New tag", () => {
    show({ [LIST]: { pending: true } });
    expect(screen.getByRole("heading", { name: "Tags" })).toBeDefined();
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(search()).toBeDefined();
    expect(screen.getByRole("button", { name: "New tag" })).toBeDefined();
    expect(screen.queryByText("No tags yet")).toBeNull();
  });

  it("shows each tag as a card: colour, name, date, chip and hex", async () => {
    show({ [LIST]: { body: page([enterprise, untinted]) } });
    expect(await screen.findByRole("button", { name: "Enterprise" })).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
    expect(within(screen.getByRole("heading", { level: 1 })).getByText("2")).toBeDefined();
    expect(screen.getByText("1–2 of 2 tags")).toBeDefined();
    expect(screen.getByRole("button", { name: "Change the color of Enterprise" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete tag Enterprise" })).toBeDefined();
    expect(screen.getAllByText(`Created ${formatDate(CREATED)}`)).toHaveLength(2);
    expect(screen.getByText("#7c3aed")).toBeDefined();
    expect(screen.getByText("#888888")).toBeDefined();
  });

  it("searches the sample by name, and says when nothing matches", async () => {
    const user = userEvent.setup();
    show({}, "main");
    await screen.findByRole("button", { name: "Delete tag Enterprise" });
    expect(screen.getByText("1–7 of 7 tags")).toBeDefined();

    await user.type(search(), "part");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Enterprise" })).toBeNull());
    expect(screen.getByRole("button", { name: "Partner" })).toBeDefined();

    await user.clear(search());
    await user.type(search(), "zzz");
    expect(await screen.findByText("No tags match that search")).toBeDefined();
    expect(
      screen.getByText("Try a different name, or create the tag you were looking for."),
    ).toBeDefined();
  });

  it("says there are none yet, and offers the next palette colour for the first", async () => {
    const user = userEvent.setup();
    show({ [LIST]: { body: page([]) } });
    expect(await screen.findByText("No tags yet")).toBeDefined();
    const [, first] = screen.getAllByRole("button", { name: "New tag" });
    await user.click(first);
    const dialog = screen.getByRole("dialog", { name: "New tag" });
    expect(
      within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Custom hex" }).value,
    ).toBe("#0058cc");
  });

  it("offers the sample's eighth colour for its eighth tag (its seven include a Find leads search)", async () => {
    const user = userEvent.setup();
    show({}, "main");
    await screen.findByRole("button", { name: "Enterprise" });
    await user.click(screen.getByRole("button", { name: "New tag" }));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Custom hex" }).value).toBe(
      "#dc2626",
    );
  });

  it("says why the tags couldn’t load", async () => {
    show({ [LIST]: { status: 500, body: { detail: "The CRM is down for maintenance." } } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
  });

  it("keeps the cards while another page loads, marked busy, and searches from page 1", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page([enterprise, untinted], { count: 101, next_page: 2 }) },
      [`GET ${CRM}/tags/?page_size=100&page=2`]: { pending: true },
      [`GET ${CRM}/tags/?page_size=100&page=1&search=ent`]: { body: page([enterprise]) },
    });
    const region = (await screen.findByRole("button", { name: "Enterprise" })).closest(
      "[aria-busy]",
    );
    expect(region?.getAttribute("aria-busy")).toBe("false");
    expect(screen.getByText("Page 1 of 2")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeDefined();
    expect(region?.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("button", { name: "Untinted" })).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();

    await user.type(search(), "ent");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Untinted" })).toBeNull());
    expect(region?.getAttribute("aria-busy")).toBe("false");
    expect(screen.getByText("Page 1 of 1")).toBeDefined();
  });

  it("renames a tag in place, trimmed", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page([enterprise]) },
      [`PATCH ${TAG}`]: { body: { ...enterprise, name: "Key accounts" } },
    });
    await user.click(await screen.findByRole("button", { name: "Enterprise" }));
    const name = screen.getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "  Key accounts {Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull());
    expect(sent.get(`PATCH ${TAG}`)).toEqual({ name: "Key accounts" });
    expect(failure).not.toHaveBeenCalled();
  });

  it("keeps the name open, saying why, when the rename is refused", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page([enterprise]) },
      [`PATCH ${TAG}`]: { status: 400, body: { detail: "That tag already exists." } },
    });
    await user.click(await screen.findByRole("button", { name: "Enterprise" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), " 2{Enter}");
    await waitFor(() => expect(failure).toHaveBeenCalledWith("That tag already exists."));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe(
      "Enterprise 2",
    );
  });

  it("recolours a tag from its swatch", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page([enterprise]) },
      [`PATCH ${TAG}`]: { body: { ...enterprise, color: "#dc2626" } },
    });
    await user.click(await screen.findByRole("button", { name: "Change the color of Enterprise" }));
    await user.click(await screen.findByRole("button", { name: "Use color #dc2626" }));
    await waitFor(() => expect(sent.get(`PATCH ${TAG}`)).toEqual({ color: "#dc2626" }));
  });

  it("deletes a tag once confirmed", async () => {
    const user = userEvent.setup();
    show({ [LIST]: { body: page([enterprise]) }, [`DELETE ${TAG}`]: { status: 204 } });
    await user.click(await screen.findByRole("button", { name: "Delete tag Enterprise" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete “Enterprise”?" });
    expect(
      within(confirm).getByText(
        "This removes the tag from every person, organization and deal it is attached to. The records themselves are kept.",
      ),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Delete tag" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Tag deleted"));
    expect(sent.has(`DELETE ${TAG}`)).toBe(true);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the dialog open, saying why, when a delete is refused", async () => {
    const user = userEvent.setup();
    show({
      [LIST]: { body: page([enterprise]) },
      [`DELETE ${TAG}`]: { status: 403, body: { detail: "Forbidden" } },
    });
    await user.click(await screen.findByRole("button", { name: "Delete tag Enterprise" }));
    await user.click(screen.getByRole("button", { name: "Delete tag" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(screen.getByRole("alertdialog")).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });
});

describe("TagsPage for a CRM Viewer (FR-004, mem-09)", () => {
  it("lists the tags with nothing to create, rename, recolour or delete", async () => {
    renderWithProviders(<TagsPage />, {
      path: "/platform/acme/tags",
      params: { tenantKey: "acme" },
      replies: { [LIST]: { body: page([enterprise]) } },
      canWrite: () => false,
    });
    expect((await screen.findAllByText("Enterprise")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "New tag" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete tag Enterprise" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change the color of Enterprise" })).toBeNull();
    const name = screen.getAllByText("Enterprise").find((el) => el.closest("button"));
    expect(name?.closest("button")?.disabled).toBe(true);
  });
});
