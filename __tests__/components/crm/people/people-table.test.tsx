import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PeopleTable } from "@/components/crm/people/people-table";
import { formatDate } from "@/lib/crm/format";
import type { Person } from "@/lib/crm/types";
import { renderWithProviders, router } from "../../../utils/render";

const CREATED = "2026-03-04T12:00:00Z";

const person = (id: string, name: string, more: Partial<Person> = {}): Person => ({
  id,
  platform: 1,
  name,
  platform_user: null,
  active: true,
  tags: [],
  created_at: CREATED,
  updated_at: CREATED,
  ...more,
});

const ava = person("p1", "Ava Thompson", {
  primary_email: "ava@alder.example.com",
  job_title: "Head of Operations",
  organization: "o1",
  organization_name: "Alder Health",
  owner: 7,
  lifecycle_stage: "customer",
  tags: [
    { id: 1, name: "Enterprise", color: "#7c3aed" },
    { id: 2, name: "Priority", color: "#dc2626" },
    { id: 3, name: "Partner", color: "#0891b2" },
  ],
});
// An organization the list didn't name, and nothing else filled in.
const noah = person("p2", "Noah Fischer", { organization: "o2" });
const layla = person("p3", "Layla Hassan", { lifecycle_stage: "churned" });

// No member list is read: the platform names no owner on a person (FR-043).
const show = (ui: ReactElement) =>
  renderWithProviders(ui, { path: "/platform/acme/people", params: { tenantKey: "acme" } });

const cells = (row: HTMLElement) => within(row).getAllByRole("cell");

// jsdom can't follow a link: cancel the navigation a link's click would start.
const stay = (e: Event) => e.preventDefault();
beforeEach(() => window.addEventListener("click", stay, true));
afterEach(() => window.removeEventListener("click", stay, true));

describe("PeopleTable", () => {
  it("is the spinner alone while the people load", () => {
    show(<PeopleTable persons={[]} isLoading />);
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists each person with their lifecycle, organization, job title, owner, tags and date", () => {
    show(<PeopleTable persons={[ava, noah, layla]} />);
    // A name the column cuts short keeps its full text (names that fit).
    expect(screen.getByRole("link", { name: ava.name }).getAttribute("title")).toBe(ava.name);
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Name",
      "Lifecycle",
      "Organization",
      "Job title",
      "Owner",
      "Tags",
      "Created",
    ]);
    const [, first, second, third] = screen.getAllByRole("row");

    const [name, lifecycle, organization, job, owner, tags, created] = cells(first);
    expect(within(name).getByRole("link", { name: "Ava Thompson" }).getAttribute("href")).toBe(
      "/platform/acme/people/p1",
    );
    expect(within(name).getByText("ava@alder.example.com")).toBeDefined();
    expect(lifecycle.textContent).toBe("Customer");
    expect(within(organization).getByRole("link").getAttribute("href")).toBe(
      "/platform/acme/organizations/o1",
    );
    expect(organization.textContent).toBe("Alder Health");
    expect(job.textContent).toBe("Head of Operations");
    expect(owner.textContent).toBe("User #7");
    expect(tags.textContent).toBe("EnterprisePriority+1");
    expect(created.textContent).toBe(formatDate(CREATED));

    expect(within(cells(second)[0]).queryByText(/@/)).toBeNull();
    expect(
      cells(second)
        .map((td) => td.textContent)
        .slice(1),
    ).toEqual(["Lead", "View organization", "—", "Unassigned", "—", formatDate(CREATED)]);
    expect(within(cells(second)[2]).getByRole("link").getAttribute("href")).toBe(
      "/platform/acme/organizations/o2",
    );
    expect(cells(third)[1].textContent).toBe("Churned");
    expect(cells(third)[2].textContent).toBe("—");
  });

  it("shows only the chosen columns, after the name and lifecycle", () => {
    show(<PeopleTable persons={[noah]} columns={["job_title"]} />);
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Name",
      "Lifecycle",
      "Job title",
    ]);
  });

  it("opens the person from anywhere on the row, and its links only once", async () => {
    const user = userEvent.setup();
    show(<PeopleTable persons={[ava]} />);
    const row = screen.getAllByRole("row")[1];

    await user.click(within(row).getByRole("link", { name: "Ava Thompson" }));
    await user.click(within(row).getByRole("link", { name: "Alder Health" }));
    expect(router.push).not.toHaveBeenCalled();

    await user.click(within(row).getByText("Head of Operations"));
    expect(router.push).toHaveBeenCalledWith("/platform/acme/people/p1");
  });
});
