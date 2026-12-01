#!/usr/bin/env node
/**
 * pnpm copy:check — the one English catalog, and no copy outside it (constitution V, FR-110).
 *
 * Fails on:
 *   - a literal key used with a translator but missing from messages/en.json
 *   - an empty value, "tenant", "company" or "companies", an ASCII apostrophe or "..."
 *   - copy hard-coded under app/ and components/: letters in JSX text, in an aria-label, title,
 *     placeholder or alt string, or in a toast(…) message, beyond scripts/copy-baseline.json
 *   - a baseline entry that no longer offends, so the baseline only shrinks
 *
 *   node scripts/check-copy.mjs            # the check
 *   node scripts/check-copy.mjs --record   # writes the baseline, only when there is none
 */
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const BASELINE = "scripts/copy-baseline.json";
const COPY_DIRS = ["app", "components"];
const KEY_DIRS = ["app", "components", "hooks", "providers", "lib", "i18n"];
const COPY_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt"]);
const TRANSLATORS = new Set(["useTranslations", "getTranslations"]);
const LETTER = /\p{L}/u;
const FORBIDDEN = [/\btenant/i, /\bcompan(y|ies)\b/i];

const walkFiles = (root, dir) =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walkFiles(root, join(dir, e.name))
          : /\.tsx?$/.test(e.name) && !/\.(test|spec)\.|\.d\.ts$/.test(e.name)
            ? [join(dir, e.name).split("\\").join("/")]
            : [],
      )
    : [];

function flatten(obj, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    out.set(key, v);
    if (v && typeof v === "object") flatten(v, key, out);
  }
  return out;
}

/** Next's own SWC parser: the copy is read from the syntax tree, not guessed by pattern. */
async function parser() {
  const { loadBindings, parse } = createRequire(import.meta.url)("next/dist/build/swc/index.js");
  await loadBindings();
  return (file, src) => parse(src, { filename: file, isModule: true });
}

function visit(node, fn) {
  if (Array.isArray(node)) for (const n of node) visit(n, fn);
  else if (node && typeof node === "object") {
    if (node.type) fn(node);
    for (const v of Object.values(node)) if (v && typeof v === "object") visit(v, fn);
  }
}

const literalText = (n) =>
  n?.type === "StringLiteral"
    ? n.value
    : n?.type === "TemplateLiteral"
      ? n.quasis.map((q) => q.cooked ?? q.raw).join("…")
      : n?.type === "JSXExpressionContainer"
        ? literalText(n.expression)
        : undefined;

const calleeName = (c) =>
  c?.type === "Identifier"
    ? { name: c.value }
    : c?.type === "MemberExpression" && c.object.type === "Identifier"
      ? { name: c.object.value, member: c.property.value }
      : undefined;

const tidy = (s) => s.replace(/\s+/g, " ").trim();

/** Copy written into the file: JSX text, the four attributes, and toast messages. */
function hardCoded(ast) {
  const found = new Set();
  visit(ast, (n) => {
    if (n.type === "JSXText" && LETTER.test(n.value)) found.add(tidy(n.value));
    if (n.type === "JSXAttribute" && COPY_ATTRIBUTES.has(n.name?.value)) {
      const text = literalText(n.value);
      if (text && LETTER.test(text)) found.add(tidy(text));
    }
    if (n.type === "CallExpression" && calleeName(n.callee)?.name === "toast") {
      const text = literalText(n.arguments[0]?.expression);
      if (text && LETTER.test(text)) found.add(tidy(text));
    }
  });
  return [...found].sort();
}

/** Literal keys handed to a translator, each under the namespace of the nearest binding. */
function usedKeys(ast) {
  const bindings = []; // { name, at, namespace }: namespace null when it isn't a translator
  const calls = [];
  visit(ast, (n) => {
    if (n.type === "VariableDeclarator" && n.id.type === "Identifier") {
      const init = n.init?.type === "AwaitExpression" ? n.init.argument : n.init;
      let namespace = null;
      if (init?.type === "CallExpression" && TRANSLATORS.has(calleeName(init.callee)?.name)) {
        const arg = init.arguments[0]?.expression;
        namespace =
          arg?.type === "StringLiteral"
            ? arg.value
            : arg?.type === "ObjectExpression"
              ? (arg.properties.find((p) => p.key?.value === "namespace")?.value?.value ?? "")
              : "";
      }
      bindings.push({ name: n.id.value, at: n.span.start, namespace });
    }
    for (const param of n.params ?? [])
      visit(param, (p) => {
        if (p.type === "Identifier")
          bindings.push({ name: p.value, at: p.span.start, namespace: null });
      });
    if (n.type === "CallExpression") {
      const callee = calleeName(n.callee);
      const arg = n.arguments[0]?.expression;
      if (callee && arg?.type === "StringLiteral" && callee.member !== "has")
        calls.push({ ...callee, key: arg.value, at: n.span.start });
    }
  });
  const keys = [];
  for (const call of calls) {
    const binding = bindings
      .filter((b) => b.name === call.name && b.at <= call.at)
      .sort((a, b) => b.at - a.at)[0];
    if (!binding || binding.namespace === null) continue;
    if (call.member && !["rich", "markup", "raw"].includes(call.member)) continue;
    const key = binding.namespace ? `${binding.namespace}.${call.key}` : call.key;
    keys.push({ key, raw: call.member === "raw" });
  }
  return keys;
}

export async function checkCopy(root, { record = false } = {}) {
  const errors = [];
  const catalog = flatten(JSON.parse(readFileSync(join(root, "messages/en.json"), "utf8")));
  for (const [key, value] of catalog) {
    if (value && typeof value === "object") continue;
    if (typeof value !== "string" || value === "") errors.push(`messages/en.json: ${key} is empty`);
    else if (FORBIDDEN.some((re) => re.test(value)))
      errors.push(`messages/en.json: ${key} says "tenant" or "company": ${value}`);
    else if (value.includes("'")) errors.push(`messages/en.json: ${key} has an ASCII apostrophe`);
    else if (value.includes("...")) errors.push(`messages/en.json: ${key} has "..." for "…"`);
  }

  const parse = await parser();
  const offenders = {};
  const files = [...new Set([...KEY_DIRS, ...COPY_DIRS].flatMap((d) => walkFiles(root, d)))];
  for (const file of files.sort()) {
    const ast = await parse(file, readFileSync(join(root, file), "utf8"));
    for (const { key, raw } of usedKeys(ast)) {
      const value = catalog.get(key);
      if (value === undefined || (!raw && typeof value !== "string"))
        errors.push(`${file}: the key ${key} is not in messages/en.json`);
    }
    if (COPY_DIRS.some((d) => file.startsWith(`${d}/`))) {
      const copy = hardCoded(ast);
      if (copy.length) offenders[file] = copy;
    }
  }

  const baselinePath = join(root, BASELINE);
  if (record) {
    if (existsSync(baselinePath)) {
      errors.push(`${BASELINE} exists: the baseline only shrinks, so it is never recorded again`);
      return { errors, offenders };
    }
    writeFileSync(baselinePath, `${JSON.stringify(offenders, null, 2)}\n`);
    return { errors, offenders, recorded: true };
  }
  if (!existsSync(baselinePath)) {
    errors.push(`${BASELINE} is missing (record it once with --record)`);
    return { errors, offenders };
  }
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  for (const [file, copy] of Object.entries(offenders)) {
    const allowed = new Set(baseline[file] ?? []);
    for (const text of copy)
      if (!allowed.has(text))
        errors.push(`${file}: hard-coded copy "${text}"; move it to messages/en.json`);
  }
  for (const [file, copy] of Object.entries(baseline)) {
    const current = new Set(offenders[file] ?? []);
    for (const text of copy)
      if (!current.has(text))
        errors.push(`${BASELINE}: ${file} no longer has "${text}"; drop it from the baseline`);
  }
  return { errors, offenders };
}

async function main() {
  const unknown = process.argv.slice(2).filter((a) => a !== "--record");
  if (unknown.length) {
    console.error(`Unknown argument ${unknown.join(" ")}: the one flag is --record`);
    process.exit(2);
  }
  const root = join(fileURLToPath(import.meta.url), "..", "..");
  const { errors, offenders, recorded } = await checkCopy(root, {
    record: process.argv.includes("--record"),
  });
  for (const e of errors) console.error(`✗ ${e}`);
  const count = Object.values(offenders).flat().length;
  if (recorded) console.log(`Recorded ${count} hard-coded strings in ${BASELINE}.`);
  if (errors.length) {
    console.error(`\ncopy check FAILED: ${errors.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    `copy check passed: ${count} baselined strings left in ${relative(root, join(root, BASELINE))}`,
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  await main();
