import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonMergeDialog } from "@/components/crm/people/person-merge-dialog";
import type { Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** The writes the dialog sends, as `METHOD /path/ body`, the CRM base cut off. */
const sent: string[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method !== "GET") {
    sent.push(`${request.method} ${request.url.replace(CRM, "")} ${await request.clone().text()}`);
  }
  return answer(request);
});

const T = "2026-11-02T10:00:00Z";
const person = (id: string, name: string, primary_email?: string): Person => ({
  id,
  platform: 1,
  name,
  primary_email,
  platform_user: null,
  active: true,
  tags: [],
  created_at: T,
  updated_at: T,
});
const GRACE = person("p-1", "Grace Hopper", "grace@navy.example");
const TWIN = { ...person("p-2", "Grace B. Hopper", "gbh@navy.example"), organization_name: "Navy" };
const INITIAL = person("p-3", "G. Hopper");

const PEOPLE = `GET ${CRM}/persons/?active=true&page_size=50`;
const search = (q: string) => `GET ${CRM}/persons/?active=true&search=${q}&page_size=50`;
const MERGE = `POST ${CRM}/persons/merge/`;
const page = (results: Person[]): Reply => ({
  body: { count: results.length, next_page: null, previous_page: null, results },
});

const onOpenChange = vi.fn<(open: boolean) => void>();
const dialog = (open = true) => (
  <PersonMergeDialog open={open} onOpenChange={onOpenChange} person={GRACE} />
);
const show = (replies: Record<string, Reply>) =>
  renderWithProviders(dialog(), {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme", id: "p-1" },
    replies,
  });

/** The box the candidates sit in, the dialog's one region that can be busy. */
const box = () => screen.getByRole("dialog").querySelector<HTMLElement>("[aria-busy]")!;
const pick = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^Merge ${name}`) });

beforeEach(() => {
  sent.length = 0;
});

describe("PersonMergeDialog", () => {
  it("shows the spinner at the list's full height while the people load", async () => {
    show({ [PEOPLE]: { pending: true } });
    const merge = await screen.findByRole("dialog", { name: "Merge duplicates into Grace Hopper" });
    const spinner = within(merge).getByRole("status", { name: "Loading…" });
    expect(spinner.parentElement).toBe(box());
    expect(box().classList.contains("h-72")).toBe(true);
    // Not busy: the spinner says it is loading.
    expect(box().getAttribute("aria-busy")).toBe("false");
    expect(merge.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("offers everyone else on the platform, each with its email, organization and created date (ppl-29)", async () => {
    show({ [PEOPLE]: page([GRACE, TWIN, INITIAL]) });
    expect(await screen.findByText("Grace B. Hopper")).toBeDefined();
    expect(screen.getByText("gbh@navy.example · Navy · Created Nov 2, 2026")).toBeDefined();
    expect(screen.getByText("Created Nov 2, 2026")).toBeDefined();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.queryByRole("checkbox", { name: /^Merge Grace Hopper/ })).toBeNull();
    expect(box().classList.contains("h-72")).toBe(false);
    expect(screen.getByRole("button", { name: "Merge records" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("says when there is no one else to merge", async () => {
    show({ [PEOPLE]: page([GRACE]) });
    expect(await screen.findByText("There is no one else to merge yet.")).toBeDefined();
  });

  it("keeps the last list, marked busy, while a search is on its way", async () => {
    const user = userEvent.setup();
    show({ [PEOPLE]: page([GRACE, TWIN, INITIAL]), [search("twin")]: { pending: true } });
    await screen.findByText("Grace B. Hopper");
    await user.type(screen.getByRole("textbox", { name: "Search people to merge" }), "twin");
    await waitFor(() => expect(box().getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByText("G. Hopper")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("finds people by a search, saying when no one matches", async () => {
    const user = userEvent.setup();
    show({
      [PEOPLE]: page([GRACE, TWIN, INITIAL]),
      [search("gbh")]: page([TWIN]),
      [search("nobody")]: page([]),
    });
    await screen.findByText("G. Hopper");
    const query = screen.getByRole("textbox", { name: "Search people to merge" });
    await user.type(query, " gbh ");
    await waitFor(() => expect(screen.queryByText("G. Hopper")).toBeNull());
    expect(screen.getByText("Grace B. Hopper")).toBeDefined();
    await user.clear(query);
    await user.type(query, "nobody");
    expect(await screen.findByText("No matching people.")).toBeDefined();
  });

  it("merges the picked duplicates once confirmed, then closes", async () => {
    const user = userEvent.setup();
    show({
      [PEOPLE]: page([GRACE, TWIN, INITIAL]),
      [MERGE]: { body: { primary_id: "p-1", merged_ids: ["p-2", "p-3"] } },
    });
    await screen.findByText("G. Hopper");
    await user.click(pick("G. Hopper"));
    await user.click(pick("Grace B. Hopper"));
    await user.click(pick("G. Hopper"));
    await user.click(pick("G. Hopper"));
    await user.click(screen.getByRole("button", { name: "Merge 2 records" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Merge these records?" });
    expect(
      within(confirm).getByText(
        "2 duplicates will be folded into Grace Hopper and marked inactive. This cannot be undone.",
      ),
    ).toBeDefined();
    await user.click(within(confirm).getByRole("button", { name: "Merge duplicates" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Merged 2 records into Grace Hopper"));
    expect(sent).toEqual([
      'POST /persons/merge/ {"primary_id":"p-1","duplicate_ids":["p-2","p-3"]}',
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("says why the platform refused a merge, keeping the choice to try again", async () => {
    const user = userEvent.setup();
    show({
      [PEOPLE]: page([GRACE, TWIN]),
      [MERGE]: { status: 400, body: { detail: "A linked user can’t be merged away." } },
    });
    await user.click(await screen.findByRole("checkbox", { name: /^Merge Grace B\. Hopper/ }));
    await user.click(screen.getByRole("button", { name: "Merge 1 record" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Merge these records?" });
    await user.click(within(confirm).getByRole("button", { name: "Merge duplicates" }));
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("A linked user can’t be merged away."),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Merge 1 record" })).toBeDefined();
  });

  it("falls back to its own words when a refusal carries none", async () => {
    const user = userEvent.setup();
    show({ [PEOPLE]: page([GRACE, TWIN]), [MERGE]: { status: 400 } });
    await user.click(await screen.findByRole("checkbox", { name: /^Merge Grace B\. Hopper/ }));
    await user.click(screen.getByRole("button", { name: "Merge 1 record" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Merge these records?" });
    await user.click(within(confirm).getByRole("button", { name: "Merge duplicates" }));
    await waitFor(() => expect(failure).toHaveBeenCalledWith("Could not merge these people"));
  });

  it("starts afresh each time it opens, and asks nothing while closed", async () => {
    const user = userEvent.setup();
    const { rerender } = show({ [PEOPLE]: page([GRACE, TWIN]), [search("x")]: page([TWIN]) });
    await user.click(await screen.findByRole("checkbox", { name: /^Merge Grace B\. Hopper/ }));
    await user.type(screen.getByRole("textbox", { name: "Search people to merge" }), "x");
    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(dialog(true));
    const query = await screen.findByRole("textbox", { name: "Search people to merge" });
    expect((query as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("button", { name: "Merge records" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("closes on Cancel", async () => {
    const user = userEvent.setup();
    show({ [PEOPLE]: page([GRACE]) });
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it("says the candidates couldn't load, never that there is no one else", async () => {
    show({ [PEOPLE]: { status: 500, body: { detail: "People offline." } } });
    expect(await screen.findByText("People offline.")).toBeDefined();
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(screen.queryByText("There is no one else to merge yet.")).toBeNull();
  });
});
