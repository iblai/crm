import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { renderWithProviders } from "../../utils/render";

const turn = vi.fn<(page: number) => void>();

describe("PaginationBar", () => {
  it("steps back and forward through the platform's pages", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PaginationBar
        data={{ count: 120, next_page: 3, previous_page: 1, results: [] }}
        page={2}
        pageSize={50}
        onPageChange={turn}
        label="people"
      />,
    );
    expect(screen.getByText("51–100 of 120 people")).toBeDefined();
    expect(screen.getByText("Page 2 of 3")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(turn.mock.calls).toEqual([[1], [3]]);
  });

  it("says there is nothing, with both steps off", () => {
    renderWithProviders(
      <PaginationBar
        data={{ count: 0, next_page: null, previous_page: null, results: [] }}
        page={1}
        pageSize={50}
        onPageChange={turn}
      />,
    );
    expect(screen.getByRole("button", { name: "Previous" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Next" }).hasAttribute("disabled")).toBe(true);
  });
});
