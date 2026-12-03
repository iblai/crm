import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FavoritesSection } from "@/components/crm/favorites-section";
import type { Favorite } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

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
  it("lists the platform's newest eight stars, each a link to its record (nav-20)", async () => {
    const user = userEvent.setup();
    show(page(STARS));
    expect(await screen.findByText("Favorites")).toBeDefined();
    const rows = screen.getAllByRole("link");
    expect(rows.map((row) => [row.textContent, row.getAttribute("href")])).toEqual([
      [expect.stringMatching(/Ada Lovelace$/), "/platform/acme/people/p-1"],
      [expect.stringMatching(/Acme$/), "/platform/acme/organizations/o-1"],
      [expect.stringMatching(/Fleet renewal$/), "/platform/acme/deals/12"],
    ]);
    await user.click(screen.getByRole("link", { name: /Acme/ }));
    expect(navigated).toHaveBeenCalledTimes(1);
  });

  it("marks the row of the record on screen", async () => {
    show(page(STARS), { path: "/platform/acme/people/p-1" });
    const ada = await screen.findByRole("link", { name: /Ada Lovelace/ });
    expect(ada.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Acme/ }).getAttribute("aria-current")).toBeNull();
  });

  it("ends in Show N more past eight, which lists the rest (nav-21)", async () => {
    const user = userEvent.setup();
    const ten = Array.from({ length: 10 }, (_, i) =>
      favorite(20 - i, `Star ${i + 1}`, { person: `p-${i + 1}` }),
    );
    renderWithProviders(
      <FavoritesSection collapsed={false} expandFromRail={expand} onAfterNav={navigated} />,
      {
        path: "/platform/acme",
        params: { tenantKey: "acme" },
        replies: {
          [NEWEST]: {
            body: { count: 10, next_page: 2, previous_page: null, results: ten.slice(0, 8) },
          },
          [`GET ${CRM}/favorites/?page_size=100`]: page(ten),
        },
      },
    );
    await user.click(await screen.findByRole("button", { name: "Show 2 more" }));
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(10));
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();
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
