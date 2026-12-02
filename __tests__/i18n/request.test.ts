import { describe, expect, it, vi } from "vitest";
import messages from "../../messages/en.json";

vi.mock("next-intl/server", () => ({
  getRequestConfig: (make: () => Promise<unknown>) => make,
}));

describe("the request config", () => {
  it("serves English from the one catalog, whatever the request carries (FR-110)", async () => {
    const { default: make } = await import("../../i18n/request");
    const config = await (make as unknown as () => Promise<object>)();
    expect(config).toEqual({ locale: "en", messages });
  });
});
