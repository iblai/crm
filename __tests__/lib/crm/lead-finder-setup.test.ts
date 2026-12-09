import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEAD_FINDER_AGENT,
  LEAD_FINDER_INSTRUCTIONS,
  LEAD_FINDER_SETTINGS,
  setUpLeadFinder,
} from "@/lib/crm/lead-finder-setup";
import config from "@/lib/iblai/config";

const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const answer = (...replies: [status: number, body: unknown][]) => {
  for (const [status, body] of replies) {
    fetched.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  }
};
const api = `${config.dmUrl()}/api`;
const where = `${api}/core/orgs/acme/metadata/`;
const user = `${api}/ai-mentor/orgs/acme/users/ada`;
const setUp = () => setUpLeadFinder({ org: "acme", username: "ada", token: "the-token" });

beforeEach(() => {
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
});

describe("the Lead finder agent", () => {
  it("carries the instructions of specs/002-find-leads/agent.md word for word", () => {
    const md = fs.readFileSync(
      path.resolve(__dirname, "../../../specs/002-find-leads/agent.md"),
      "utf8",
    );
    expect(md).toContain("```text\n" + LEAD_FINDER_INSTRUCTIONS + "\n```");
    expect(LEAD_FINDER_AGENT.system_prompt).toBe(LEAD_FINDER_INSTRUCTIONS);
    expect(md).toContain(`${LEAD_FINDER_AGENT.llm_provider} ${LEAD_FINDER_AGENT.llm_name}`);
  });
});

describe("setUpLeadFinder", () => {
  it("returns the agent the platform's metadata already names, and makes none", async () => {
    answer([200, { platform_key: "acme", metadata: { crm_lead_finder_agent: "finder" } }]);
    await expect(setUp()).resolves.toBe("finder");
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0][0]).toBe(where);
    expect(fetched.mock.calls[0][1].headers).toEqual({ Authorization: "Token the-token" });
  });

  it("makes the agent as the admin, turns web search on and names it in the metadata, keeping every other key", async () => {
    answer(
      [
        200,
        {
          platform_key: "acme",
          metadata: { description: "Ours", auth_web_mentorai: { title: "t" } },
        },
      ],
      [201, { unique_id: "new-finder", name: "Lead finder" }],
      [200, {}],
      [200, {}],
    );
    await expect(setUp()).resolves.toBe("new-finder");
    const [, create, settings, save] = fetched.mock.calls;
    expect(create[0]).toBe(`${user}/mentor-with-settings/`);
    expect(create[1]).toMatchObject({
      method: "POST",
      headers: { Authorization: "Token the-token", "Content-Type": "application/json" },
    });
    expect(JSON.parse(String(create[1].body))).toEqual(LEAD_FINDER_AGENT);
    expect(settings[0]).toBe(`${user}/mentors/new-finder/settings/`);
    expect(settings[1].method).toBe("PUT");
    expect(JSON.parse(String(settings[1].body))).toEqual(LEAD_FINDER_SETTINGS);
    expect(save[0]).toBe(where);
    expect(save[1].method).toBe("PUT");
    expect(JSON.parse(String(save[1].body))).toEqual({
      metadata: {
        description: "Ours",
        auth_web_mentorai: { title: "t" },
        crm_lead_finder_agent: "new-finder",
      },
    });
  });

  it("starts from empty metadata when the platform has none", async () => {
    answer([200, { platform_key: "acme" }], [201, { unique_id: "f" }], [200, {}], [200, {}]);
    await expect(setUp()).resolves.toBe("f");
    expect(JSON.parse(String(fetched.mock.calls[3][1].body))).toEqual({
      metadata: { crm_lead_finder_agent: "f" },
    });
  });

  it("stops at the first refusal and names nothing in the metadata", async () => {
    answer([200, { metadata: {} }], [403, { detail: "no" }]);
    await expect(setUp()).rejects.toThrow(
      "POST /dm/api/ai-mentor/orgs/acme/users/ada/mentor-with-settings/: 403",
    );
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("stops when the platform returns no agent id, and when its answer is not JSON", async () => {
    answer([200, { metadata: {} }], [201, {}]);
    await expect(setUp()).rejects.toThrow("no agent id");
    fetched.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    answer([201, { unique_id: "f" }], [200, {}], [200, {}]);
    await expect(setUp()).resolves.toBe("f");
  });
});
