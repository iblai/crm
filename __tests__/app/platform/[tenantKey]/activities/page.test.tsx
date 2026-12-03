import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { use } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ActivitiesPage from "@/app/platform/[tenantKey]/activities/page";
import { sectionParams, type Range, type Section } from "@/lib/crm/activities";
import type { Activity, ActivityType } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../../utils/render";

const dialog = vi.hoisted(() => ({ loading: null as Promise<void> | null }));

// The dialog has its own tests; here it only says what it opened on.
vi.mock("@/components/crm/activities/activity-dialog", () => ({
  ActivityDialog: ({
    open,
    activity,
    onOpenChange,
  }: {
    open: boolean;
    activity?: Activity;
    onOpenChange: (open: boolean) => void;
  }) => {
    if (dialog.loading) use(dialog.loading);
    return open ? (
      <dialog open aria-label={activity ? `Edit ${activity.title}` : "New activity"}>
        <button type="button" onClick={() => onOpenChange(false)}>
          Close
        </button>
      </dialog>
    ) : null;
  },
}));

const success = vi.spyOn(toast, "success");

/** Each write sent, by `"METHOD url"`. */
const sent = new Set<string>();
const answer = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const request = new Request(input, init);
  if (request.method !== "GET") sent.add(`${request.method} ${request.url}`);
  return answer(request);
});

// Wednesday 2026-12-02 15:00 UTC: the sections' bounds are this day's, in the browser's zone.
const NOW = new Date("2026-12-02T15:00:00Z");
const at = (days: number, hour = 12) => {
  const date = new Date(NOW);
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const activity = (id: number, title: string, more: Partial<Activity> = {}): Activity => ({
  id,
  platform: 1,
  title,
  type: "call",
  schedule_from: null,
  is_done: false,
  done_at: null,
  owner: 42,
  reminder_sent: false,
  created_at: at(-30),
  updated_at: at(-30),
  ...more,
});
const late = activity(1, "Send the revised proposal", { type: "email", schedule_from: at(-2) });
const today = activity(2, "Contract walkthrough", { type: "meeting", schedule_from: at(0) });
const soon = activity(3, "Supplier workshop", { type: "meeting", schedule_from: at(5) });
const finished = activity(5, "Kick-off call", { is_done: true, done_at: at(-20) });

const page = (results: Activity[], more: object = {}): Reply => ({
  body: { count: results.length, next_page: null, previous_page: null, results, ...more },
});

/** A section's own request, as the page asks it (lib/crm/activities.ts has its own tests). */
const ask = (
  section: Section,
  { range, owner = 42, type }: { range?: Range; owner?: number | null; type?: ActivityType } = {},
  at = 1,
) => {
  const params = sectionParams(section, { range, owner: owner ?? undefined, type }, NOW)!;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, page: at, page_size: 50 }))
    if (value !== undefined) query.set(key, String(value));
  return `GET ${CRM}/activities/?${query}`;
};
/** The user's three open sections, answered by `overdue`, `today` and `upcoming`. */
const open = (
  replies: Partial<Record<"overdue" | "today" | "upcoming", Reply>>,
  filters: Parameters<typeof ask>[1] = {},
): Record<string, Reply> => ({
  [ask("overdue", filters)]: replies.overdue ?? page([]),
  [ask("today", filters)]: replies.today ?? page([]),
  [ask("upcoming", filters)]: replies.upcoming ?? page([]),
});

const show = (replies: Record<string, Reply>, search = "") =>
  renderWithProviders(<ActivitiesPage />, {
    path: "/platform/acme/activities",
    params: { tenantKey: "acme" },
    search,
    replies,
  });

const section = (name: RegExp) => screen.getByRole("heading", { name }).closest("section")!;
const rowOf = (title: string) => screen.getByText(title).closest("li")!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  dialog.loading = null;
  sent.clear();
  localStorage.setItem("userData", JSON.stringify({ user_id: 42, user_nicename: "dana" }));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ActivitiesPage", () => {
  it("shows the header over the spinner alone until the page can render", async () => {
    let done = () => {};
    dialog.loading = new Promise<void>((resolve) => (done = resolve));
    await act(async () => {
      show(open({ overdue: { pending: true } }));
    });
    expect(screen.getByRole("heading", { name: "Activities" })).toBeDefined();
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Mine" })).toBeNull();
    await act(async () => done());
    expect(screen.getByRole("button", { name: "Mine" })).toBeDefined();
  });

  it("waits on the spinner alone until every section has answered", async () => {
    show(open({ upcoming: { pending: true } }));
    expect(screen.getByRole("status", { name: "Loading…" })).toBeDefined();
    expect(screen.getByRole("button", { name: "New activity" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Mine" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Open" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("combobox", { name: "Activity type" })).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Date range" })).toBeDefined();
    // Two sections are in: still nothing but the spinner.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("lists the user's open work in Overdue, Today and Upcoming, each counted by the platform", async () => {
    show(
      open({
        overdue: page([late], { count: 3 }),
        today: page([today]),
        upcoming: page([soon]),
      }),
    );
    expect(await screen.findByText(late.title)).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
    // The header sums the sections' own counts.
    expect(within(screen.getByRole("heading", { level: 1 })).getByText("5")).toBeDefined();
    expect(within(section(/^Overdue/)).getByText(late.title)).toBeDefined();
    expect(within(section(/^Overdue/)).getByText("3")).toBeDefined();
    expect(within(section(/^Today/)).getByText(today.title)).toBeDefined();
    expect(within(section(/^Upcoming/)).getByText(soon.title)).toBeDefined();
    // No Unscheduled section: undated work lives on its records' timelines.
    expect(screen.queryByRole("heading", { name: /^Unscheduled/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Done\s*\d/ })).toBeNull();
  });

  it("hides a section with nothing in it", async () => {
    show(open({ today: page([today]) }));
    await screen.findByText(today.title);
    expect(screen.queryByRole("heading", { name: /^Overdue/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: /^Upcoming/ })).toBeNull();
  });

  it("opens the composer empty from New activity, and on the activity from its row", async () => {
    const user = userEvent.setup();
    show(open({ today: page([today]) }));
    await user.click(screen.getByRole("button", { name: "New activity" }));
    await user.click(
      within(screen.getByRole("dialog", { name: "New activity" })).getByText("Close"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    await screen.findByText(today.title);
    await user.click(within(rowOf(today.title)).getByRole("button", { name: "Edit" }));
    await user.click(
      within(screen.getByRole("dialog", { name: `Edit ${today.title}` })).getByText("Close"),
    );
    await user.click(screen.getByRole("button", { name: "New activity" }));
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeDefined();
  });

  it("opens the composer once from ?new=1, dropping it from the address", () => {
    show(open({ overdue: { pending: true } }), "new=1");
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeDefined();
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/platform/acme/activities");
  });

  it("says Mine can't list without knowing the user, until Everyone is chosen", async () => {
    const user = userEvent.setup();
    localStorage.removeItem("userData");
    show(open({ overdue: page([late]) }, { owner: null }));
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(
      screen.getByText(
        "This session doesn’t say who you are, so Mine can’t list your activities. Choose Everyone, or sign in again.",
      ),
    ).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Everyone" }));
    expect(await screen.findByText(late.title)).toBeDefined();
  });

  it("opens on Everyone from Home's View all, as Up next is (dash-08)", async () => {
    show(open({ overdue: page([late]) }, { owner: null }), "scope=everyone");
    expect(await screen.findByText(late.title)).toBeDefined();
    expect(screen.getByRole("button", { name: "Everyone" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("says nothing is scheduled, in Mine's words and in Everyone's, and offers a new one", async () => {
    const user = userEvent.setup();
    show({ ...open({}), ...open({}, { owner: null }) });
    expect(await screen.findByText("Nothing scheduled here")).toBeDefined();
    expect(screen.getByText(/^Nothing of yours matches these filters\./)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Everyone" }));
    expect(await screen.findByText(/^Nothing matches these filters\./)).toBeDefined();
    const [, first] = screen.getAllByRole("button", { name: "New activity" });
    await user.click(first);
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeDefined();
  });

  it("says why the activities couldn't load", async () => {
    show(open({ today: { status: 500, body: { detail: "The CRM is down for maintenance." } } }));
    expect(await screen.findByText("Couldn’t load this")).toBeDefined();
    expect(screen.getByText("The CRM is down for maintenance.")).toBeDefined();
  });

  it("pages a section through its own count, keeping the rows marked busy, a small spinner by the filters", async () => {
    const user = userEvent.setup();
    const { container } = show({
      ...open({ overdue: page([late], { count: 51, next_page: 2 }) }),
      [ask("overdue", {}, 2)]: page([today], { count: 51, previous_page: 1 }),
      ...open({ overdue: { pending: true } }, { owner: null }),
    });
    const overdue = await screen.findByText(late.title);
    const region = overdue.closest("[aria-busy]");
    expect(region?.getAttribute("aria-busy")).toBe("false");
    expect(container.querySelector(".animate-spin")).toBeNull();
    expect(within(section(/^Overdue/)).getByText("1–50 of 51 activities")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText(today.title)).toBeDefined();
    expect(screen.getByText("51–51 of 51 activities")).toBeDefined();

    // Everyone starts each section over on its first page, the old rows kept meanwhile.
    await user.click(screen.getByRole("button", { name: "Everyone" }));
    expect(region?.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText(today.title)).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelectorAll(".animate-spin")).toHaveLength(1);
  });

  it("keeps the scope and the status chosen when their pressed button is clicked again", async () => {
    const user = userEvent.setup();
    show(open({ overdue: page([late]) }));
    await screen.findByText(late.title);
    await user.click(screen.getByRole("button", { name: "Mine" }));
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("button", { name: "Mine" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Open" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(late.title)).toBeDefined();
  });

  it("asks every section for the type picked", async () => {
    const user = userEvent.setup();
    show({
      ...open({ overdue: page([late]), today: page([today]) }),
      ...open({ today: page([today]) }, { type: "meeting" }),
    });
    await screen.findByText(late.title);
    await user.click(screen.getByRole("combobox", { name: "Activity type" }));
    await user.click(await screen.findByRole("option", { name: "Meeting" }));
    await waitFor(() => expect(screen.queryByText(late.title)).toBeNull());
    expect(screen.getByText(today.title)).toBeDefined();
  });

  it("is the Overdue section alone under the Overdue range, Done and all", async () => {
    const user = userEvent.setup();
    show({
      ...open({ overdue: page([late]), upcoming: page([soon]) }),
      [ask("overdue", { range: "overdue" })]: page([late]),
    });
    await screen.findByText(soon.title);
    await user.click(screen.getByRole("combobox", { name: "Date range" }));
    await user.click(await screen.findByRole("option", { name: "Overdue" }));
    await waitFor(() => expect(screen.queryByText(soon.title)).toBeNull());
    expect(screen.getByText(late.title)).toBeDefined();
    // Done has no overdue: nothing is asked, and nothing is shown.
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Nothing scheduled here")).toBeDefined();
  });

  it("opens Done on its own, and folds it under All until asked", async () => {
    const user = userEvent.setup();
    show({
      ...open({ overdue: page([late]) }),
      [ask("done")]: page([finished]),
    });
    await screen.findByText(late.title);

    await user.click(screen.getByRole("button", { name: "Done" }));
    const fold = await screen.findByRole("button", { name: /^Done\s*1$/ });
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(finished.title)).toBeDefined();
    expect(screen.queryByText(late.title)).toBeNull();
    await user.click(fold);
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(finished.title)).toBeNull();

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(await screen.findByText(late.title)).toBeDefined();
    const folded = screen.getByRole("button", { name: /^Done\s*1$/ });
    expect(folded.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(finished.title)).toBeNull();
    await user.click(folded);
    await user.click(within(rowOf(finished.title)).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("dialog", { name: `Edit ${finished.title}` })).toBeDefined();
  });

  it("marks a row done, and deletes it once confirmed", async () => {
    const user = userEvent.setup();
    show({
      ...open({ overdue: page([late]) }),
      [`POST ${CRM}/activities/1/done/`]: { body: { ...late, is_done: true } },
      [`DELETE ${CRM}/activities/1/`]: { status: 204 },
    });
    await screen.findByText(late.title);
    await user.click(within(rowOf(late.title)).getByRole("button", { name: "Mark as done" }));
    await waitFor(() => expect(sent.has(`POST ${CRM}/activities/1/done/`)).toBe(true));

    await user.click(within(rowOf(late.title)).getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete this activity?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Activity deleted"));
    expect(sent.has(`DELETE ${CRM}/activities/1/`)).toBe(true);
  });
});
