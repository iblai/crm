import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  check,
  regressions,
  renderMarkdown,
  routeOf,
  summaryOf,
} from "../e2e/scripts/check-journey-coverage.mjs";

let root: string;
const write = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
const lines = (n: number) =>
  Array.from({ length: n }, (_, i) => `export const x${i} = ${i};`).join("\n");

type Journey = {
  id: string;
  name: string;
  spec: string;
  routes: string[];
  sourceFiles: string[];
  checkpoints: { id: string; description: string; status: string }[];
};
const journey = (overrides: Partial<Journey> = {}): Journey => ({
  id: "a",
  name: "A",
  spec: "01-a.spec.ts",
  routes: ["/", "/x[/id]", "/api/y", "/manifest.webmanifest", "any unknown path", "every response"],
  sourceFiles: [
    "app/page.tsx",
    "app/x/[[...id]]/page.tsx",
    "app/api/y/route.ts",
    "app/manifest.ts",
    "app/not-found.tsx",
  ],
  checkpoints: [{ id: "a-01", description: "it works", status: "covered" }],
  ...overrides,
});
const registry = (journeys: Journey[]) => {
  const r = { version: 2, lastUpdated: "2026-12-01", summary: {}, journeys };
  r.summary = summaryOf(r);
  write("e2e/coverage.json", JSON.stringify(r));
  write("e2e/COVERAGE.md", renderMarkdown(r));
  return r;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "journeys-"));
  write("e2e/journeys/01-a.spec.ts", `test("a-01: it works", async () => {});`);
  write("app/layout.tsx", `export default function L() {}`);
  write("app/page.tsx", `import { C } from "@/components/c";`);
  write("app/x/[[...id]]/page.tsx", `import { C } from "../../../components/c";`);
  write("app/api/y/route.ts", `export const GET = 1;`);
  write("app/manifest.ts", `export default 1;`);
  write("app/not-found.tsx", `export default 1;`);
  write("components/c.tsx", lines(20));
  write("proxy.ts", `export const p = 1;`);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("routeOf", () => {
  it("writes routes in the spec's inventory notation", () => {
    expect(routeOf("app/page.tsx")).toBe("/");
    expect(routeOf("app/(group)/join/page.tsx")).toBe("/join");
    expect(routeOf("app/platform/[tenantKey]/people/[id]/page.tsx")).toBe(
      "/platform/[tenantKey]/people/[id]",
    );
    expect(routeOf("app/platform/[tenantKey]/notifications/[[...id]]/page.tsx")).toBe(
      "/platform/[tenantKey]/notifications[/id]",
    );
    expect(routeOf("app/api/auth-redirect/route.ts")).toBe("/api/auth-redirect");
    expect(routeOf("app/manifest.ts")).toBe("/manifest.webmanifest");
    expect(routeOf("app/not-found.tsx")).toBe("any unknown path");
  });
});

describe("check", () => {
  it("passes a registry that covers every route and file", () => {
    registry([journey()]);
    const r = check(root);
    expect(r.errors).toEqual([]);
    expect(r.routes).toBe(6);
    expect(r.percent).toBe(100);
  });

  it("fails on a checkpoint a spec names that the registry lacks (FR-122)", () => {
    registry([journey()]);
    write(
      "specs/001-x/spec.md",
      "1. **Given** x, **Then** y. _(a-01)_\n2. **Given** z, **Then** w. _(a-02, new)_ _(a-02)_",
    );
    expect(check(root).errors).toEqual([
      "specs/001-x/spec.md: checkpoint a-02 is not registered in coverage.json",
    ]);
  });

  it("fails on unregistered specs, id mismatches and twice-registered ids", () => {
    write("e2e/journeys/02-b.spec.ts", `test("b-01: x", async () => {});`);
    registry([
      journey({
        checkpoints: [
          { id: "a-02", description: "x", status: "covered" },
          { id: "a-02", description: "x", status: "covered" },
        ],
      }),
    ]);
    expect(check(root).errors).toEqual([
      "e2e/journeys/02-b.spec.ts is not registered in coverage.json",
      "checkpoint a-02 is registered twice",
      "01-a.spec.ts: checkpoint a-02 heads no test title",
      "01-a.spec.ts: checkpoint a-02 heads no test title",
      "01-a.spec.ts: test a-01 is not in coverage.json",
    ]);
  });

  it("fails on a route or a file no journey holds, and on a listed one that isn't there", () => {
    const j = journey();
    registry([
      {
        ...j,
        routes: [...j.routes.filter((r) => r !== "/api/y"), "/gone"],
        sourceFiles: [...j.sourceFiles.filter((f) => f !== "app/manifest.ts"), "app/gone.tsx"],
      },
    ]);
    expect(check(root).errors).toEqual([
      "route /api/y is in no journey's routes",
      "01-a.spec.ts: route /gone is not one the app serves",
      "app/manifest.ts (/manifest.webmanifest) is in no journey's sourceFiles",
      "01-a.spec.ts: source file app/gone.tsx does not exist",
    ]);
  });

  it("holds the density and reach floors", () => {
    write("components/c.tsx", lines(2000));
    write("lib/unused.ts", lines(200));
    registry([journey()]);
    const r = check(root);
    expect(r.unreached).toEqual(["lib/unused.ts"]);
    expect(r.errors).toEqual([
      expect.stringMatching(
        /^0\.5 checkpoints per 1,000 app lines \(1 for 2\d{3}\); the floor is 6$/,
      ),
      expect.stringMatching(/^the visited pages reach 9\d\.\d % of app lines; the floor is 95 %$/),
    ]);
  });

  it("fails while the summary or COVERAGE.md is stale", () => {
    const r = registry([journey()]);
    write("e2e/coverage.json", JSON.stringify({ ...r, summary: { totalCheckpoints: 0 } }));
    write("e2e/COVERAGE.md", "# old\n");
    expect(check(root).errors).toEqual([
      "coverage.json's summary is stale: run with --write",
      "e2e/COVERAGE.md is stale: run with --write",
    ]);
  });
});

describe("regressions", () => {
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], {
      cwd: root,
      stdio: "ignore",
    });

  it("fails without a base it can measure, and when checkpoints or journeys drop", () => {
    expect(regressions(root, undefined)).toEqual([
      "BASE_BRANCH is unset: run with BASE_BRANCH=<remote>/revamp (CI passes origin/<base>)",
    ]);
    git("init", "-q", "-b", "main");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "root",
    );
    expect(regressions(root, "nope")).toEqual([
      "BASE_BRANCH 'nope' does not resolve to a commit: fetch it first",
    ]);

    const b = journey({ id: "b", spec: "02-b.spec.ts", routes: [], sourceFiles: [] });
    registry([journey(), b]);
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "base");
    git("branch", "base");
    expect(regressions(root, "base")).toEqual([]);

    registry([journey({ checkpoints: [] })]);
    expect(regressions(root, "base")).toEqual([
      "checkpoints dropped 2 → 0: mark retired ones deprecated",
      "journeys dropped 2 → 1",
    ]);

    git("checkout", "-q", "--orphan", "other");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "x",
    );
    git("checkout", "-q", "-f", "main");
    expect(regressions(root, "other")).toEqual([
      "BASE_BRANCH 'other' shares no history with HEAD, or has no e2e/coverage.json",
    ]);
  });
});
