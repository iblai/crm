#!/usr/bin/env node
/**
 * pnpm copy:check — the one English catalog, and no copy outside it (constitution V, FR-110).
 *
 * Fails on:
 *   - a literal key used with a translator but missing from messages/en.json
 *   - a key no code reaches: none names it, as a literal, a template's prefix, or a literal in a
 *     file that hands its translator a value; a translator passed on, asked `has` of a value or
 *     given a parameter reaches its whole namespace (keys built at runtime, as History's)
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

/** The names a parameter pattern binds: never an identifier inside a default value. */
const boundNames = (p) =>
  !p
    ? []
    : p.type === "Identifier"
      ? [p]
      : p.type === "Parameter"
        ? boundNames(p.pat)
        : p.type === "AssignmentPattern"
          ? boundNames(p.left)
          : p.type === "RestElement"
            ? boundNames(p.argument)
            : p.type === "ArrayPattern"
              ? p.elements.flatMap(boundNames)
              : p.type === "ObjectPattern"
                ? p.properties.flatMap((q) =>
                    q.type === "AssignmentPatternProperty"
                      ? [q.key]
                      : boundNames(q.value ?? q.argument),
                  )
                : [];

/** Keys handed to a translator, each under the namespace of the nearest binding: literal keys,
 * template prefixes, and the namespaces given a value, whose keys may be any literal in the file. */
function usedKeys(ast) {
  const bindings = []; // { name, at, namespace }: namespace null when it isn't a translator
  const calls = [];
  const passed = []; // identifiers handed to a call: a translator among them escapes
  const literals = new Set();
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
      for (const p of boundNames(param))
        bindings.push({ name: p.value, at: p.span.start, namespace: null, param: true });
    if (n.type === "StringLiteral") literals.add(n.value);
    if (n.type === "CallExpression") {
      const callee = calleeName(n.callee);
      const arg = n.arguments[0]?.expression;
      if (callee && arg) calls.push({ ...callee, arg, at: n.span.start });
      for (const a of n.arguments)
        if (a.expression?.type === "Identifier")
          passed.push({ name: a.expression.value, at: n.span.start });
    }
  });
  const keys = [];
  const prefixes = [];
  const dynamic = new Set();
  const escaped = new Set();
  const under = (namespace, key) => (namespace ? `${namespace}.${key}` : key);
  const bound = (name, at) =>
    bindings.filter((b) => b.name === name && b.at <= at).sort((a, b) => b.at - a.at)[0];
  for (const { name, at } of passed) {
    const binding = bound(name, at);
    if (binding?.namespace) escaped.add(binding.namespace);
  }
  for (const call of calls) {
    const binding = bound(call.name, call.at);
    if (!binding || binding.namespace === null) continue;
    if (call.member && !["rich", "markup", "raw", "has"].includes(call.member)) continue;
    if (call.arg.type === "StringLiteral") {
      // `has` asks whether a key exists: a guard, never a key that must.
      if (call.member !== "has")
        keys.push({ key: under(binding.namespace, call.arg.value), raw: call.member === "raw" });
    } else if (call.arg.type === "TemplateLiteral") {
      prefixes.push(under(binding.namespace, call.arg.quasis[0].cooked ?? call.arg.quasis[0].raw));
    } else if (
      call.member === "has" ||
      (call.arg.type === "Identifier" && bound(call.arg.value, call.at)?.param)
    ) {
      // A key built at runtime, or handed in by the caller: the whole namespace is in reach.
      if (binding.namespace) escaped.add(binding.namespace);
    } else dynamic.add(binding.namespace);
  }
  const reached = [...dynamic].flatMap((ns) => [...literals].map((l) => under(ns, l)));
  return { keys, prefixes, reached, escaped: [...escaped] };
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
  const reached = new Set();
  const branches = new Set();
  const prefixes = [];
  const files = [...new Set([...KEY_DIRS, ...COPY_DIRS].flatMap((d) => walkFiles(root, d)))];
  for (const file of files.sort()) {
    const ast = await parse(file, readFileSync(join(root, file), "utf8"));
    const used = usedKeys(ast);
    for (const { key, raw } of used.keys) {
      const value = catalog.get(key);
      if (value === undefined || (!raw && typeof value !== "string"))
        errors.push(`${file}: the key ${key} is not in messages/en.json`);
      (raw ? branches : reached).add(key);
    }
    for (const key of used.reached) reached.add(key);
    for (const namespace of used.escaped) branches.add(namespace);
    prefixes.push(...used.prefixes);
    if (COPY_DIRS.some((d) => file.startsWith(`${d}/`))) {
      const copy = hardCoded(ast);
      if (copy.length) offenders[file] = copy;
    }
  }

  for (const [key, value] of catalog) {
    if (typeof value !== "string" || reached.has(key)) continue;
    // A raw read takes a whole branch; a template reaches every key under its prefix.
    const branch = key
      .split(".")
      .some((_, i, parts) => i && branches.has(parts.slice(0, i).join(".")));
    if (!branch && !prefixes.some((p) => key.startsWith(p)))
      errors.push(`messages/en.json: ${key} is used by no code; drop it`);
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
