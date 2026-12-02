import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingScreen } from "@/components/loading-screen";
import { renderWithProviders } from "../utils/render";

describe("LoadingScreen", () => {
  it("is the spinner alone, named Loading… by default, full page", () => {
    renderWithProviders(<LoadingScreen />);
    const status = screen.getByRole("status", { name: "Loading…" });
    expect(status.textContent).toBe("");
    expect(status.className).toContain("min-h-screen");
  });

  it("takes another name and a region's size", () => {
    renderWithProviders(<LoadingScreen label="Completing sign-in…" className="h-64 min-h-0" />);
    const status = screen.getByRole("status", { name: "Completing sign-in…" });
    expect(status.className).toContain("h-64");
    expect(status.className).not.toContain("min-h-screen");
  });
});
