import { act, screen, within } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { HistoryTab } from "@/components/crm/history-tab";
import { crmApi } from "@/lib/crm/api";
import { formatDate, formatDateTime } from "@/lib/crm/format";
import type { HistoryEntry } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const DAY = 86_400_000;
const NOW = Date.now();
const at = (days: number) => new Date(NOW + days * DAY).toISOString();

const entry = (
  id: number,
  action: HistoryEntry["action"],
  actor: string | null,
  changes: HistoryEntry["changes"] = null,
  days = -1,
): HistoryEntry => ({ id, timestamp: at(days), action, actor_username: actor, changes });

// No member, pipeline or lead-source list is read: the route keeps ids it names nowhere (FR-044).
const show = (props: Parameters<typeof HistoryTab>[0], replies: Record<string, Reply>) =>
  renderWithProviders(<HistoryTab {...props} />, {
    path: "/platform/acme",
    params: { tenantKey: "acme" },
    replies,
  });

/** Each entry's text, newest first. */
const entries = () => screen.getAllByRole("listitem").map((item) => item.textContent);
/** A change's before and after, by the field's label. */
const change = (label: string) => {
  const [before, , after] = screen.getByText(label, { selector: "dt" }).nextElementSibling!
    .children;
  return [before.textContent, after.textContent];
};

/** From here on every read hangs, as a reload still on its way. */
function stallReads() {
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
  onTestFinished(() => spy.mockRestore());
}

describe("HistoryTab", () => {
  it("says when older changes aren't shown, once the route's 200 are all there (FR-044)", async () => {
    const many = Array.from({ length: 200 }, (_, i) => entry(200 - i, "access", "ann"));
    show({ kind: "person", id: "p-1" }, { [`GET ${CRM}/persons/p-1/history/`]: { body: many } });
    expect(
      await screen.findByText("Older changes aren’t shown: this lists the newest 200."),
    ).toBeDefined();
  });

  it("shows the spinner in a frame of its own while the history loads", () => {
    const { container } = show(
      { kind: "person", id: "p-1" },
      { [`GET ${CRM}/persons/p-1/history/`]: { pending: true } },
    );
    expect(screen.getByRole("status", { name: "Loading…" }).classList.contains("h-48")).toBe(true);
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("lists who did what, newest first, each change as the record shows it", async () => {
    show(
      { kind: "person", id: "p-1" },
      {
        [`GET ${CRM}/persons/p-1/history/`]: {
          body: [
            entry(
              3,
              "update",
              "ann",
              {
                lifecycle_stage: ["lead", "customer"],
                owner: ["None", "9"],
                organization: ["o-1", "o-gone"],
                job_title: ["Analyst", ""],
                nickname: ["Ada", "Countess"],
              },
              -2,
            ),
            entry(2, "access", "liam", null, -3),
            entry(1, "create", null, null, -4),
          ],
        },
        [`GET ${CRM}/organizations/o-1/`]: { body: { id: "o-1", name: "Alder Health" } },
        [`GET ${CRM}/organizations/o-gone/`]: { status: 404 },
      },
    );
    expect(await screen.findByText("Alder Health")).toBeDefined();
    expect(entries()).toEqual([
      expect.stringMatching(/^annchanged2 days ago/),
      "liamviewed this record3 days ago",
      "Systemcreated this record4 days ago",
    ]);
    expect(change("Lifecycle")).toEqual(["Lead", "Customer"]);
    expect(change("Owner")).toEqual(["Unassigned", "User #9"]);
    // A linked record by its name, or its id once it is gone.
    expect(change("Organization")).toEqual(["Alder Health", "o-gone"]);
    expect(change("Job title")).toEqual(["Analyst", "empty"]);
    // A column the CRM has no label for keeps the DM's name.
    expect(change("nickname")).toEqual(["Ada", "Countess"]);
    const time = screen.getAllByRole("listitem")[0].querySelector("time")!;
    expect(time.getAttribute("dateTime")).toBe(at(-2));
    expect(time.getAttribute("title")).toBe(formatDateTime(at(-2)));
  });

  it("reads a deal's codes, dates and times the way the deal shows them, and its ids as FR-043 names them", async () => {
    show(
      { kind: "deal", id: 12 },
      {
        [`GET ${CRM}/deals/12/history/`]: {
          body: [
            entry(5, "update", "ann", {
              stage: ["11", "12"],
              pipeline: ["1", "2"],
              source: ["None", "3"],
              status: ["open", "won"],
              owner: ["9", "42"],
              person: ["p-1", "p-1"],
              expected_close_date: ["2026-12-24", "2027-01-15"],
              closed_at: ["None", "2026-10-30 18:38:05.243985"],
              lead_value: ["1000.00", "1500.00"],
            }),
          ],
        },
        [`GET ${CRM}/persons/p-1/`]: { body: { id: "p-1", name: "Ada Lovelace" } },
      },
    );
    expect(await screen.findAllByText("Ada Lovelace")).toHaveLength(2);
    expect(change("Stage")).toEqual(["Stage #11", "Stage #12"]);
    expect(change("Pipeline")).toEqual(["Pipeline #1", "Pipeline #2"]);
    expect(change("Source")).toEqual(["empty", "Source #3"]);
    expect(change("Status")).toEqual(["Open", "Won"]);
    expect(change("Owner")).toEqual(["User #9", "User #42"]);
    expect(change("Expected close")).toEqual([formatDate("2026-12-24"), formatDate("2027-01-15")]);
    expect(change("Closed")).toEqual(["empty", formatDateTime("2026-10-30T18:38:05.243985Z")]);
    expect(change("Value")).toEqual(["1000.00", "1500.00"]);
  });

  it("reads an organization's history", async () => {
    show(
      { kind: "organization", id: "o-1" },
      { [`GET ${CRM}/organizations/o-1/history/`]: { body: [entry(1, "create", "ann")] } },
    );
    expect(await screen.findByText("created this record")).toBeDefined();
    expect(screen.queryByRole("term")).toBeNull();
  });

  it("says when there is no history yet", async () => {
    show({ kind: "person", id: "p-1" }, { [`GET ${CRM}/persons/p-1/history/`]: { body: [] } });
    expect(await screen.findByText("No history yet")).toBeDefined();
    expect(screen.getByText(/^Changes made through the CRM appear here/)).toBeDefined();
  });

  it("says why the history couldn't load, never that it is empty", async () => {
    show(
      { kind: "person", id: "p-1" },
      {
        [`GET ${CRM}/persons/p-1/history/`]: {
          status: 500,
          body: { detail: "Audit log offline." },
        },
      },
    );
    expect(await screen.findByText("Audit log offline.")).toBeDefined();
    expect(screen.getByText("Couldn’t load this")).toBeDefined();
    expect(screen.queryByText("No history yet")).toBeNull();
  });

  it("keeps the entries on screen, marked busy, while they reload", async () => {
    const { store } = show(
      { kind: "person", id: "p-1" },
      { [`GET ${CRM}/persons/p-1/history/`]: { body: [entry(1, "create", "ann")] } },
    );
    await screen.findByText("created this record");
    const history = screen.getByRole("list");
    expect(history.getAttribute("aria-busy")).toBe("false");
    stallReads();
    act(() => {
      store.dispatch(crmApi.util.invalidateTags([{ type: "History", id: "person-p-1" }]));
    });
    await vi.waitFor(() => expect(history.getAttribute("aria-busy")).toBe("true"));
    expect(within(history).getByText("created this record")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps the entries on screen when they fail to reload", async () => {
    const reply: Reply = { body: [entry(1, "create", "ann")] };
    const { store } = show(
      { kind: "person", id: "p-1" },
      { [`GET ${CRM}/persons/p-1/history/`]: reply },
    );
    await screen.findByText("created this record");
    Object.assign(reply, { status: 500, body: { detail: "Audit log offline." } });
    act(() => {
      store.dispatch(crmApi.util.invalidateTags([{ type: "History", id: "person-p-1" }]));
    });
    await vi.waitFor(() =>
      expect(
        Object.values(store.getState().crmApi.queries).some((q) => q?.status === "rejected"),
      ).toBe(true),
    );
    expect(screen.getByText("created this record")).toBeDefined();
    expect(screen.queryByText("Couldn’t load this")).toBeNull();
  });
});
