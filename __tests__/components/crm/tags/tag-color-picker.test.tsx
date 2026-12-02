import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TagColorPicker } from "@/components/crm/tags/tag-color-picker";
import { renderWithProviders } from "../../../utils/render";

describe("TagColorPicker", () => {
  it("saves a custom hex only once it is valid", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(color: string) => void>();
    renderWithProviders(
      <TagColorPicker color="#7c3aed" onChange={onChange} label="Change the color of VIP" />,
    );
    await user.click(screen.getByRole("button", { name: "Change the color of VIP" }));
    const hex = await screen.findByRole<HTMLInputElement>("textbox", { name: "Custom hex" });
    expect(hex.value).toBe("#7c3aed");

    await user.clear(hex);
    await user.type(hex, "#12345");
    expect(screen.getByText("Use a 6-digit hex like #0058cc.")).toBeDefined();
    expect(onChange).not.toHaveBeenCalled();

    await user.type(hex, "6");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("#123456");
  });
});
