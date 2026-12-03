import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FieldRow, InlineText } from "@/components/crm/inline-field";
import { renderWithProviders } from "../../utils/render";

const save = vi.fn<(value: string) => Promise<unknown> | void>();

const show = () => renderWithProviders(<InlineText value="Ada" label="Name" onSave={save} />);

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Ada" }));
  const field = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "Ada L");
  return field;
}

describe("InlineText", () => {
  it("restores the old value on Escape, saving nothing", async () => {
    const user = userEvent.setup();
    show();
    await open(user);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Ada" })).toBeDefined();
    expect(save).not.toHaveBeenCalled();
  });

  it("restores the old value on ✕, saving nothing", async () => {
    const user = userEvent.setup();
    show();
    await open(user);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Ada" })).toBeDefined();
    expect(save).not.toHaveBeenCalled();
  });

  it("saves once on ✓, and on a blur to elsewhere", async () => {
    const user = userEvent.setup();
    show();
    await open(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("Ada L"));
    expect(save).toHaveBeenCalledOnce();

    save.mockClear();
    const field = await open(user);
    fireEvent.blur(field);
    await waitFor(() => expect(save).toHaveBeenCalledWith("Ada L"));
  });
});

describe("FieldRow", () => {
  it("gives a label it cuts short its full text", () => {
    renderWithProviders(
      <dl>
        <FieldRow label="Expected close date">x</FieldRow>
      </dl>,
    );
    expect(screen.getByText("Expected close date").getAttribute("title")).toBe(
      "Expected close date",
    );
  });
});
