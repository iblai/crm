import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  BreadcrumbProvider,
  Breadcrumbs,
  useBreadcrumbs,
  useDocumentTitle,
  type Crumb,
} from "@/components/crm/breadcrumbs";
import type { TenantEntry } from "@/lib/iblai/tenant";
import { renderWithProviders } from "../../utils/render";

const UNNAMED = "2c0da5f7216d4b639f7a2b200307ebd2";
const ACME = { key: "acme", platform_name: "Acme Inc" };

/** A page naming itself in the top bar, as the detail pages do. */
function Page({ crumbs }: { crumbs: Crumb[] }) {
  useBreadcrumbs(crumbs);
  return null;
}

function Title({ title }: { title: ReactNode }) {
  useDocumentTitle(title);
  return null;
}

const shell = (page?: ReactNode) => (
  <BreadcrumbProvider>
    <Breadcrumbs />
    {page}
  </BreadcrumbProvider>
);

/** The shell at `/platform/<key><rest>`, for a user whose stored platforms are `tenants`. */
function show(
  rest: string,
  {
    key = "acme",
    tenants = [ACME],
    page,
  }: { key?: string; tenants?: TenantEntry[]; page?: ReactNode } = {},
) {
  localStorage.setItem("tenants", JSON.stringify(tenants));
  return renderWithProviders(shell(page), {
    path: `/platform/${key}${rest}`,
    params: { tenantKey: key },
  });
}

/** The trail as read: each crumb with where it links, the page itself marked current. */
const trail = () =>
  Array.from(screen.getByRole("navigation", { name: "Breadcrumb" }).children, (crumb) => {
    const link = crumb.querySelector("a");
    if (link) return `${link.textContent} → ${link.getAttribute("href")}`;
    return crumb.querySelector('[aria-current="page"]')
      ? `${crumb.textContent} (current)`
      : crumb.textContent;
  });

/** Lets <head>'s observer run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Breadcrumbs", () => {
  it.each([
    { name: "its own name", tenants: [ACME], key: "acme", root: "Acme Inc" },
    {
      name: "Platform and a key that is no name",
      tenants: [{ key: "acme", org: "acme" }],
      key: "acme",
      root: "Platform acme",
    },
    {
      name: "Platform and the short form of a generated name",
      tenants: [{ key: UNNAMED, name: UNNAMED }],
      key: UNNAMED,
      root: "Platform 2c0da5f7",
    },
    {
      name: "Platform and the short key of a platform not stored",
      tenants: [],
      key: UNNAMED,
      root: "Platform 2c0da5f7",
    },
  ])("roots the trail at the platform: $name (FR-022)", ({ tenants, key, root }) => {
    show("/deals", { key, tenants });
    expect(trail()).toEqual([`${root} → /platform/${key}`, "Deals (current)"]);
  });

  it.each([
    { rest: "", expected: ["Acme Inc (current)"] },
    { rest: "/people", expected: ["Acme Inc → /platform/acme", "People (current)"] },
    {
      rest: "/notifications/12",
      expected: ["Acme Inc → /platform/acme", "Notifications (current)"],
    },
    { rest: "/onboarding/agent-1", expected: ["Acme Inc (current)"] },
  ])("derives the trail at '$rest' from the URL's sections only", ({ rest, expected }) => {
    show(rest);
    expect(trail()).toEqual(expected);
  });

  it("shows a page's own crumbs instead, follows them as its record loads, and drops them when it leaves", () => {
    const person = (label: ReactNode): Crumb[] => [
      { label: "People", href: "/platform/acme/people" },
      { label },
    ];
    const { rerender } = show("/people/7", { page: <Page crumbs={person("Person")} /> });
    expect(trail()).toEqual([
      "Acme Inc → /platform/acme",
      "People → /platform/acme/people",
      "Person (current)",
    ]);
    rerender(shell(<Page crumbs={person("Ada Lovelace")} />));
    expect(trail()).toEqual([
      "Acme Inc → /platform/acme",
      "People → /platform/acme/people",
      "Ada Lovelace (current)",
    ]);
    expect(document.title).toBe("Ada Lovelace · ibl.ai/crm");
    rerender(shell());
    expect(trail()).toEqual(["Acme Inc → /platform/acme", "People (current)"]);
    expect(document.title).toBe("People · ibl.ai/crm");
  });

  it("shows a crumb without a link as plain text, and titles the tab after the last text crumb", () => {
    show("/deals", { page: <Page crumbs={[{ label: "Archive" }, { label: <b>Q3</b> }]} /> });
    expect(trail()).toEqual(["Acme Inc → /platform/acme", "Archive", "Q3 (current)"]);
    expect(document.title).toBe("Archive · ibl.ai/crm");
  });
});

describe("useDocumentTitle", () => {
  it("names the tab after the page and puts it back when <title> is rewritten, until the page leaves", async () => {
    const { unmount } = show("/deals");
    expect(document.title).toBe("Deals · ibl.ai/crm");
    document.title = "ibl.ai/crm";
    await settle();
    expect(document.title).toBe("Deals · ibl.ai/crm");
    unmount();
    document.title = "ibl.ai/crm";
    await settle();
    expect(document.title).toBe("ibl.ai/crm");
  });

  it("leaves the tab alone for a title that is not text", async () => {
    document.title = "ibl.ai/crm";
    renderWithProviders(
      <>
        <Title title={<b>Deals</b>} />
        <Title title="" />
      </>,
    );
    await settle();
    expect(document.title).toBe("ibl.ai/crm");
  });
});
