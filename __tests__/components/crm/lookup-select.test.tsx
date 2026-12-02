import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LookupSelect, type LookupKind } from "@/components/crm/lookup-select";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const picked = vi.fn<(id: number | null, item?: unknown) => void>();

const AT = "2026-11-01T09:00:00Z";
const tag = (id: number, name: string, color = "#059669") => ({
  id,
  platform: 1,
  name,
  color,
  created_at: AT,
  updated_at: AT,
});
const PRIORITY = tag(2, "Priority", "#dc2626");
const RENEWAL = tag(5, "Renewal");
// The 140th tag: beyond the first page of a hundred, found only by the platform's search.
const VIP = tag(140, "VIP", "#7c3aed");

const page = (results: object[], count = results.length): Reply => ({
  body: { count, next_page: null, previous_page: null, results },
});
const TAGS = `GET ${CRM}/tags/?page_size=100`;

const show = (
  kind: LookupKind,
  value: number | null,
  replies: Record<string, Reply> = {},
  emptyLabel?: string,
) =>
  renderWithProviders(
    <LookupSelect
      kind={kind}
      value={value}
      onChange={picked}
      label="Field"
      emptyLabel={emptyLabel}
    />,
    { path: "/platform/acme/deals", params: { tenantKey: "acme" }, replies },
  );

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
});

const trigger = () => screen.getByRole("combobox", { name: "Field" });
const options = () => screen.getAllByRole("option").map((option) => option.textContent);
/** Types a search in one event: the select asks the platform once typing pauses. */
async function search(text: string) {
  const input = screen.getByPlaceholderText("Type to search…");
  await user.clear(input);
  await user.click(input);
  await user.paste(text);
}

describe("LookupSelect", () => {
  it("reads an empty value as the select prompt, or the caller's words for none", () => {
    show("tag", null);
    expect(trigger().textContent).toBe("Select…");
  });

  it("names its tag by asking the platform for it, wherever it sits in the list", async () => {
    show("tag", 140, { [`GET ${CRM}/tags/140/`]: { body: VIP } });
    expect(trigger().textContent).toBe("…");
    await vi.waitFor(() => expect(trigger().textContent).toBe("VIP"));
  });

  it("says when its value can't be read", async () => {
    show("tag", 9, { [`GET ${CRM}/tags/9/`]: { status: 404 } });
    await vi.waitFor(() => expect(trigger().textContent).toBe("Something went wrong"));
  });

  it("opens on the first page, searches the platform as the user types, and picks one", async () => {
    show("tag", 2, {
      [`GET ${CRM}/tags/2/`]: { body: PRIORITY },
      [TAGS]: page([PRIORITY, RENEWAL], 140),
      [`${TAGS}&search=vip`]: page([VIP]),
    });
    await user.click(trigger());
    await screen.findByRole("option", { name: "Renewal" });
    expect(options()).toEqual(["Priority", "Renewal"]);
    const list = screen.getByRole("listbox");
    expect(within(list).getByRole("option", { name: "Priority" }).dataset.checked).toBe("true");
    await search("vip");
    await user.click(await screen.findByRole("option", { name: "VIP" }));
    expect(picked).toHaveBeenCalledWith(140, VIP);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("says while it searches, when nothing matches, and why a search failed", async () => {
    show("tag", null, {
      [TAGS]: page([]),
      [`${TAGS}&search=wait`]: { pending: true },
      [`${TAGS}&search=zz`]: page([]),
      [`${TAGS}&search=boom`]: { status: 500, body: { detail: "Tags are unavailable." } },
    });
    await user.click(trigger());
    expect(await screen.findByText("None yet")).toBeDefined();
    await search("wait");
    expect(await screen.findByText("Searching…")).toBeDefined();
    await search("zz");
    expect(await screen.findByText("No matches")).toBeDefined();
    await search("boom");
    expect(await screen.findByText("Tags are unavailable.")).toBeDefined();
  });

  it("finds a pipeline by the platform's search and hands back its stages", async () => {
    const renewals = {
      id: 2,
      name: "Renewals",
      stages: [{ id: 21, name: "Renew" }],
    };
    show("pipeline", null, {
      [`GET ${CRM}/pipelines/`]: page([{ id: 1, name: "Sales", stages: [] }]),
      [`GET ${CRM}/pipelines/?search=renew`]: page([renewals]),
    });
    await user.click(trigger());
    await screen.findByRole("option", { name: "Sales" });
    await search("renew");
    await user.click(await screen.findByRole("option", { name: "Renewals" }));
    expect(picked).toHaveBeenCalledWith(2, renewals);
  });

  it("offers no source as a choice of its own, and names the one picked", async () => {
    const referral = { id: 3, name: "Referral", code: "referral" };
    show(
      "source",
      3,
      {
        [`GET ${CRM}/lead-sources/3/`]: { body: referral },
        [`GET ${CRM}/lead-sources/?page_size=100`]: page([{ id: 1, name: "Website" }, referral]),
      },
      "No source",
    );
    await vi.waitFor(() => expect(trigger().textContent).toBe("Referral"));
    await user.click(trigger());
    await screen.findByRole("option", { name: "Website" });
    expect(options()).toEqual(["No source", "Website", "Referral"]);
    await user.click(screen.getByRole("option", { name: "No source" }));
    expect(picked).toHaveBeenCalledWith(null, undefined);
  });

  it("reads no source in the caller's words", () => {
    show("source", null, {}, "No source");
    expect(trigger().textContent).toBe("No source");
  });
});
