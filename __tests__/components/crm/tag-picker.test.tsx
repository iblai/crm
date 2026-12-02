import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TagPicker } from "@/components/crm/tag-picker";
import { TAG_PALETTE } from "@/components/crm/tags/tag-color-picker";
import type { Tag } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const attach = vi.fn<(id: number) => Promise<unknown> | void>();
const detach = vi.fn<(id: number) => Promise<unknown> | void>();

/** The JSON each write sent, by `"METHOD url"`; the render helper's `fetch` still answers. */
const sent = new Map<string, unknown>();
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.body) sent.set(`${request.method} ${request.url}`, await request.clone().json());
  return answer(request);
});

const tag = (id: number, name: string, color = "#059669"): Tag & { color: string } => ({
  id,
  platform: 1,
  name,
  color,
  created_at: "2026-11-01T09:00:00Z",
  updated_at: "2026-11-01T09:00:00Z",
});
const PRIORITY = tag(2, "Priority", "#dc2626");
const RENEWAL = tag(5, "Renewal");
// The 140th tag: beyond the first page of a hundred, found only by the platform's search.
const VIP = tag(140, "VIP", "#7c3aed");

const TAGS = `GET ${CRM}/tags/?page_size=100`;
const page = (results: Tag[], count = results.length): Reply => ({
  body: { count, next_page: null, previous_page: null, results },
});

const show = (ui: ReactElement, replies: Record<string, Reply> = {}) =>
  renderWithProviders(ui, {
    path: "/platform/acme/people/p-1",
    params: { tenantKey: "acme" },
    replies,
  });

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
  sent.clear();
});

const options = () => screen.getAllByRole("option").map((option) => option.textContent);

/** Types a search in one event: the picker asks the platform once typing pauses. */
async function search(input: HTMLElement, text: string) {
  await user.clear(input);
  await user.click(input);
  await user.paste(text);
}

describe("TagPicker", () => {
  const picker = (tags = [PRIORITY], replies: Record<string, Reply> = {}) =>
    show(<TagPicker tags={tags} onAttach={attach} onDetach={detach} />, replies);

  it("shows the record's tags, and a chip's × detaches without asking", async () => {
    picker([PRIORITY, RENEWAL]);
    await user.click(screen.getByRole("button", { name: "Remove tag Renewal" }));
    expect(detach).toHaveBeenCalledWith(5);
    expect(attach).not.toHaveBeenCalled();
  });

  it("opens on the platform's first page, the record's own tags ticked", async () => {
    picker([PRIORITY], { [TAGS]: page([PRIORITY, RENEWAL], 140) });
    await user.click(screen.getByRole("button", { name: "Add" }));
    await screen.findByRole("option", { name: "Renewal" });
    expect(options()).toEqual(["Priority", "Renewal"]);
    const priority = screen.getByRole("option", { name: "Priority" });
    expect(priority.querySelector(".lucide-check")).not.toBeNull();
    await user.click(priority);
    expect(detach).toHaveBeenCalledWith(2);
  });

  it("finds a tag beyond the first hundred through the platform's search, and attaches it", async () => {
    picker([], {
      [TAGS]: page([PRIORITY, RENEWAL], 140),
      [`${TAGS}&search=vip`]: page([VIP]),
    });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await search(await screen.findByPlaceholderText("Find or create a tag…"), "vip");
    await screen.findByRole("option", { name: "VIP" });
    // An exact name, in any case, is no new tag.
    expect(options()).toEqual(["VIP"]);
    await user.click(screen.getByRole("option", { name: "VIP" }));
    expect(attach).toHaveBeenCalledWith(140);
  });

  it("offers to create a name no tag has, in the next palette colour, and attaches it", async () => {
    attach.mockResolvedValueOnce(undefined);
    picker([], {
      [TAGS]: page([PRIORITY, RENEWAL], 140),
      [`${TAGS}&search=Renew`]: page([RENEWAL]),
      [`POST ${CRM}/tags/`]: { status: 201, body: tag(141, "Renew") },
    });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    const input = await screen.findByPlaceholderText("Find or create a tag…");
    await search(input, "Renew");
    await user.click(await screen.findByRole("option", { name: "Create “Renew”" }));
    // The platform holds 140 tags: the new one takes the colour after them.
    expect(sent.get(`POST ${CRM}/tags/`)).toEqual({
      name: "Renew",
      color: TAG_PALETTE[140 % TAG_PALETTE.length],
    });
    await vi.waitFor(() => expect(attach).toHaveBeenCalledWith(141));
    expect(success).toHaveBeenCalledWith("Tag “Renew” created");
    expect(input.getAttribute("value")).toBe("");
  });

  it("offers no Create until the platform has answered for what was typed", async () => {
    picker([], {
      [TAGS]: page([PRIORITY]),
      [`${TAGS}&search=slow`]: { pending: true },
    });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await search(await screen.findByPlaceholderText("Find or create a tag…"), "slow");
    expect(await screen.findByText("Searching…")).toBeDefined();
    expect(screen.queryByRole("option", { name: /Create/ })).toBeNull();
  });

  it("stops a new tag's name at 64 characters", async () => {
    picker([], { [TAGS]: page([]) });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    const input = await screen.findByPlaceholderText("Find or create a tag…");
    expect(input.getAttribute("maxlength")).toBe("64");
    expect(await screen.findByText("No tags yet.")).toBeDefined();
  });

  it("says why a search, an attach or a create failed", async () => {
    attach.mockRejectedValueOnce({ status: 403, detail: "You don’t have permission to do that" });
    picker([], {
      [TAGS]: page([PRIORITY]),
      [`${TAGS}&search=boom`]: { status: 500, body: { detail: "Tags are unavailable." } },
      [`${TAGS}&search=zz`]: page([]),
      [`POST ${CRM}/tags/`]: { status: 400, body: { detail: "Already in use." } },
    });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    const input = await screen.findByPlaceholderText("Find or create a tag…");
    await user.click(await screen.findByRole("option", { name: "Priority" }));
    await vi.waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    await search(input, "boom");
    expect(await screen.findByText("Tags are unavailable.")).toBeDefined();
    await search(input, "zz");
    expect(await screen.findByText("No matching tag.")).toBeDefined();
    await user.click(screen.getByRole("option", { name: "Create “zz”" }));
    await vi.waitFor(() => expect(failure).toHaveBeenLastCalledWith("Already in use."));
    expect(attach).toHaveBeenCalledTimes(1);
  });

  it("is read-only when disabled: no × and no picker", () => {
    show(<TagPicker tags={[PRIORITY]} onAttach={attach} onDetach={detach} disabled />);
    expect(screen.getByText("Priority")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
