import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadError } from "@/components/crm/load-error";
import { renderWithProviders } from "../../utils/render";

describe("LoadError", () => {
  it("says the load failed with the one permission message for a 403", () => {
    renderWithProviders(
      <LoadError error={{ status: 403, detail: "You do not have permission." }} />,
    );
    expect(screen.getByText("Couldn’t load this")).toBeTruthy();
    expect(screen.getByText("You don’t have permission to do that")).toBeTruthy();
    expect(screen.queryByText("You do not have permission.")).toBeNull();
  });

  it("names a lost connection, and otherwise the DM's reason or the generic one", () => {
    const { unmount } = renderWithProviders(<LoadError error={{ status: "FETCH_ERROR" }} />);
    expect(screen.getByText("No connection to the server.")).toBeTruthy();
    unmount();
    renderWithProviders(<LoadError error={{ status: 500, detail: "Upstream timed out." }} />);
    expect(screen.getByText("Upstream timed out.")).toBeTruthy();
  });

  it("falls back to the generic words when the DM says nothing", () => {
    renderWithProviders(<LoadError error={{ status: 502, detail: "" }} />);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
  });
});
