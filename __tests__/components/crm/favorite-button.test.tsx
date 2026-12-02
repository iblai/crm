import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { FavoriteButton } from "@/components/crm/favorite-button";
import { CRM, renderWithProviders } from "../../utils/render";

const failure = vi.spyOn(toast, "error");
const EMPTY = { count: 0, next_page: null, previous_page: null, results: [] };

describe("FavoriteButton", () => {
  it("says why the platform refused a star, in the one permission message", async () => {
    renderWithProviders(<FavoriteButton target={{ person: "p-1" }} />, {
      path: "/platform/acme/people/p-1",
      params: { tenantKey: "acme" },
      replies: {
        [`GET ${CRM}/favorites/?page_size=100&person=p-1`]: { body: EMPTY },
        [`POST ${CRM}/favorites/`]: { status: 403, body: { detail: "Not allowed." } },
      },
    });
    const star = await screen.findByRole("button", { name: "Add to favorites" });
    await waitFor(() => expect(star.hasAttribute("disabled")).toBe(false));
    await userEvent.click(star);
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
  });
});
