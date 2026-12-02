import { describe, expect, it } from "vitest";
import manifest from "../../app/manifest";

describe("the web app manifest (FR-026)", () => {
  it("names the CRM, starts at the root, standalone, with both icons and one theme colour", () => {
    expect(manifest()).toMatchObject({
      name: "ibl.ai/crm",
      short_name: "CRM",
      start_url: "/",
      display: "standalone",
      theme_color: "#ffffff",
      icons: [
        { src: "/icon-256.png", sizes: "256x256", type: "image/png" },
        { src: "/icon-1024.png", sizes: "1024x1024", type: "image/png" },
      ],
    });
  });
});
