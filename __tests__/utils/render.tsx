/**
 * Renders a component as the app does: `messages/en.json` through next-intl, a fresh store,
 * stubbed `next/navigation`, and a `fetch` that answers only what the test gives it. Any other
 * request fails the test. It is the jsdom project's setup file (vitest.config.ts), so the stubs
 * are in place before a test file imports anything.
 */
import { cleanup, configure, render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { Provider } from "react-redux";
import { afterEach, vi } from "vitest";
import { WriteAccess } from "@/components/crm/write-access-context";
import config from "@/lib/iblai/config";
import type { CrmWrite } from "@/lib/crm/permissions";
import messages from "@/messages/en.json";
import { makeStore } from "@/store/iblai-store";

// The coverage gate runs every file at once: a debounced search can take more than the default 1 s.
configure({ asyncUtilTimeout: 3_000 });

/** The CRM API's base, for keying replies: `` `GET ${CRM}/persons/?page=1` ``. */
export const CRM = `${config.dmUrl()}/api/crm`;

/** A canned answer; `pending` never answers, to hold a loading state. */
export type Reply = { status?: number; body?: unknown; pending?: boolean };

const state = vi.hoisted(() => ({
  router: {
    push: vi.fn<(href: string) => void>(),
    replace: vi.fn<(href: string) => void>(),
    back: vi.fn<() => void>(),
    forward: vi.fn<() => void>(),
    refresh: vi.fn<() => void>(),
    prefetch: vi.fn<(href: string) => void>(),
  },
  pathname: "/",
  params: {} as Record<string, string | string[]>,
  searchParams: new URLSearchParams(),
  replies: new Map<string, Reply>(),
  unanswered: [] as string[],
}));

/** The stubbed router, to assert navigations: `expect(router.push).toHaveBeenCalledWith(…)`. */
export const router = state.router;

vi.mock("next/navigation", () => ({
  useRouter: () => state.router,
  usePathname: () => state.pathname,
  useParams: () => state.params,
  useSearchParams: () => state.searchParams,
  redirect: vi.fn<(url: string) => never>(),
  notFound: vi.fn<() => never>(),
}));

// What jsdom lacks: Base UI's Switch hands its click to a hidden checkbox as a PointerEvent, and
// the cmdk pickers measure with ResizeObserver and scroll their options into view.
vi.stubGlobal("PointerEvent", MouseEvent);
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = () => {};

vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const key = `${request.method} ${request.url}`;
  const reply = state.replies.get(key);
  if (!reply) {
    state.unanswered.push(key);
    throw new TypeError(`No reply given for ${key}`);
  }
  if (reply.pending) return new Promise<Response>(() => {});
  return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
    status: reply.status ?? 200,
    headers: { "Content-Type": "application/json" },
  });
});

afterEach(async () => {
  cleanup();
  // The unmount's last effects reach fetch a tick later: answer them with this test's replies.
  await new Promise((resolve) => setTimeout(resolve, 0));
  window.localStorage.clear();
  vi.clearAllMocks();
  Object.assign(state, { pathname: "/", params: {}, searchParams: new URLSearchParams() });
  state.replies.clear();
  const unanswered = state.unanswered.splice(0);
  if (unanswered.length) throw new Error(`No reply given for ${unanswered.join(", ")}`);
});

type Options = {
  /** The address, as `usePathname` and `window.location` see it. */
  path?: string;
  params?: Record<string, string | string[]>;
  search?: string;
  /** Replies by `"METHOD url"`; any other request fails the test. */
  replies?: Record<string, Reply>;
  /** What the role may change (the platform layout's `WriteAccessProvider`); everything by default. */
  canWrite?: (what: CrmWrite) => boolean;
} & Omit<RenderOptions, "wrapper">;

export function renderWithProviders(
  ui: ReactElement,
  {
    path = "/",
    params = {},
    search = "",
    replies = {},
    canWrite = () => true,
    ...options
  }: Options = {},
) {
  Object.assign(state, { pathname: path, params, searchParams: new URLSearchParams(search) });
  for (const [key, reply] of Object.entries(replies)) state.replies.set(key, reply);
  window.history.replaceState(null, "", `${path}${search ? `?${search}` : ""}`);
  const store = makeStore();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <WriteAccess.Provider value={canWrite}>{children}</WriteAccess.Provider>
      </NextIntlClientProvider>
    </Provider>
  );
  return { store, ...render(ui, { wrapper, ...options }) };
}
