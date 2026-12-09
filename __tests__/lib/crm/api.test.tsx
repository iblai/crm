import { describe, expect, it, vi } from "vitest";
import { crmApi, errorMessage, errorStatus } from "@/lib/crm/api";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

vi.mock("@/lib/iblai/auth-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/iblai/auth-utils")>()),
  redirectToAuthSpa: vi.fn<() => void>(),
}));

// Whether a refusal came from a session that ended (lib/iblai/session-check.ts): it held, by default.
const check = vi.hoisted(() => ({
  signInIfSessionEnded: vi.fn<() => Promise<boolean>>(async () => false),
}));
vi.mock("@/lib/iblai/session-check", () => check);

/** A store on `path` (the platform `acme` by default) whose server answers only `replies`. */
const storeOn = (replies: Record<string, Reply> = {}, path = "/platform/acme/people") =>
  renderWithProviders(<></>, { path, params: { tenantKey: "acme" }, replies }).store;

const { endpoints } = crmApi;

describe("the CRM slice", () => {
  it("sends each write to its route and hands back the platform's answer", async () => {
    const store = storeOn({
      [`POST ${CRM}/persons/`]: { status: 201, body: { id: "p-1" } },
      [`POST ${CRM}/persons/p-1/invite/`]: { status: 201, body: { invitation_id: 4 } },
      [`POST ${CRM}/organizations/`]: { status: 201, body: { id: "o-1" } },
      [`POST ${CRM}/deals/`]: { status: 201, body: { id: 5 } },
      [`DELETE ${CRM}/favorites/3/`]: { status: 204 },
    });
    const sent = [
      store.dispatch(endpoints.createPerson.initiate({ name: "Ada" })),
      store.dispatch(endpoints.invitePerson.initiate({ id: "p-1" })),
      store.dispatch(endpoints.createOrganization.initiate({ name: "Acme" })),
      store.dispatch(endpoints.createDeal.initiate({ title: "Fleet" })),
      store.dispatch(endpoints.removeFavorite.initiate(3)),
    ];
    expect((await Promise.all(sent)).map((r) => r.data ?? null)).toEqual([
      { id: "p-1" },
      { invitation_id: 4 },
      { id: "o-1" },
      { id: 5 },
      null,
    ]);
  });

  it("reads organizations, an activity and members by the platform's parameters", async () => {
    const page = { count: 0, next_page: null, previous_page: null, results: [] };
    const store = storeOn({
      [`GET ${CRM}/organizations/?name=acme`]: { body: page },
      [`GET ${CRM}/activities/201/`]: { body: { id: 201 } },
      // No first-200 cap: a page of the platform's search (FR-043).
      [`GET ${CRM}/members/?query=da&page=2`]: { body: page },
      // A tag by id, wherever it sits in the list (FR-045).
      [`GET ${CRM}/tags/140/`]: { body: { id: 140 } },
    });
    const reads = [
      store.dispatch(endpoints.listOrganizations.initiate({ name: "acme" })),
      store.dispatch(endpoints.getActivity.initiate(201)),
      store.dispatch(endpoints.listMembers.initiate({ query: "da", page: 2 })),
      store.dispatch(endpoints.getTag.initiate(140)),
    ];
    expect((await Promise.all(reads)).map((r) => r.data)).toEqual([
      page,
      { id: 201 },
      page,
      { id: 140 },
    ]);
  });

  it("never sends a platform's token from a tab left on another platform's address", async () => {
    localStorage.setItem("current_tenant", JSON.stringify({ key: "other" }));
    // The slice sends the tab home to follow the session; jsdom logs that it can't navigate.
    const store = storeOn();
    const result = await store.dispatch(endpoints.getActivity.initiate(201));
    expect(result.error).toEqual({ status: "CUSTOM_ERROR", error: "" });
    expect(errorMessage(result.error, "Something went wrong")).toBe("Something went wrong");
  });

  it("signs the user in again when the session has expired", async () => {
    const store = storeOn({ [`GET ${CRM}/activities/201/`]: { status: 401 } });
    const result = await store.dispatch(endpoints.getActivity.initiate(201));
    expect(errorStatus(result.error)).toBe(401);
    await vi.waitFor(() =>
      expect(redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true),
    );
    expect(check.signInIfSessionEnded).not.toHaveBeenCalled();
  });

  it("holds a refusal until the session is known to hold, then keeps it", async () => {
    let answer = (_ended: boolean) => {};
    check.signInIfSessionEnded.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (answer = resolve)),
    );
    const store = storeOn({
      [`GET ${CRM}/activities/201/`]: { status: 403, body: { detail: "Invalid token." } },
    });
    let settled = false;
    const sent = store.dispatch(endpoints.getActivity.initiate(201));
    void sent.then(() => (settled = true));
    await vi.waitFor(() => expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    answer(false);
    const result = await sent;
    expect(errorStatus(result.error)).toBe(403);
    expect(errorMessage(result.error, "x")).toBe("Invalid token.");
    expect(redirectToAuthSpa).not.toHaveBeenCalled();
  });

  it("asks nothing of the session for any other failure", async () => {
    const store = storeOn({ [`GET ${CRM}/activities/201/`]: { status: 500 } });
    const result = await store.dispatch(endpoints.getActivity.initiate(201));
    expect(errorStatus(result.error)).toBe(500);
    expect(check.signInIfSessionEnded).not.toHaveBeenCalled();
  });
});
