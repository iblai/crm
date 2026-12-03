import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LeadSourcesTab } from "@/components/crm/settings/lead-sources-tab";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

const LIST = `GET ${CRM}/lead-sources/?page_size=50&page=1`;

const source = (id: number, name: string, code: string) => ({
  id,
  platform: 1,
  name,
  code,
  created_at: "2026-01-05T12:00:00Z",
  updated_at: "2026-01-05T12:00:00Z",
});
const page = (...results: object[]) => ({
  count: results.length,
  next_page: null,
  previous_page: null,
  results,
});
const SOURCES = page(source(1, "Website", "website"), source(2, "Referral", "referral"));

// Each write as the API received it; the render helper's stub answers it.
const sent: [string, unknown][] = [];
const answer = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const request = new Request(input, init);
  const body = await request.clone().text();
  if (request.method !== "GET") {
    sent.push([
      `${request.method} ${request.url.slice(CRM.length)}`,
      body ? JSON.parse(body) : undefined,
    ]);
  }
  return answer(request);
});

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

beforeEach(() => {
  sent.length = 0;
});

/** The tab on a real platform, answering the list with `list` and any write with `replies`. */
const show = (list: Reply = { body: SOURCES }, replies: Record<string, Reply> = {}) =>
  renderWithProviders(<LeadSourcesTab />, {
    path: "/platform/acme/settings",
    params: { tenantKey: "acme" },
    search: "tab=sources",
    replies: { [LIST]: list, ...replies },
  });

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

describe("LeadSourcesTab", () => {
  it("shows the spinner alone until the sources arrive", () => {
    show({ pending: true });
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.getByText("Where deals come from — referrals, inbound, events, partners."),
    ).toBeDefined();
  });

  it("lists each source with its code and the day it was created", async () => {
    show();
    await screen.findByRole("table");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Name",
      "Code",
      "Created",
      "",
    ]);
    expect(names()).toEqual(["Website", "Referral"]);
    const website = screen.getAllByRole("row")[1];
    expect(within(website).getByText("website")).toBeDefined();
    expect(within(website).getByText("Jan 5, 2026")).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete lead source Website" })).toBeDefined();
  });

  it("lists the community platform's sample sources", async () => {
    renderWithProviders(<LeadSourcesTab />, {
      path: "/platform/main/settings",
      params: { tenantKey: "main" },
    });
    await screen.findByRole("table");
    expect(names()).toEqual(["Event", "Outbound", "Referral", "Website"]);
  });

  it("pages through more sources than one page holds", async () => {
    const user = userEvent.setup();
    const more = { ...SOURCES, count: 52, next_page: 2 };
    renderWithProviders(<LeadSourcesTab />, {
      path: "/platform/acme/settings",
      params: { tenantKey: "acme" },
      replies: {
        [LIST]: { body: more },
        [`GET ${CRM}/lead-sources/?page_size=50&page=2`]: {
          body: { ...page(source(51, "Podcast", "podcast")), count: 52, previous_page: 1 },
        },
      },
    });
    expect(await screen.findByText("1–50 of 52 lead sources")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Podcast")).toBeDefined();
    expect(names()).toEqual(["Podcast"]);
    expect(screen.getByText("51–52 of 52 lead sources")).toBeDefined();
  });

  it("offers to add the first source when there are none", async () => {
    const user = userEvent.setup();
    show({ body: page() });
    expect(await screen.findByText("No lead sources yet")).toBeDefined();
    expect(
      screen.getByText("Add the channels your deals arrive through, then pick one on each deal."),
    ).toBeDefined();
    const [, fromEmpty] = screen.getAllByRole("button", { name: "New lead source" });
    await user.click(fromEmpty);
    expect(screen.getByRole("dialog", { name: "New lead source" })).toBeDefined();
  });

  it("says why the sources didn't load, never that there are none", async () => {
    show({ status: 500, body: { detail: "The CRM is down for maintenance." } });
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
    expect(screen.queryByText("No lead sources yet")).toBeNull();
  });

  it("keeps the list while it reloads after a change, marked busy", async () => {
    const user = userEvent.setup();
    const list: Reply = { body: SOURCES };
    const { container } = show(list, { [`DELETE ${CRM}/lead-sources/2/`]: { status: 204 } });
    await screen.findByRole("table");
    expect(container.querySelector("[aria-busy]")).toBeNull();
    list.pending = true;
    await user.click(screen.getByRole("button", { name: "Delete lead source Referral" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(container.firstElementChild?.getAttribute("aria-busy")).toBe("true"),
    );
    expect(names()).toEqual(["Website", "Referral"]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("creates a source, its code following the name until edited", async () => {
    const user = userEvent.setup();
    show(undefined, {
      [`POST ${CRM}/lead-sources/`]: {
        status: 201,
        body: source(3, "Partner Référrals", "partner"),
      },
    });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New lead source" }));
    const dialog = screen.getByRole("dialog", { name: "New lead source" });
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    const code = within(dialog).getByRole("textbox", { name: "Code" });
    await user.type(name, "Partner Référral");
    expect((code as HTMLInputElement).value).toBe("partner-referral");
    await user.clear(code);
    await user.type(code, "Partner!");
    await user.type(name, "s");
    expect((code as HTMLInputElement).value).toBe("partner");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([["POST /lead-sources/", { name: "Partner Référrals", code: "partner" }]]);
    expect(success).toHaveBeenCalledWith("Lead source “Partner Référrals” created");
  });

  it("creates on Enter in the name", async () => {
    const user = userEvent.setup();
    show(undefined, {
      [`POST ${CRM}/lead-sources/`]: { status: 201, body: source(3, "Events", "events") },
    });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New lead source" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "  Events {Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([["POST /lead-sources/", { name: "Events", code: "events" }]]);
  });

  it("sends one create for two Enters in the same tick, before any re-render", async () => {
    const user = userEvent.setup();
    show(undefined, {
      [`POST ${CRM}/lead-sources/`]: { status: 201, body: source(3, "Events", "events") },
    });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New lead source" }));
    const name = screen.getByRole("textbox", { name: "Name" });
    await user.type(name, "Events");
    fireEvent.keyDown(name, { key: "Enter" });
    fireEvent.keyDown(name, { key: "Enter" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toHaveLength(1);
  });

  it("asks for a name and a code before sending anything, and cancels", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New lead source" }));
    const dialog = screen.getByRole("dialog", { name: "New lead source" });
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    expect(name.getAttribute("aria-invalid")).toBe("false");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByRole("textbox", { name: "Code" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(within(dialog).getByText("Enter a name.")).toBeDefined();
    expect(within(dialog).getByText("Enter a code.")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual([]);
  });

  it("keeps the form open with the platform's reason when it refuses", async () => {
    const user = userEvent.setup();
    show(undefined, {
      [`POST ${CRM}/lead-sources/`]: {
        status: 400,
        body: { detail: "A lead source with this code already exists." },
      },
    });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New lead source" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Website");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("A lead source with this code already exists."),
    );
    expect(screen.getByRole("dialog", { name: "New lead source" })).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });

  it("renames a source in place, trimmed", async () => {
    const user = userEvent.setup();
    show(undefined, { [`PATCH ${CRM}/lead-sources/1/`]: { body: source(1, "Web", "website") } });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Website" }));
    const input = screen.getByRole("textbox", { name: "Name" });
    await user.clear(input);
    await user.type(input, " Web {Enter}");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull());
    expect(sent).toEqual([["PATCH /lead-sources/1/", { name: "Web" }]]);
  });

  it("keeps a refused name open for another try, saying why", async () => {
    const user = userEvent.setup();
    show(undefined, { [`PATCH ${CRM}/lead-sources/1/`]: { status: 403, body: {} } });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Website" }));
    const input = screen.getByRole("textbox", { name: "Name" });
    await user.type(input, "s{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect((screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe(
      "Websites",
    );
  });

  it("deletes a source once confirmed", async () => {
    const user = userEvent.setup();
    show(undefined, { [`DELETE ${CRM}/lead-sources/1/`]: { status: 204 } });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Delete lead source Website" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete “Website”?" });
    expect(
      within(confirm).getByText(
        "Deals that point at this source lose it. The deals themselves are kept.",
      ),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sent).toEqual([["DELETE /lead-sources/1/", undefined]]);
    expect(success).toHaveBeenCalledWith("Lead source deleted");
  });

  it("keeps the confirmation open when the platform refuses the delete", async () => {
    const user = userEvent.setup();
    show(undefined, {
      [`DELETE ${CRM}/lead-sources/1/`]: { status: 400, body: { detail: "Try again later." } },
    });
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Delete lead source Website" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Try again later."));
    expect(screen.getByRole("alertdialog", { name: "Delete “Website”?" })).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });
});
