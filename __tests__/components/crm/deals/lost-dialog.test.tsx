import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LostDialog } from "@/components/crm/deals/lost-dialog";
import { renderWithProviders } from "../../../utils/render";

const confirm = vi.fn<(reason: string) => void>();
const openChange = vi.fn<(open: boolean) => void>();

const show = (props: Partial<Parameters<typeof LostDialog>[0]> = {}) =>
  renderWithProviders(<LostDialog open onOpenChange={openChange} onConfirm={confirm} {...props} />);

const reason = () => screen.getByRole("textbox", { name: "Reason" }) as HTMLTextAreaElement;
const markLost = () => screen.getByRole("button", { name: "Mark lost" });

describe("LostDialog", () => {
  it("asks why, and keeps Mark lost disabled until a reason is given", async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getByRole("dialog", { name: "Mark this deal lost?" })).toBeDefined();
    expect(reason().maxLength).toBe(255);
    expect(markLost().hasAttribute("disabled")).toBe(true);
    await user.type(reason(), "   ");
    expect(markLost().hasAttribute("disabled")).toBe(true);
    await user.type(reason(), " went quiet ");
    await user.click(markLost());
    expect(confirm).toHaveBeenCalledWith("went quiet");
  });

  it("fills the reason from a suggestion, saved in the words shown", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: "Lost to a competitor" }));
    expect(reason().value).toBe("Lost to a competitor");
    await user.click(markLost());
    expect(confirm).toHaveBeenCalledWith("Lost to a competitor");
  });

  it("takes the caller's words, and holds still while saving", () => {
    show({ title: "Close “Fleet” as lost?", description: "Pick a reason.", loading: true });
    expect(screen.getByRole("dialog", { name: "Close “Fleet” as lost?" })).toBeDefined();
    expect(screen.getByText("Pick a reason.")).toBeDefined();
    expect(markLost().hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Cancel" }).hasAttribute("disabled")).toBe(true);
  });

  it("starts with an empty reason each time it opens", async () => {
    const user = userEvent.setup();
    const { rerender } = show();
    await user.type(reason(), "Budget");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(openChange).toHaveBeenCalledWith(false);
    rerender(<LostDialog open={false} onOpenChange={openChange} onConfirm={confirm} />);
    rerender(<LostDialog open onOpenChange={openChange} onConfirm={confirm} />);
    expect(reason().value).toBe("");
  });
});
