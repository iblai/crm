import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorWordsInstaller } from "@/components/crm/error-words-installer";
import { TagDialog } from "@/components/crm/tags/tag-dialog";
import type { Tag } from "@/lib/crm/types";
import { CRM, renderWithProviders, type Reply } from "../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");

/** Each create's JSON body, kept the moment it is sent. */
const sent: Promise<unknown>[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method === "POST") sent.push(request.clone().json());
  return answer(request);
});

beforeEach(() => {
  sent.length = 0;
});

const CREATE = `POST ${CRM}/tags/`;
const T = "2026-12-02T10:00:00Z";
const tag = (name: string, color = "#7c3aed"): Tag => ({
  id: 7,
  platform: 1,
  name,
  color,
  created_at: T,
  updated_at: T,
});

const onOpenChange = vi.fn<(open: boolean) => void>();
const onCreated = vi.fn<(tag: Tag) => void>();
const dialog = (open = true) => (
  <>
    <ErrorWordsInstaller />
    <TagDialog
      open={open}
      onOpenChange={onOpenChange}
      defaultColor="#7c3aed"
      onCreated={onCreated}
    />
  </>
);
const show = (reply?: Reply) =>
  renderWithProviders(dialog(), {
    path: "/platform/acme/tags",
    params: { tenantKey: "acme" },
    replies: reply ? { [CREATE]: reply } : {},
  });

const name = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Name" });
const hex = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Custom hex" });
const create = () => screen.getByRole<HTMLButtonElement>("button", { name: /Create tag/ });
const cancel = () => screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" });
/** The preview chip's dot, painted in the colour Create would send. */
const dot = (text: string) => screen.getByText(text).previousElementSibling as HTMLElement;
const INVALID = "Use a 6-digit hex like #0058cc.";

describe("TagDialog", () => {
  it("creates the tag, trimmed, in the suggested colour, then closes", async () => {
    const user = userEvent.setup();
    show({ status: 201, body: tag("VIP") });
    expect(screen.getByRole("dialog", { name: "New tag" })).toBeDefined();
    expect(hex().value).toBe("#7c3aed");
    expect(dot("Tag name").style.backgroundColor).toBe("rgb(124, 58, 237)");

    await user.type(name(), "  VIP  ");
    expect(screen.getByText("VIP")).toBeDefined();
    await user.click(create());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(await Promise.all(sent)).toEqual([{ name: "VIP", color: "#7c3aed" }]);
    expect(success).toHaveBeenCalledWith("Tag “VIP” created");
    expect(onCreated).toHaveBeenCalledWith(tag("VIP"));
    expect(failure).not.toHaveBeenCalled();
  });

  it("asks for a name before sending anything", async () => {
    const user = userEvent.setup();
    show();
    await user.click(create());
    expect(screen.getByText("A name is required.")).toBeDefined();
    expect(name().getAttribute("aria-invalid")).toBe("true");
    expect(sent).toHaveLength(0);
  });

  it("stops the name at 64 characters", async () => {
    const user = userEvent.setup();
    const longest = "x".repeat(64);
    show({ status: 201, body: tag(longest) });
    await user.type(name(), `${longest}y`);
    expect(name().value).toBe(longest);
    await user.click(create());
    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(await Promise.all(sent)).toEqual([{ name: longest, color: "#7c3aed" }]);
  });

  it("creates one tag when Enter is pressed twice", async () => {
    const user = userEvent.setup();
    show({ status: 201, body: tag("VIP") });
    await user.type(name(), "VIP{Enter}{Enter}");
    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(await Promise.all(sent)).toEqual([{ name: "VIP", color: "#7c3aed" }]);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("sends one request for a double click, Create and Cancel disabled while it saves", async () => {
    const user = userEvent.setup();
    show({ pending: true });
    await user.type(name(), "VIP");
    await user.dblClick(create());
    await waitFor(() => expect(create().disabled).toBe(true));
    expect(cancel().disabled).toBe(true);
    expect(await Promise.all(sent)).toEqual([{ name: "VIP", color: "#7c3aed" }]);
  });

  it("keeps Create disabled while the custom hex is invalid, and sends it once valid", async () => {
    const user = userEvent.setup();
    show({ status: 201, body: tag("VIP", "#7c3aee") });
    await user.type(name(), "VIP");
    await user.type(hex(), "{Backspace}");
    expect(hex().value).toBe("#7c3ae");
    expect(create().disabled).toBe(true);
    expect(hex().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(INVALID)).toBeDefined();
    expect(dot("VIP").style.backgroundColor).toBe("rgb(136, 136, 136)");
    await user.type(name(), "{Enter}");
    expect(sent).toHaveLength(0);

    await user.type(hex(), "e");
    expect(create().disabled).toBe(false);
    expect(screen.queryByText(INVALID)).toBeNull();
    expect(dot("VIP").style.backgroundColor).toBe("rgb(124, 58, 238)");
    await user.click(create());
    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(await Promise.all(sent)).toEqual([{ name: "VIP", color: "#7c3aee" }]);
  });

  it("takes a swatch in place of an invalid hex", async () => {
    const user = userEvent.setup();
    show({ status: 201, body: tag("VIP", "#059669") });
    await user.type(name(), "VIP");
    await user.clear(hex());
    expect(create().disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Use color #059669" }));
    expect(hex().value).toBe("#059669");
    expect(create().disabled).toBe(false);
    await user.click(create());
    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(await Promise.all(sent)).toEqual([{ name: "VIP", color: "#059669" }]);
  });

  it("stays open with the name, saying why, when the name is taken", async () => {
    const user = userEvent.setup();
    show({
      status: 400,
      body: { name: ["A Tag with this name already exists in this Platform."] },
    });
    await user.type(name(), "VIP{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("Name: Already in use on this platform."),
    );
    expect(name().value).toBe("VIP");
    await waitFor(() => expect(create().disabled).toBe(false));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("says why a create is refused, and sends again on the next try", async () => {
    const user = userEvent.setup();
    show({ status: 403, body: { detail: "You do not have permission to perform this action." } });
    await user.type(name(), "VIP{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    await user.click(create());
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(2));
    expect(sent).toHaveLength(2);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("opens the plan picker alone on the community sample, sending and toasting nothing (FR-100)", async () => {
    const user = userEvent.setup();
    const { store } = renderWithProviders(dialog(), {
      path: "/platform/main/tags",
      params: { tenantKey: "main" },
    });
    await user.type(name(), "VIP{Enter}");
    await waitFor(() => expect(store.getState().subscription.openPricingModal).toBe(true));
    expect(failure).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes on Cancel without sending", async () => {
    const user = userEvent.setup();
    show();
    await user.type(name(), "VIP");
    await user.click(cancel());
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(sent).toHaveLength(0);
  });

  it("starts over each time it opens, ready to create again", async () => {
    const user = userEvent.setup();
    const { rerender } = show({ status: 201, body: tag("VIP") });
    await user.click(screen.getByRole("button", { name: "Use color #dc2626" }));
    await user.type(name(), "VIP{Enter}");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    rerender(dialog(false));
    rerender(dialog());
    expect(name().value).toBe("");
    expect(hex().value).toBe("#7c3aed");
    await user.type(name(), "VIP 2{Enter}");
    await waitFor(() => expect(success).toHaveBeenCalledTimes(2));
    expect(await Promise.all(sent)).toEqual([
      { name: "VIP", color: "#dc2626" },
      { name: "VIP 2", color: "#7c3aed" },
    ]);
  });
});
