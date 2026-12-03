import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TagColorPicker } from "@/components/crm/tags/tag-color-picker";
import { renderWithProviders } from "../../../utils/render";

async function open() {
  const user = userEvent.setup();
  const onChange = vi.fn<(color: string) => void>();
  renderWithProviders(
    <TagColorPicker color="#7c3aed" onChange={onChange} label="Change the color of VIP" />,
  );
  await user.click(screen.getByRole("button", { name: "Change the color of VIP" }));
  const hex = await screen.findByRole<HTMLInputElement>("textbox", { name: "Custom hex" });
  return { user, onChange, hex };
}

describe("TagColorPicker", () => {
  it("saves a typed hex once, on Enter, and never per keystroke (tag-07)", async () => {
    const { user, onChange, hex } = await open();
    expect(hex.value).toBe("#7c3aed");

    await user.clear(hex);
    await user.type(hex, "#12345");
    expect(screen.getByText("Use a 6-digit hex like #0058cc.")).toBeDefined();
    await user.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();

    await user.type(hex, "6");
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("#123456");
    // Leaving the field after Enter sends nothing more.
    await user.tab();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("saves a swatch at once, and a typed hex once the field is left", async () => {
    const { user, onChange, hex } = await open();
    await user.click(screen.getByRole("button", { name: "Use color #059669" }));
    expect(onChange).toHaveBeenCalledWith("#059669");
    await user.clear(hex);
    await user.type(hex, "#abcdef");
    expect(onChange).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith("#abcdef");
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
