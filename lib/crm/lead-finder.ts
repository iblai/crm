/**
 * Find leads: the platform's Lead finder agent (web search on) runs one search per kind of
 * place, as the signed-in member, with their own session. The chat is posted as a plain request
 * with the token in its body, as the SDK's socket sends it: the chat address answers no CORS
 * preflight.
 */
import { leftOutReason, type FoundLead } from "@/lib/crm/lead-rules";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import config from "@/lib/iblai/config";

/** Each kind of place, as the agent is asked for it; `leads.places.<id>` names it on screen. */
export const PLACES = {
  us: "companies in the United States that train their staff in the course's subject (the learning and development or training lead)",
  uk: "companies in the United Kingdom and Ireland that train their staff in the course's subject (the learning and development or training lead)",
  colleges:
    "colleges and universities with continuing education or professional development programs (the head of continuing education)",
  associations:
    "professional associations whose members would use this at work (the education or events lead)",
  communities:
    "meetups, communities and coworking spaces on the subject that run learning events (the organizer)",
  chambers:
    "chambers of commerce and small business development centers that run workshops for local businesses (the events or training lead)",
} as const;
export type Place = keyof typeof PLACES;
export const PLACE_IDS = Object.keys(PLACES) as Place[];

/** One try at a place gets this long: a stalled answer counts as not finished. */
export const PLACE_TIMEOUT_MS = 3 * 60_000;

/** Why no search ran: `leads.errors.<code>` says it on screen. */
export type LeadFinderCode = "no_access" | "no_credits" | "failed";
export class LeadFinderError extends Error {
  /** Only a passing failure is worth a second try, and never one that ran out of time. */
  constructor(
    public code: LeadFinderCode,
    public retry = code === "failed",
  ) {
    super(code);
  }
}

export interface LeadSearch {
  org: string;
  username: string;
  agent: string;
  course: string;
  who: string;
  signal: AbortSignal;
}
export interface PlaceResult {
  found: number;
  kept: FoundLead[];
}

/** The platform's words when the platform's credits or spending limit are used up. */
const CREDITS = /credit|insufficient|balance|spend(ing)? (cap|limit)|payment required/i;
/** The platform's words when the agent is not shared with this member. */
const NOT_SHARED = /(permission|permitted) to chat|chat with this (agent|mentor)/i;

/** 402 or the platform's words about credits: out of credits; 401 and 403: not shared. */
async function check(res: Response) {
  if (res.ok) return;
  const body = await res.text().catch(() => "");
  if (res.status === 402 || CREDITS.test(body)) throw new LeadFinderError("no_credits");
  if (res.status === 401 || res.status === 403) throw new LeadFinderError("no_access");
  throw new LeadFinderError("failed");
}

async function newSession({ org, username, agent, signal }: LeadSearch, token: string) {
  const res = await fetch(
    `${config.dmUrl()}/api/ai-mentor/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(username)}/sessions/`,
    {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ mentor: agent }),
      signal,
    },
  );
  await check(res);
  return String(((await res.json()) as { session_id?: string }).session_id);
}

type ChatEvent = {
  type?: string;
  data?: unknown;
  error?: unknown;
  value?: { tool_input?: { url?: string; sources?: { url?: string }[] } };
};

function parseEvent(line: string): ChatEvent | null {
  try {
    return JSON.parse(line.replace(/^data:/, "")) as ChatEvent;
  } catch {
    return null;
  }
}

/** One chat turn: the answer's text, and every page the agent searched or opened. */
async function ask(search: LeadSearch, session: string, prompt: string, token: string) {
  const { org, username, agent, signal } = search;
  const query = new URLSearchParams({ platform_key: org, session_id: session });
  const res = await fetch(`${config.asgiUrl()}/api/agent/chat/?${query}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({
      session_id: session,
      prompt,
      flow: { name: agent, tenant: org, username, pathway: agent },
      token,
    }),
    signal,
  });
  await check(res);
  let text = "";
  const errors: string[] = [];
  const pages: string[] = [];
  for (const line of (await res.text()).split(/\r?\n/)) {
    const event = parseEvent(line);
    if (event?.type === "tool_call") {
      const input = event.value?.tool_input;
      pages.push(...[input, ...(input?.sources ?? [])].flatMap((p) => p?.url ?? []));
    } else if (event && !event.type) {
      // The turn's own errors, never what a page the agent opened answered.
      if (event.error) errors.push(JSON.stringify(event.error));
      if (typeof event.data === "string") text += event.data;
    }
  }
  if (!text && errors.some((e) => CREDITS.test(e))) throw new LeadFinderError("no_credits");
  if (!text && errors.some((e) => NOT_SHARED.test(e))) throw new LeadFinderError("no_access");
  return { text, pages };
}

/** The `leads` of the agent's answer, which may carry words and other objects around it. */
export function leadsIn(text: string): unknown[] | null {
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    for (let end = text.lastIndexOf("}"); end > start; end = text.lastIndexOf("}", end - 1)) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text.slice(start, end + 1));
      } catch {
        continue; // a shorter slice may parse
      }
      const leads = (parsed as { leads?: unknown } | null)?.leads;
      if (Array.isArray(leads)) return leads;
      break; // an object without leads: look at the next one
    }
  }
  return null;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The agent answers with the British "organisation" its instructions use. */
const toLead = (x: Record<string, unknown>): FoundLead => ({
  organization: str(x.organisation ?? x.organization),
  website: str(x.website),
  type: str(x.type),
  location: str(x.location),
  why_it_fits: str(x.why_it_fits),
  contact_name: str(x.contact_name),
  contact_role: str(x.contact_role),
  contact_email: str(x.contact_email).toLowerCase(),
  contact_phone: str(x.contact_phone),
  contact_url: str(x.contact_url),
  source_url: str(x.source_url),
});

/** The page's signal, also fired after `ms`; `stop` clears the clock. */
function within(signal: AbortSignal, ms: number) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const clock = setTimeout(abort, ms);
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  return {
    signal: controller.signal,
    stop: () => {
      clearTimeout(clock);
      signal.removeEventListener("abort", abort);
    },
  };
}

async function searchOnce(search: LeadSearch, place: Place): Promise<PlaceResult> {
  const token = localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN) ?? "";
  const limit = within(search.signal, PLACE_TIMEOUT_MS);
  const timed = { ...search, signal: limit.signal };
  try {
    const session = await newSession(timed, token);
    const prompt =
      `Find me students for my course ${search.course}.` +
      (search.who ? ` Who should take it: ${search.who}.` : "") +
      ` In this search look only at: ${PLACES[place]}. Search several times.`;
    const { text, pages } = await ask(timed, session, prompt, token);
    const leads = leadsIn(text);
    // No list is not "nobody found": the turn failed.
    if (!leads) throw new LeadFinderError("failed");
    const all = leads.map((l) => toLead(l as Record<string, unknown>));
    return { found: all.length, kept: all.filter((l) => leftOutReason(l, pages) === null) };
  } catch (err) {
    if (limit.signal.aborted && !search.signal.aborted) throw new LeadFinderError("failed", false);
    throw err;
  } finally {
    limit.stop();
  }
}

/** One kind of place, tried once more after a passing failure (a dropped stream, a busy agent). */
export async function searchPlace(search: LeadSearch, place: Place): Promise<PlaceResult> {
  try {
    return await searchOnce(search, place);
  } catch (err) {
    if (search.signal.aborted || (err instanceof LeadFinderError && !err.retry)) throw err;
    return searchOnce(search, place);
  }
}
