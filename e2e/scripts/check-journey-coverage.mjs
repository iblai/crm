#!/usr/bin/env node
/**
 * The journey registry check (specs/001-bootstrap-crm/contracts/journey-registry.md). It fails when:
 *   1. a registered spec is missing, or a journey file is not registered;
 *   2. an id is registered twice, is registered without heading a test, or heads an unregistered test;
 *   3. a route of the inventory is in no journey's `routes`, or a journey lists a route the app
 *      doesn't serve. The inventory: each page.tsx, route.ts and manifest.ts under app/,
 *      not-found.tsx as "any unknown path", and "every response";
 *   4. a file under app/ other than a layout is in no journey's `sourceFiles`, or a listed source
 *      file doesn't exist;
 *   5. with --no-regress, the checkpoint or journey count dropped since the merge base with
 *      BASE_BRANCH; an unset, unresolvable or unrelated base fails, never skips;
 *   6. there are fewer than 6 checkpoints per 1,000 app lines (base's floor, rei 2026-10-28);
 *   7. imports from the visited pages, their layouts and proxy.ts reach under 95 % of app lines;
 *   8. `summary` or e2e/COVERAGE.md is stale: `--write` regenerates both from the registry.
 *
 * Exit codes: 0 all good · 1 gaps · 2 script error.
 *
 *   node e2e/scripts/check-journey-coverage.mjs                # checks 1–4 and 6–8
 *   node e2e/scripts/check-journey-coverage.mjs --no-regress   # and 5 (pre-push, CI on PRs)
 *   node e2e/scripts/check-journey-coverage.mjs --write        # regenerate, then check
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MIN_REACH = 95;
export const MIN_PER_KLOC = 6;
const APP_DIRS = ["app", "components", "hooks", "lib", "providers", "store", "i18n"];
// Loaded on every request, so every visit reaches them.
const ALWAYS_ON = ["middleware.ts", "proxy.ts", "instrumentation.ts", "i18n/request.ts"];
// Rendered around a page by Next.
const WRAPPERS = ["layout.tsx", "template.tsx", "loading.tsx", "error.tsx", "not-found.tsx"];
const EXTS = [".ts", ".tsx", ".js", ".mjs", ".jsx"];
const ROUTE_FILES = /(^|\/)(page\.tsx|route\.ts|manifest\.ts|not-found\.tsx)$/;
const TITLE = /\btest(?:\.(?:fixme|skip|only))?\(\s*["'`]([a-z0-9]+-\d{2}):/g;
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];
const lineCount = (file) => readFileSync(file, "utf8").split("\n").length;
const isSource = (f) => /\.tsx?$/.test(f) && !/\.d\.ts$|\.test\.|(^|\/)__tests__\//.test(f);

/** app/platform/[tenantKey]/notifications/[[...id]]/page.tsx → /platform/[tenantKey]/notifications[/id] */
export function routeOf(file) {
  const parts = file.split("/").slice(1);
  const name = parts.pop();
  if (name === "not-found.tsx") return "any unknown path";
  let route = "";
  for (const part of parts) {
    if (/^\(.*\)$/.test(part)) continue;
    const optional = part.match(/^\[\[\.\.\.(.+)\]\]$/);
    route += optional ? `[/${optional[1]}]` : `/${part}`;
  }
  if (name === "manifest.ts") route += "/manifest.webmanifest";
  return route || "/";
}

/** The app files a file imports: @/ and relative specifiers only; packages are not the app. */
function importsOf(root, file) {
  const out = [];
  for (const m of readFileSync(join(root, file), "utf8").matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3];
    let p;
    if (spec.startsWith("@/")) p = join(root, spec.slice(2));
    else if (spec.startsWith(".")) p = resolve(dirname(join(root, file)), spec);
    else continue;
    for (const c of [p, ...EXTS.map((e) => p + e), ...EXTS.map((e) => join(p, "index" + e))]) {
      if (existsSync(c) && statSync(c).isFile()) {
        out.push(relative(root, c).split("\\").join("/"));
        break;
      }
    }
  }
  return out;
}

export function summaryOf(registry) {
  const all = registry.journeys.flatMap((j) => j.checkpoints ?? []);
  const count = (status) => all.filter((c) => c.status === status).length;
  return {
    totalCheckpoints: all.length,
    coveredCheckpoints: count("covered"),
    pendingCheckpoints: count("pending"),
    deprecatedCheckpoints: count("deprecated"),
    percent: all.length ? Math.round((100 * count("covered")) / all.length) : 0,
    totalJourneys: registry.journeys.length,
    activeJourneys: registry.journeys.filter((j) =>
      (j.checkpoints ?? []).some((c) => c.status !== "deprecated"),
    ).length,
  };
}

/** COVERAGE.md, the registry's human checklist. */
export function renderMarkdown(registry) {
  const s = summaryOf(registry);
  const code = (items) => items.map((i) => `\`${i}\``).join(", ");
  const box = (c) =>
    c.status === "deprecated"
      ? `- [ ] ~~${c.id} ${c.description}~~ (deprecated)`
      : `- [${c.status === "covered" ? "x" : " "}] ${c.id} ${c.description}`;
  const journeys = registry.journeys.map((j) =>
    [
      `## Journey ${parseInt(j.spec, 10)}: ${j.name} (${(j.checkpoints ?? []).length} checkpoints) — \`journeys/${j.spec}\``,
      "",
      `**Routes:** ${j.routes?.length ? code(j.routes) : "none"}`,
      "",
      `**Source files:** ${code(j.sourceFiles ?? [])}`,
      "",
      ...(j.checkpoints ?? []).map(box),
      "",
      "---",
      "",
    ].join("\n"),
  );
  return `# ibl.ai/crm E2E coverage — user journey checklist

> Last updated: ${registry.lastUpdated} | ${s.totalCheckpoints} checkpoints (${s.coveredCheckpoints} covered, ${s.pendingCheckpoints} pending, ${s.deprecatedCheckpoints} deprecated) | ${s.totalJourneys} journeys | ${s.percent}% covered | Auth: admin + member storageState

## How this works

Each **checkpoint** is one test in a journey spec; its id heads the test title (\`ppl-01: …\`).
\`e2e/coverage.json\` is the registry, and this checklist is generated from it: after changing the
registry, \`node e2e/scripts/check-journey-coverage.mjs --write\` rewrites both, and \`pnpm test\`
fails while either is stale. The same check matches the ids in the registry and the specs both
ways, puts every route and every file under \`app/\` but the layouts in some journey, and holds the
suite to 6 checkpoints per 1,000 app lines and 95 % of app lines reached from the visited pages.
\`--no-regress\` compares the counts with the merge base of \`BASE_BRANCH\`.

When a page, dialog, button or flow changes:

1. Add or update the checkpoint in \`coverage.json\` (or start a new numbered journey), then \`--write\`
2. Write the test, its id first in the title
3. A known app defect is \`// fixme:\` with \`test.fixme\`, and \`pending\` in the registry
4. Never delete a checkpoint: a retired surface becomes \`deprecated\`

The journeys run as the three accounts \`pnpm e2e:accounts\` creates on a throwaway platform (an
admin, a member holding the CRM User role and one holding only the CRM Viewer role); every record
they create is \`E2E\`-prefixed and swept at the end of the run.

---

${journeys.join("\n")}`.replace(/\n+$/, "\n");
}

/** Checks 1–4 and 6–8, as data. */
export function check(root) {
  const at = (f) => join(root, f);
  const rel = (f) => relative(root, f).split("\\").join("/");
  const errors = [];
  const registry = JSON.parse(readFileSync(at("e2e/coverage.json"), "utf8"));
  const journeys = registry.journeys ?? [];

  // 1–2. Specs and ids.
  const registered = new Set(journeys.map((j) => j.spec));
  for (const f of readdirSync(at("e2e/journeys")).filter((f) => f.endsWith(".spec.ts")))
    if (!registered.has(f)) errors.push(`e2e/journeys/${f} is not registered in coverage.json`);
  const seen = new Set();
  for (const j of journeys) {
    const ids = (j.checkpoints ?? []).map((c) => c.id);
    for (const id of ids) {
      if (seen.has(id)) errors.push(`checkpoint ${id} is registered twice`);
      seen.add(id);
    }
    if (!existsSync(at(`e2e/journeys/${j.spec}`))) {
      errors.push(`journey ${j.id} names ${j.spec}, which is not in e2e/journeys/`);
      continue;
    }
    const titled = [...readFileSync(at(`e2e/journeys/${j.spec}`), "utf8").matchAll(TITLE)].map(
      (m) => m[1],
    );
    for (const id of ids)
      if (!titled.includes(id)) errors.push(`${j.spec}: checkpoint ${id} heads no test title`);
    for (const id of titled)
      if (!ids.includes(id)) errors.push(`${j.spec}: test ${id} is not in coverage.json`);
  }
  // Every checkpoint a spec names, `_(ppl-26…`, is a registered test (FR-122).
  const specs = existsSync(at("specs"))
    ? readdirSync(at("specs"))
        .map((d) => `specs/${d}/spec.md`)
        .filter((f) => existsSync(at(f)))
    : [];
  for (const spec of specs) {
    const named = new Set(
      [...readFileSync(at(spec), "utf8").matchAll(/_\(([a-z0-9]+-\d{2})/g)].map((m) => m[1]),
    );
    for (const id of named)
      if (!seen.has(id))
        errors.push(`${spec}: checkpoint ${id} is not registered in coverage.json`);
  }

  // 3–4. Routes and source files.
  const appFiles = walk(at("app")).map(rel).filter(isSource);
  const inventory = new Set([
    ...appFiles.filter((f) => ROUTE_FILES.test(f)).map(routeOf),
    "every response",
  ]);
  const listedRoutes = new Set(journeys.flatMap((j) => j.routes ?? []));
  for (const route of inventory)
    if (!listedRoutes.has(route)) errors.push(`route ${route} is in no journey's routes`);
  for (const j of journeys)
    for (const route of j.routes ?? [])
      if (!inventory.has(route)) errors.push(`${j.spec}: route ${route} is not one the app serves`);
  const sources = new Set(journeys.flatMap((j) => j.sourceFiles ?? []));
  for (const f of appFiles)
    if (!f.endsWith("/layout.tsx") && !sources.has(f))
      errors.push(`${f} (${routeOf(f)}) is in no journey's sourceFiles`);
  for (const j of journeys)
    for (const src of j.sourceFiles ?? [])
      if (!existsSync(at(src))) errors.push(`${j.spec}: source file ${src} does not exist`);

  // 6–7. Density and reach.
  const universe = [
    ...new Set([...APP_DIRS.flatMap((d) => walk(at(d)).map(rel)), ...ALWAYS_ON]),
  ].filter((f) => existsSync(at(f)) && isSource(f) && !f.startsWith("components/ui/"));
  const seeds = ALWAYS_ON.filter((f) => existsSync(at(f)));
  for (const page of [...sources].filter((f) => f.startsWith("app/") && existsSync(at(f)))) {
    seeds.push(page);
    const parts = page.split("/");
    for (let i = 1; i < parts.length; i++)
      for (const w of WRAPPERS) {
        const wrapper = [...parts.slice(0, i), w].join("/");
        if (existsSync(at(wrapper))) seeds.push(wrapper);
      }
  }
  const reached = new Set();
  const stack = [...seeds];
  while (stack.length) {
    const f = stack.pop();
    if (reached.has(f)) continue;
    reached.add(f);
    for (const i of importsOf(root, f)) if (!reached.has(i)) stack.push(i);
  }
  const lines = universe.reduce((n, f) => n + lineCount(at(f)), 0);
  const linesReached = universe
    .filter((f) => reached.has(f))
    .reduce((n, f) => n + lineCount(at(f)), 0);
  const summary = summaryOf(registry);
  const perKloc = lines ? (1000 * summary.totalCheckpoints) / lines : 0;
  const percent = lines ? (100 * linesReached) / lines : 100;
  if (perKloc < MIN_PER_KLOC)
    errors.push(
      `${perKloc.toFixed(1)} checkpoints per 1,000 app lines (${summary.totalCheckpoints} for ${lines}); the floor is ${MIN_PER_KLOC}`,
    );
  if (percent < MIN_REACH)
    errors.push(
      `the visited pages reach ${percent.toFixed(1)} % of app lines; the floor is ${MIN_REACH} %`,
    );

  // 8. Generated parts.
  if (JSON.stringify(registry.summary) !== JSON.stringify(summary))
    errors.push(`coverage.json's summary is stale: run with --write`);
  const md = existsSync(at("e2e/COVERAGE.md")) ? readFileSync(at("e2e/COVERAGE.md"), "utf8") : "";
  if (md !== renderMarkdown(registry)) errors.push(`e2e/COVERAGE.md is stale: run with --write`);

  return {
    errors,
    journeys: journeys.length,
    checkpoints: summary.totalCheckpoints,
    routes: inventory.size,
    perKloc,
    percent,
    unreached: universe.filter((f) => !reached.has(f)),
  };
}

const git = (root, args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** Check 5: the counts at the merge base with `base`, never fewer now. */
export function regressions(root, base) {
  if (!base)
    return ["BASE_BRANCH is unset: run with BASE_BRANCH=<remote>/revamp (CI passes origin/<base>)"];
  let before;
  try {
    git(root, ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
  } catch {
    return [`BASE_BRANCH '${base}' does not resolve to a commit: fetch it first`];
  }
  try {
    const mergeBase = git(root, ["merge-base", base, "HEAD"]).trim();
    before = JSON.parse(git(root, ["show", `${mergeBase}:e2e/coverage.json`]));
  } catch {
    return [`BASE_BRANCH '${base}' shares no history with HEAD, or has no e2e/coverage.json`];
  }
  const now = JSON.parse(readFileSync(join(root, "e2e/coverage.json"), "utf8"));
  const [b, n] = [summaryOf(before), summaryOf(now)];
  const errors = [];
  if (n.totalCheckpoints < b.totalCheckpoints)
    errors.push(
      `checkpoints dropped ${b.totalCheckpoints} → ${n.totalCheckpoints}: mark retired ones deprecated`,
    );
  if (n.totalJourneys < b.totalJourneys)
    errors.push(`journeys dropped ${b.totalJourneys} → ${n.totalJourneys}`);
  return errors;
}

function write(root) {
  const path = join(root, "e2e/coverage.json");
  const registry = JSON.parse(readFileSync(path, "utf8"));
  const { journeys, ...rest } = registry;
  const next = {
    ...rest,
    lastUpdated: new Date().toISOString().slice(0, 10),
    summary: summaryOf(registry),
    journeys,
  };
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
  // The repo's formatter puts short arrays on one line; format:check holds the file to it.
  execFileSync(join(root, "node_modules/.bin/oxfmt"), ["e2e/coverage.json"], { cwd: root });
  writeFileSync(join(root, "e2e/COVERAGE.md"), renderMarkdown(next));
}

function main() {
  // A mistyped flag would skip its check without a word.
  const unknown = process.argv.slice(2).filter((a) => !["--no-regress", "--write"].includes(a));
  if (unknown.length) {
    console.error(`Unknown argument ${unknown.join(" ")}: the flags are --no-regress and --write`);
    process.exit(2);
  }
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  if (!existsSync(join(root, "e2e/coverage.json"))) {
    console.error("e2e/coverage.json not found");
    process.exit(2);
  }
  if (process.argv.includes("--write")) write(root);
  const r = check(root);
  const errors = [
    ...r.errors,
    ...(process.argv.includes("--no-regress") ? regressions(root, process.env.BASE_BRANCH) : []),
  ];
  console.log(
    `journey registry · ${r.journeys} journeys · ${r.checkpoints} checkpoints (${r.perKloc.toFixed(1)} per 1,000 app lines, floor ${MIN_PER_KLOC}) · ${r.routes} routes · ${r.percent.toFixed(1)} % of app lines reached (floor ${MIN_REACH} %)`,
  );
  for (const f of r.unreached) console.log(`  unreached: ${f}`);
  for (const e of errors) console.error(`✗ ${e}`);
  if (errors.length) {
    console.error(`\njourney registry check FAILED: ${errors.length} problem(s)`);
    process.exit(1);
  }
  console.log("journey registry check passed");
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
