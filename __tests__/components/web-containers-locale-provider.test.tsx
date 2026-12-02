import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { WebContainersLocaleProvider } from "@/components/web-containers-locale-provider";
import { renderWithProviders } from "../utils/render";

const seen = vi.hoisted(() => ({ locale: "" }));
vi.mock("@iblai/iblai-js/web-containers/next", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  WebContainersI18nProvider: ({ locale, children }: { locale: string; children: ReactNode }) => {
    seen.locale = locale;
    return children;
  },
}));

describe("WebContainersLocaleProvider", () => {
  it("pins the SDK's components to English (FR-110)", () => {
    renderWithProviders(
      <WebContainersLocaleProvider>
        <p>inside</p>
      </WebContainersLocaleProvider>,
    );
    expect(screen.getByText("inside")).toBeDefined();
    expect(seen.locale).toBe("en");
  });
});
