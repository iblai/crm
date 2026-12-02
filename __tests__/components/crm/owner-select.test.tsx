import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OwnerName, OwnerSelect } from "@/components/crm/owner-select";
import type { PlatformMember } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const changed = vi.fn<(owner: number | null) => void>();

const MEMBERS = `GET ${CRM}/members/`;
const page = (results: PlatformMember[]): Reply => ({
  body: { count: results.length, next_page: null, previous_page: null, results },
});
const ANN: PlatformMember = { id: 7, username: "ann", name: "Ann Lee", email: null };
const DANA: PlatformMember = { id: 9, username: "dana", name: "Dana Okafor", email: "d@x.example" };
// No email for a caller who may not list users; no name, or no username, on some accounts.
const LEO: PlatformMember = { id: 12, username: "leo", name: "", email: null };
const GHOST: PlatformMember = { id: 13, username: null, name: "", email: null };

const show = (ui: ReactElement, replies: Record<string, Reply> = {}) =>
  renderWithProviders(ui, {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme" },
    replies,
  });

const trigger = (name = "Owner") => screen.getByRole("combobox", { name });
const options = () => screen.getAllByRole("option").map((option) => option.textContent);
const ticked = () =>
  screen
    .getAllByRole("option")
    .filter((option) => option.getAttribute("data-checked") === "true")
    .map((option) => option.textContent);

beforeEach(() => {
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

describe("OwnerSelect", () => {
  // No reply is given: the platform is asked for nothing until the picker opens.
  it.each([
    [null, "Unassigned"],
    [7, "Ann Lee (me)"],
    [9, "User #9"],
  ])("reads owner %s as %s", (value, text) => {
    show(<OwnerSelect value={value} onChange={changed} />);
    expect(trigger().textContent).toBe(text);
  });

  it("opens on the empty choice and the user, then the platform's first page of members", async () => {
    const user = userEvent.setup();
    show(<OwnerSelect value={9} onChange={changed} />, {
      [MEMBERS]: page([ANN, DANA, LEO, GHOST]),
    });
    await user.click(trigger());
    await screen.findByRole("option", { name: /^Dana Okafor/ });
    // Each member by name and username, and email only when the platform returns one.
    expect(options()).toEqual([
      "Unassigned",
      "Ann Lee (me)",
      "Dana Okafor dana · d@x.example",
      "leo",
      "User #13",
    ]);
    expect(ticked()).toEqual(["Dana Okafor dana · d@x.example"]);
  });

  it("searches the platform as the user types, listing only its matches", async () => {
    const user = userEvent.setup();
    show(<OwnerSelect value={null} onChange={changed} />, {
      [MEMBERS]: page([ANN, DANA]),
      [`${MEMBERS}?query=da`]: page([DANA]),
    });
    await user.click(trigger());
    await user.type(await screen.findByPlaceholderText("Type to search…"), " da ");
    await vi.waitFor(() => expect(options()).toEqual(["Dana Okafor dana · d@x.example"]));
    await user.click(screen.getByRole("option", { name: /^Dana Okafor/ }));
    expect(changed).toHaveBeenCalledWith(9);
    expect(screen.queryByRole("listbox")).toBeNull();

    // The search is gone once it closes.
    await user.click(trigger());
    expect((await screen.findByPlaceholderText("Type to search…")).getAttribute("value")).toBe("");
    expect(screen.getByRole("option", { name: "Unassigned" })).toBeDefined();
  });

  it("says while it searches, when nothing matches, and why a search failed", async () => {
    const user = userEvent.setup();
    show(<OwnerSelect value={null} onChange={changed} />, {
      [MEMBERS]: page([]),
      [`${MEMBERS}?query=wait`]: { pending: true },
      [`${MEMBERS}?query=zz`]: page([]),
      [`${MEMBERS}?query=boom`]: { status: 500, body: { detail: "Members are unavailable." } },
    });
    await user.click(trigger());
    const input = await screen.findByPlaceholderText("Type to search…");
    expect(ticked()).toEqual(["Unassigned"]);
    await user.type(input, "wait");
    expect(await screen.findByText("Searching…")).toBeDefined();
    await user.clear(input);
    await user.type(input, "zz");
    expect(await screen.findByText("No matches")).toBeDefined();
    await user.clear(input);
    await user.type(input, "boom");
    expect(await screen.findByText("Members are unavailable.")).toBeDefined();
  });

  it("picks the empty choice or the signed-in user", async () => {
    const user = userEvent.setup();
    show(<OwnerSelect value={9} onChange={changed} />, { [MEMBERS]: page([]) });
    await user.click(trigger());
    await user.click(await screen.findByRole("option", { name: "Unassigned" }));
    expect(changed).toHaveBeenLastCalledWith(null);
    await user.click(trigger());
    await user.click(await screen.findByRole("option", { name: "Ann Lee (me)" }));
    expect(changed).toHaveBeenLastCalledWith(7);
  });

  it("offers no “me” without a signed-in user, and takes the caller's name and empty label", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    show(
      <OwnerSelect value={7} onChange={changed} label="Member" emptyLabel="Choose a member…" />,
      { [MEMBERS]: page([ANN]) },
    );
    expect(trigger("Member").textContent).toBe("User #7");
    await user.click(trigger("Member"));
    await screen.findByRole("option", { name: /^Ann Lee/ });
    expect(options()).toEqual(["Choose a member…", "Ann Lee ann"]);
  });
});

describe("OwnerName", () => {
  it("names an owner by id and no owner as unassigned, as every row does", () => {
    show(
      <>
        <OwnerName ownerId={7} />|<OwnerName ownerId={null} />
      </>,
    );
    expect(document.body.textContent).toBe("User #7|Unassigned");
    expect(screen.getByText("Unassigned").className).toContain("text-muted-foreground");
  });
});
