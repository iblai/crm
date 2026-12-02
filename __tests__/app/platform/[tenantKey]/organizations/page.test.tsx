import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, describe, expect, it, vi } from "vitest";
import OrganizationsPage from "@/app/platform/[tenantKey]/organizations/page";
import type { Organization } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../utils/render";

const AT = "2026-11-01T10:00:00Z";
const organization = (n: number): Organization => ({
  id: `o-${n}`,
  platform: 1,
  name: `Organization ${n}`,
  address: { city: "Oslo", country: "Norway" },
  owner: 7,
  tags: [],
  created_at: AT,
  updated_at: AT,
});
const page = (results: Organization[], count = results.length, next: number | null = null) =>
  ({ body: { count, next_page: next, previous_page: null, results } }) as Reply;
const organizations = (query = "", at = 1) =>
  `GET ${CRM}/organizations/?${query ? `${query}&` : ""}page=${at}&page_size=50`;
const VIEWS = {
  [`GET ${CRM}/views/?object_type=organizations&page=1&page_size=20`]: {
    body: { count: 0, next_page: null, previous_page: null, results: [] },
  },
};

/** The page on a platform of its own, answering only `replies` and its saved views. */
const show = (replies: Record<string, Reply>, search = "") =>
  renderWithProviders(<OrganizationsPage />, {
    path: "/platform/acme/organizations",
    params: { tenantKey: "acme" },
    search,
    replies: { ...VIEWS, ...replies },
  });

const headers = () => screen.getAllByRole("columnheader").map((th) => th.textContent);

// A closing dialog's animation frame can outlive the last cleanup; let it run before jsdom closes.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("OrganizationsPage", () => {
  it("lists the sample's organizations on the community platform, fifty to a page", async () => {
    renderWithProviders(<OrganizationsPage />, {
      path: "/platform/main/organizations",
      params: { tenantKey: "main" },
    });
    expect(await screen.findByRole("link", { name: "Alder Health" })).toBeDefined();
    expect(screen.getByText(/^1–\d+ of \d+ organizations$/)).toBeDefined();
    expect(headers()).toEqual(["Name", "Location", "Owner", "Tags", "Created"]);
  });

  it("pages through the platform's count", async () => {
    const user = userEvent.setup();
    show({
      [organizations()]: page([organization(1)], 51, 2),
      [organizations("", 2)]: page([organization(51)], 51),
    });
    expect(await screen.findByText("1–50 of 51 organizations")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("link", { name: "Organization 51" })).toBeDefined();
  });

  it("hides any column but Name through Columns, and shows it again", async () => {
    const user = userEvent.setup();
    show({ [organizations()]: page([organization(1)]) });
    await screen.findByRole("link", { name: "Organization 1" });
    await user.click(screen.getByRole("button", { name: "Columns" }));
    expect(
      (await screen.findAllByRole("checkbox")).map((box) => box.closest("label")?.textContent),
    ).toEqual(["Location", "Owner", "Tags", "Created"]);
    await user.click(screen.getByRole("checkbox", { name: "Location" }));
    expect(headers()).toEqual(["Name", "Owner", "Tags", "Created"]);
    expect(within(screen.getByRole("table")).queryByText("Oslo, Norway")).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Location" }));
    expect(headers()).toEqual(["Name", "Location", "Owner", "Tags", "Created"]);
  });

  it("searches names on the platform once typing pauses, and says when none match", async () => {
    const user = userEvent.setup();
    show({ [organizations()]: page([organization(1)]), [organizations("search=zzz")]: page([]) });
    await screen.findByRole("link", { name: "Organization 1" });
    await user.type(screen.getByRole("textbox", { name: "Search organizations" }), "zzz");
    expect(await screen.findByText("No organizations match these filters")).toBeDefined();
    await user.click(screen.getAllByRole("button", { name: "Clear filters" }).at(-1)!);
    expect(await screen.findByRole("link", { name: "Organization 1" })).toBeDefined();
    expect(
      (screen.getByRole("textbox", { name: "Search organizations" }) as HTMLInputElement).value,
    ).toBe("");
  });

  it("clears the search from the toolbar", async () => {
    const user = userEvent.setup();
    show({
      [organizations()]: page([organization(1)]),
      [organizations("search=org")]: page([organization(1)]),
    });
    await screen.findByRole("link", { name: "Organization 1" });
    await user.type(screen.getByRole("textbox", { name: "Search organizations" }), "org");
    await user.click(await screen.findByRole("button", { name: "Clear" }));
    expect(
      (screen.getByRole("textbox", { name: "Search organizations" }) as HTMLInputElement).value,
    ).toBe("");
  });

  it("says why the organizations couldn’t load", async () => {
    show({ [organizations()]: { status: 500, body: { detail: "The CRM is down." } } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down.")).toBeDefined();
  });

  it("invites the first organization when there are none", async () => {
    const user = userEvent.setup();
    show({ [organizations()]: page([]) });
    expect(await screen.findByText("No organizations yet")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Add your first organization" }));
    expect(await screen.findByRole("dialog", { name: "New organization" })).toBeDefined();
  });

  it("opens New organization from the header, and from ?new=1 keeping the rest of the address", async () => {
    const user = userEvent.setup();
    show({ [organizations()]: page([organization(1)]) }, "new=1&from=home");
    expect(await screen.findByRole("dialog", { name: "New organization" })).toBeDefined();
    expect(router.replace).toHaveBeenCalledWith("/platform/acme/organizations?from=home");
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "New organization" }));
    expect(await screen.findByRole("dialog", { name: "New organization" })).toBeDefined();
  });
});
