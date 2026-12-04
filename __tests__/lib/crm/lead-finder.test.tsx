import { beforeEach, describe, expect, it, vi } from "vitest";
import { firstJsonObject, PLACES, searchPlace, type LeadSearch } from "@/lib/crm/lead-finder";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";

const DANA = {
  organisation: "Riverbend College",
  website: "https://riverbend.example",
  contact_name: "Dana Rivera",
  contact_email: "Dana.Rivera@riverbend.example",
  contact_url: "https://riverbend.example/staff",
};
/** The chat's stream: a page opened, a page in the search's sources, and the answer in two pieces. */
const stream = (leads: unknown) => {
  const answer = `Here they are: ${JSON.stringify({ leads })}`;
  return [
    {
      type: "tool_call",
      value: { tool_input: { url: "https://riverbend.example/staff", sources: [{ url: "x" }] } },
    },
    { type: "tool_call" },
    { data: answer.slice(0, 20) },
    { data: answer.slice(20) },
    { data: "", eos: true },
  ]
    .map((e, i) => `${i ? "" : "data: "}${JSON.stringify(e)}\n\n`)
    .join("");
};

const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const answer = (...replies: [status: number, body: string][]) => {
  for (const [status, body] of replies) {
    fetched.mockResolvedValueOnce(new Response(body, { status }));
  }
};
const session: [number, string] = [201, '{"session_id":"s1"}'];

const search = (over: Partial<LeadSearch> = {}): LeadSearch => ({
  org: "acme",
  username: "ada",
  agent: "finder",
  course: "How to Use Claude",
  who: "",
  signal: new AbortController().signal,
  ...over,
});

beforeEach(() => {
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
  localStorage.setItem(LOCAL_STORAGE_KEYS.DM_TOKEN, "the-token");
});

describe("searchPlace", () => {
  it("asks the agent as the member and keeps only the leads that pass the rules", async () => {
    const mailbox = { ...DANA, contact_name: "", contact_email: "info@riverbend.example" };
    answer(session, [200, stream([DANA, mailbox])]);
    const result = await searchPlace(search({ who: "Office workers" }), "colleges");
    expect(result.found).toBe(2);
    expect(result.kept).toMatchObject([
      { organization: "Riverbend College", contact_email: "dana.rivera@riverbend.example" },
    ]);

    const [[sessions, open], [chat, turn]] = fetched.mock.calls;
    expect(sessions).toMatch(/\/orgs\/acme\/users\/ada\/sessions\/$/);
    expect(open.headers).toMatchObject({ Authorization: "Token the-token" });
    expect(chat).toMatch(/\/api\/agent\/chat\/\?platform_key=acme&session_id=s1$/);
    const body = JSON.parse(turn.body as string);
    expect(body.flow).toEqual({
      name: "finder",
      tenant: "acme",
      username: "ada",
      pathway: "finder",
    });
    expect(body.prompt).toContain("Who should take it: Office workers.");
    expect(body.prompt).toContain(PLACES.colleges);
  });

  it("tries once more after a passing failure, then says it failed", async () => {
    answer([502, ""], session, [200, stream([DANA])]);
    await expect(searchPlace(search(), "us")).resolves.toMatchObject({ found: 1 });

    answer(session, [200, '{"data":"I found nobody."}'], [500, ""]);
    await expect(searchPlace(search(), "us")).rejects.toMatchObject({ code: "failed" });
  });

  it("does not try again when the agent is not shared with the member", async () => {
    answer([403, ""]);
    await expect(searchPlace(search(), "us")).rejects.toMatchObject({ code: "no_access" });
    expect(fetched).toHaveBeenCalledTimes(1);

    answer(session, [200, '{"error":"You do not have permission to chat with this agent"}']);
    await expect(searchPlace(search(), "us")).rejects.toMatchObject({ code: "no_access" });
    expect(fetched).toHaveBeenCalledTimes(3);
  });

  it("stops when the page was left", async () => {
    answer([500, ""]);
    await expect(searchPlace(search({ signal: AbortSignal.abort() }), "us")).rejects.toMatchObject({
      code: "failed",
    });
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe("firstJsonObject", () => {
  it("finds the object among words and braces that are not JSON", () => {
    expect(firstJsonObject('a {b} {"leads":[]} c}')).toEqual({ leads: [] });
    expect(firstJsonObject("no object")).toBeNull();
  });
});
