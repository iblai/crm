import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FavoritesSection } from "@/components/crm/favorites-section";
import type { Favorite } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../utils/render";

const expand = vi.fn<() => void>();
const navigated = vi.fn<() => void>();

const favorite = (id: number, label: string, target: Partial<Favorite>): Favorite => ({
  id,
  platform: 1,
  person: null,
  organization: null,
  deal: null,
  target_type: "person",
  label,
  created_at: "2026-11-01T09:00:00Z",
  ...target,
});
const STARS = [
  favorite(3, "Ada Lovelace", { person: "p-1" }),
  favorite(2, "Acme", { target_type: "organization", organization: "o-1" }),
  favorite(1, "Fleet renewal", { target_type: "deal", deal: 12 }),
];

/** The newest eight, as the platform orders them: the sidebar never asks for more. */
const NEWEST = `GET ${CRM}/favorites/?page_size=8`;
const page = (results: Favorite[]): Reply => ({
  body: { count: results.length, next_page: null, previous_page: null, results },
});

const show = (reply: Reply, { collapsed = false, path = "/platform/acme" } = {}) =>
  renderWithProviders(
    <FavoritesSection collapsed={collapsed} expandFromRail={expand} onAfterNav={navigated} />,
    { path, params: { tenantKey: "acme" }, replies: { [NEWEST]: reply } },
  );

describe("FavoritesSection", () => {
  it("lists the platform's newest eight stars, each opening its record", async () => {
    const user = userEvent.setup();
    show(page(STARS));
    expect(await screen.findByText("Favorites")).toBeDefined();
    const rows = screen.getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Ada Lovelace$/),
      expect.stringMatching(/Acme$/),
      expect.stringMatching(/Fleet renewal$/),
    ]);
    await user.click(screen.getByRole("button", { name: /Acme/ }));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/organizations/o-1");
    expect(navigated).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: /Fleet renewal/ }));
    expect(router.push).toHaveBeenLastCalledWith("/platform/acme/deals/12");
  });

  it("marks the row of the record on screen", async () => {
    show(page(STARS), { path: "/platform/acme/people/p-1" });
    const ada = await screen.findByRole("button", { name: /Ada Lovelace/ });
    expect(ada.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: /Acme/ }).getAttribute("aria-current")).toBeNull();
  });

  it("is hidden while nothing is starred", async () => {
    const { container } = show(page([]));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container.textContent).toBe("");
  });

  it("is one star on the rail, which opens the sidebar", async () => {
    const user = userEvent.setup();
    show(page(STARS), { collapsed: true });
    const star = await screen.findByRole("button", { name: "Favorites" });
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    await user.click(star);
    expect(expand).toHaveBeenCalledTimes(1);
  });

  it("says why the stars couldn't load, but keeps the rail quiet", async () => {
    show({ status: 500, body: { detail: "Favorites are down." } });
    expect(await screen.findByText("Favorites are down.")).toBeDefined();
  });

  it("keeps the rail quiet when the stars couldn't load", async () => {
    const { container } = show({ status: 500 }, { collapsed: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container.textContent).toBe("");
  });
});
