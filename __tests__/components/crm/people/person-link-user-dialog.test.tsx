import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PersonLinkUserDialog } from "@/components/crm/people/person-link-user-dialog";
import type { Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const openChanged = vi.fn<(open: boolean) => void>();

/** Every write the dialog sends, as `METHOD /path/ body`, the CRM base cut off. */
const sent: string[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const body = await request.clone().text();
  if (body) sent.push(`${request.method} ${request.url.replace(CRM, "")} ${body}`);
  return answer(request);
});

const grace = (over: Partial<Person> = {}): Person => ({
  id: "p-1",
  platform: 1,
  name: "Grace Hopper",
  platform_user: null,
  active: true,
  tags: [],
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  ...over,
});
const LINK = `POST ${CRM}/persons/p-1/link-user/`;
const MEMBERS = {
  [`GET ${CRM}/members/`]: {
    body: {
      count: 1,
      next_page: null,
      previous_page: null,
      results: [{ id: 9, username: "dana", name: "Dana Okafor", email: null }],
    },
  },
};

const show = (link: Reply, person = grace()) =>
  renderWithProviders(<PersonLinkUserDialog open onOpenChange={openChanged} person={person} />, {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme" },
    replies: { ...MEMBERS, [LINK]: link },
  });

const submit = () => screen.getByRole("button", { name: "Link user" });
const manual = () => screen.getByLabelText("…or enter a user id") as HTMLInputElement;

async function pickDana(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("combobox", { name: "Member" }));
  await user.click(await screen.findByRole("option", { name: /^Dana Okafor/ }));
}

beforeEach(() => {
  sent.length = 0;
});

// A closing dialog's animation frame can outlive the last cleanup; let it run before jsdom closes.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe("PersonLinkUserDialog", () => {
  it("links the person to a member found by search", async () => {
    const user = userEvent.setup();
    show({ body: grace({ platform_user: 9, active: false }) });
    expect(screen.getByRole("dialog", { name: "Link to a platform user" })).toBeDefined();
    expect(screen.getByRole("combobox", { name: "Member" }).textContent).toBe("Choose a member…");
    expect(submit().hasAttribute("disabled")).toBe(true);

    await pickDana(user);
    expect(screen.getByRole("combobox", { name: "Member" }).textContent).toBe("User #9");
    await user.click(submit());
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith("Grace Hopper is now linked to user #9"),
    );
    expect(sent).toEqual(['POST /persons/p-1/link-user/ {"user_id":9}']);
    expect(openChanged).toHaveBeenCalledWith(false);
  });

  it("takes a typed user id over the member picked, and a pick over the typed id", async () => {
    const user = userEvent.setup();
    show({ body: grace({ platform_user: 4821 }) });
    await pickDana(user);
    await user.type(manual(), "48a21");
    expect(manual().value).toBe("4821");
    await pickDana(user);
    expect(manual().value).toBe("");
    await user.type(manual(), "4821");
    await user.click(submit());
    await waitFor(() => expect(sent).toEqual(['POST /persons/p-1/link-user/ {"user_id":4821}']));
  });

  it("starts on the user the person is linked to, saying so, and sends nothing to link them again (ppl-26)", async () => {
    const user = userEvent.setup();
    show({ pending: true }, grace({ platform_user: 42 }));
    expect(screen.getByRole("combobox", { name: "Member" }).textContent).toBe("User #42");
    expect(screen.getByRole("status").textContent).toBe(
      "Grace Hopper is already linked to this member.",
    );
    expect(submit().hasAttribute("disabled")).toBe(true);
    await user.type(manual(), "42{Enter}");
    expect(sent).toEqual([]);
    await user.clear(manual());
    await user.type(manual(), "9");
    expect(screen.queryByRole("status")).toBeNull();
    expect(submit().hasAttribute("disabled")).toBe(false);
  });

  it.each([
    [
      "the platform keeps the person's other user",
      { body: grace({ platform_user: 5 }) },
      "This person is already linked to another user.",
    ],
    [
      "the user is no member of the platform",
      { status: 403, body: { detail: "No UserPlatformLink for this user." } },
      "Not a member of this platform yet — invite them instead.",
    ],
    ["the link fails otherwise", { status: 400 }, "Could not link this person"],
  ])("says so, and stays open, when %s", async (_, link, message) => {
    const user = userEvent.setup();
    show(link as Reply);
    await user.type(manual(), "9");
    await user.click(submit());
    await waitFor(() => expect(failure).toHaveBeenCalledWith(message));
    expect(openChanged).not.toHaveBeenCalledWith(false);
    expect(success).not.toHaveBeenCalled();
  });
});
