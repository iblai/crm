import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ActivityDialog,
  fromLocalInput,
  toLocalInput,
} from "@/components/crm/activities/activity-dialog";
import type { Activity } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

// cmdk, under the record pickers, scrolls its options into view; jsdom can't.
Element.prototype.scrollIntoView = vi.fn<() => void>();

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const openChange = vi.fn<(open: boolean) => void>();
const saved = vi.fn<(activity: Activity) => void>();

/** The JSON each write sent, as `METHOD /path/ body`; the render helper's `fetch` still answers. */
const sent: string[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method !== "GET")
    sent.push(`${request.method} ${request.url.replace(CRM, "")} ${await request.clone().text()}`);
  return answer(request);
});

const AT = "2026-11-01T10:00:00Z";
const ADA = { id: "p-1", name: "Ada Lovelace", organization: null };
const FLEET = { id: 12, title: "Fleet renewal", person: "p-1", organization: null };
const ELSEWHERE = { id: 13, title: "Harbour pilot", person: "p-9", organization: null };
const SEARCH = (q: string, body: object) => ({
  [`GET ${CRM}/search/?q=${q}&limit=10`]: {
    body: { q, persons: [], organizations: [], deals: [], ...body },
  },
});
const call: Activity = {
  id: 201,
  platform: 1,
  title: "Pricing call",
  type: "call",
  schedule_from: "2099-01-05T10:00:00Z",
  schedule_to: "2099-01-05T11:00:00Z",
  is_done: false,
  done_at: null,
  person: "p-1",
  deal: 12,
  owner: 7,
  reminder_sent: false,
  created_at: AT,
  updated_at: AT,
};

const show = (
  props: Partial<Parameters<typeof ActivityDialog>[0]> = {},
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(
    <ActivityDialog open onOpenChange={openChange} onSaved={saved} {...props} />,
    {
      path: "/platform/acme/activities",
      params: { tenantKey: "acme" },
      replies: {
        [`GET ${CRM}/persons/p-1/`]: { body: ADA },
        [`GET ${CRM}/deals/12/`]: { body: FLEET },
        [`GET ${CRM}/deals/13/`]: { body: ELSEWHERE },
        ...replies,
      },
    },
  );

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
  sent.length = 0;
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

const title = () => screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
const create = () => screen.getByRole("button", { name: "Create activity" });
/** Picks from a search picker by typing, as the user does. */
async function pick(button: string, query: string, option: RegExp) {
  await user.click(screen.getByRole("button", { name: button }));
  await user.click(screen.getByPlaceholderText("Type to search…"));
  await user.paste(query);
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("ActivityDialog", () => {
  it("opens on a fresh task, the title focused, owned by the user", async () => {
    show();
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(title()));
    expect(screen.getByRole("combobox", { name: "Activity type" }).textContent).toContain("Task");
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toBe("Ann Lee (me)");
    expect(title().maxLength).toBe(255);
  });

  it("says what is missing, and sends nothing", async () => {
    show();
    await user.click(create());
    expect(screen.getByText("A title is required.")).toBeDefined();
    expect(
      screen.getByText("Attach the activity to a person, an organization or a deal."),
    ).toBeDefined();
    expect(sent).toEqual([]);
  });

  it("logs a note done, whatever Already done says", async () => {
    show({ defaultPerson: "p-1" }, { [`POST ${CRM}/activities/`]: { status: 201, body: call } });
    await user.click(screen.getByRole("combobox", { name: "Activity type" }));
    await user.click(await screen.findByRole("option", { name: "Note" }));
    const done = screen.getByRole("checkbox", { name: "Already done" });
    expect(done.getAttribute("aria-checked")).toBe("true");
    expect(done.hasAttribute("disabled") || done.getAttribute("aria-disabled") === "true").toBe(
      true,
    );
    await user.type(title(), "Met at the fair");
    await user.click(create());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.parse(sent[0].split(" ").slice(2).join(" "))).toMatchObject({
      type: "note",
      is_done: true,
    });
  });

  it("refuses an end before the start, in place, sending nothing", async () => {
    show({ defaultPerson: "p-1" });
    await user.type(title(), "Workshop");
    fireEvent.change(screen.getByLabelText("Starts"), { target: { value: "2099-01-05T10:00" } });
    fireEvent.change(screen.getByLabelText("Ends"), { target: { value: "2099-01-05T09:00" } });
    expect(screen.getByText("Ends can’t come before Starts.")).toBeDefined();
    expect(screen.getByLabelText("Ends").getAttribute("aria-invalid")).toBe("true");
    await user.click(create());
    expect(sent).toEqual([]);
  });

  it("finds the deal by search, refusing one that belongs to another person", async () => {
    show(
      { defaultPerson: "p-1" },
      {
        ...SEARCH("Harbour", { deals: [ELSEWHERE] }),
        ...SEARCH("Fleet", { deals: [FLEET] }),
        [`POST ${CRM}/activities/`]: { status: 201, body: call },
      },
    );
    await user.type(title(), "Pricing call");
    await pick("No deal", "Harbour", /Harbour pilot/);
    expect(await screen.findByText("This deal belongs to another person.")).toBeDefined();
    await user.click(create());
    expect(sent).toEqual([]);

    await pick("Harbour pilot", "Fleet", /Fleet renewal/);
    await waitFor(() =>
      expect(screen.queryByText("This deal belongs to another person.")).toBeNull(),
    );
    await user.dblClick(create());
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity created"));
    // Two clicks, one activity.
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0].split(" ").slice(2).join(" "))).toMatchObject({
      title: "Pricing call",
      type: "task",
      person: "p-1",
      deal: 12,
      owner: 7,
      is_done: false,
    });
    expect(saved).toHaveBeenCalledWith(call);
    expect(openChange).toHaveBeenCalledWith(false);
  });

  it("edits an activity in place, keeping its times", async () => {
    show({ activity: call }, { [`PATCH ${CRM}/activities/201/`]: { body: call } });
    expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeDefined();
    expect(title().value).toBe("Pricing call");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity updated"));
    expect(sent[0]).toContain("PATCH /activities/201/");
    expect(JSON.parse(sent[0].split(" ").slice(2).join(" "))).toMatchObject({
      schedule_from: "2099-01-05T10:00:00.000Z",
      schedule_to: "2099-01-05T11:00:00.000Z",
    });
  });

  it("keeps the form when the platform refuses, saying why", async () => {
    show(
      { defaultPerson: "p-1" },
      { [`POST ${CRM}/activities/`]: { status: 403, body: { detail: "No." } } },
    );
    await user.type(title(), "Call");
    await user.click(create());
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(title().value).toBe("Call");
    expect(openChange).not.toHaveBeenCalledWith(false);
  });

  it("sends each field it holds: owner, person, organization, place, details, reminder, done", async () => {
    const DANA = { id: 9, username: "dana", name: "Dana Okafor", email: null };
    const ACME = { id: "o-1", name: "Acme Corp" };
    show(
      {},
      {
        [`GET ${CRM}/members/`]: {
          body: { count: 1, next_page: null, previous_page: null, results: [DANA] },
        },
        ...SEARCH("Ada", { persons: [ADA] }),
        ...SEARCH("Acme", { organizations: [ACME] }),
        [`GET ${CRM}/organizations/o-1/`]: { body: ACME },
        [`POST ${CRM}/activities/`]: { status: 201, body: call },
      },
    );
    await user.type(title(), "Site visit");
    await user.click(screen.getByRole("combobox", { name: "Owner" }));
    await user.click(await screen.findByRole("option", { name: /^Dana Okafor/ }));
    await pick("No person", "Ada", /Ada Lovelace/);
    await pick("No organization", "Acme", /Acme Corp/);
    fireEvent.change(screen.getByLabelText("Starts"), { target: { value: "2099-01-05T10:00" } });
    await user.type(screen.getByLabelText("Location / link"), "Harbour office");
    await user.type(screen.getByLabelText("Details"), "Bring the contract");
    await user.click(screen.getByRole("switch", { name: "Remind the owner" }));
    await user.click(screen.getByRole("checkbox", { name: "Already done" }));
    await user.click(create());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.parse(sent[0].split(" ").slice(2).join(" "))).toMatchObject({
      title: "Site visit",
      owner: 9,
      person: "p-1",
      organization: "o-1",
      location: "Harbour office",
      comment: "Bring the contract",
      reminder_at: fromLocalInput("2099-01-05T10:00"),
      is_done: true,
    });
  });

  it("closes on Cancel without sending", async () => {
    show({ defaultPerson: "p-1" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(openChange).toHaveBeenCalledWith(false);
    expect(sent).toEqual([]);
  });

  it("turns a datetime-local value into an instant and back, refusing nonsense", () => {
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("not a date")).toBeNull();
    expect(toLocalInput(fromLocalInput("2099-01-05T10:00"))).toBe("2099-01-05T10:00");
    expect(toLocalInput(null)).toBe("");
    expect(toLocalInput("nope")).toBe("");
  });
});
