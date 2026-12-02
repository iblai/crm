import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OrganizationsTable } from "@/components/crm/organizations/organizations-table";
import { formatDate } from "@/lib/crm/format";
import type { Organization } from "@/lib/crm/types";
import { renderWithProviders, router } from "../../../utils/render";

const CREATED = "2026-03-04T12:00:00Z";

const organization = (
  id: string,
  name: string,
  more: Partial<Organization> = {},
): Organization => ({
  id,
  platform: 1,
  name,
  tags: [],
  created_at: CREATED,
  updated_at: CREATED,
  ...more,
});

const alder = organization("o1", "Alder Health", {
  address: { city: "Portland", state: "OR", country: "United States" },
  owner: 7,
  tags: [
    { id: 1, name: "Enterprise", color: "#7c3aed" },
    { id: 2, name: "Priority", color: "#dc2626" },
    { id: 3, name: "Partner", color: "#0891b2" },
  ],
});
const bluewater = organization("o2", "Bluewater Logistics", {
  address: { city: "  ", country: "Netherlands" },
});
const cobalt = organization("o3", "Cobalt Learning");

// No member list is read: the platform names no owner on an organization (FR-043).
const show = (ui: ReactElement) =>
  renderWithProviders(ui, {
    path: "/platform/acme/organizations",
    params: { tenantKey: "acme" },
  });

const texts = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((td) => td.textContent);

// jsdom can't follow a link: cancel the navigation a link's click would start.
const stay = (e: Event) => e.preventDefault();
beforeEach(() => window.addEventListener("click", stay, true));
afterEach(() => window.removeEventListener("click", stay, true));

describe("OrganizationsTable", () => {
  it("is the spinner alone while the organizations load", () => {
    show(<OrganizationsTable organizations={[]} isLoading />);
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists each organization with its location, owner, tags and date", () => {
    show(<OrganizationsTable organizations={[alder, bluewater, cobalt]} />);
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Name",
      "Location",
      "Owner",
      "Tags",
      "Created",
    ]);
    const [, first, second, third] = screen.getAllByRole("row");
    expect(within(first).getByRole("link", { name: "Alder Health" }).getAttribute("href")).toBe(
      "/platform/acme/organizations/o1",
    );
    expect(texts(first).slice(1)).toEqual([
      "Portland, United States",
      "User #7",
      "EnterprisePriority+1",
      formatDate(CREATED),
    ]);
    expect(texts(second).slice(1)).toEqual(["Netherlands", "Unassigned", "—", formatDate(CREATED)]);
    expect(texts(third)[1]).toBe("—");
  });

  it("shows only the columns a view leaves visible, Name always", () => {
    show(<OrganizationsTable organizations={[alder]} columns={["created_at", "owner"]} />);
    // The table's own order, whatever order the view keeps them in.
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Name",
      "Owner",
      "Created",
    ]);
    expect(texts(screen.getAllByRole("row")[1])).toEqual([
      "AHAlder Health",
      "User #7",
      formatDate(CREATED),
    ]);
  });

  it("opens the organization from anywhere on the row, and its link only once", async () => {
    const user = userEvent.setup();
    show(<OrganizationsTable organizations={[alder]} />);
    const row = screen.getAllByRole("row")[1];

    await user.click(within(row).getByRole("link", { name: "Alder Health" }));
    expect(router.push).not.toHaveBeenCalled();

    await user.click(within(row).getByText("Portland, United States"));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/organizations/o1");
  });
});
