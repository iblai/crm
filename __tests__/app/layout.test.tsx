import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import RootLayout, { metadata, viewport } from "@/app/layout";
import manifest from "@/app/manifest";
import { IblaiProviders } from "@/providers/iblai-providers";
import { WebContainersLocaleProvider } from "@/components/web-containers-locale-provider";
import messages from "@/messages/en.json";

vi.mock("next/font/google", () => ({ Open_Sans: () => ({ variable: "font-open-sans" }) }));
vi.mock("next-intl/server", () => ({ getMessages: async () => messages }));

type Props = { children?: ReactNode; [key: string]: unknown };

/** The element a server component nests under `el`, one level down. */
const child = (el: ReactElement<Props>) => el.props.children as ReactElement<Props>;

describe("the root layout", () => {
  it("declares English and serves the one catalog to the whole app, the SDK pinned with it", async () => {
    const page = <p>page</p>;
    const html = (await RootLayout({ children: page })) as ReactElement<Props>;
    expect(html.type).toBe("html");
    expect(html.props.lang).toBe("en");
    const intl = child(child(html));
    expect(intl.props).toMatchObject({ locale: "en", messages });
    const sdk = child(intl);
    expect(sdk.type).toBe(WebContainersLocaleProvider);
    const providers = child(sdk);
    expect(isValidElement(providers) && providers.type).toBe(IblaiProviders);
    expect(child(providers)).toBe(page);
  });

  it("names the tab after the CRM and keeps one theme colour with the manifest", () => {
    expect(metadata.title).toEqual({ default: "ibl.ai/crm", template: "%s · ibl.ai/crm" });
    expect(viewport.themeColor).toBe(manifest().theme_color);
  });
});
