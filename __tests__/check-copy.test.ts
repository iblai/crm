import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkCopy } from "../scripts/check-copy.mjs";

let root: string;
const write = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
const catalog = (messages: object) => write("messages/en.json", JSON.stringify(messages));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "check-copy-"));
  mkdirSync(join(root, "scripts"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the catalog", () => {
  it("fails on empty values, banned words, ASCII apostrophes and three dots", async () => {
    catalog({
      a: {
        empty: "",
        tenant: "Your tenant",
        company: "Companies",
        apostrophe: "Don't",
        dots: "Wait...",
      },
      fine: "Don’t wait…",
    });
    write("scripts/copy-baseline.json", "{}");
    const { errors } = await checkCopy(root);
    expect(errors.filter((e) => !e.endsWith("is used by no code; drop it"))).toEqual([
      "messages/en.json: a.empty is empty",
      'messages/en.json: a.tenant says "tenant" or "company": Your tenant',
      'messages/en.json: a.company says "tenant" or "company": Companies',
      "messages/en.json: a.apostrophe has an ASCII apostrophe",
      'messages/en.json: a.dots has "..." for "…"',
    ]);
  });
});

describe("keys", () => {
  it("fails on a literal key missing under its translator's namespace", async () => {
    catalog({ people: { title: "People", list: { one: "x" } }, root: "Root" });
    write("scripts/copy-baseline.json", "{}");
    write(
      "components/a.tsx",
      `import { useTranslations } from "next-intl";
       export function A() {
         const t = useTranslations("people");
         return <p title={t("title")}>{t("nope")}{t.rich("title")}{t.has("absent") ? 1 : 0}{t.raw("list")}</p>;
       }
       function helper(t: (k: string) => string) { return t("not.a.key"); }
       export async function B() {
         const t = await getTranslations();
         const u = await getTranslations({ locale: "en", namespace: "people" });
         return t("root") + u("gone") + t("list");
       }`,
    );
    const { errors } = await checkCopy(root);
    expect(errors).toEqual([
      "components/a.tsx: the key people.nope is not in messages/en.json",
      "components/a.tsx: the key people.gone is not in messages/en.json",
      "components/a.tsx: the key list is not in messages/en.json",
    ]);
  });
});

describe("unused keys (FR-110)", () => {
  it("fails on a key no code reaches, and follows keys built at runtime", async () => {
    catalog({
      people: { title: "People", gone: "Gone", picked: { a: "A", b: "B" } },
      range: { today: "Today", week: "Week" },
      fields: { deals: { title: "Title" } },
      errors: { taken: "Taken" },
      names: { owner: "User #{id}" },
      list: { one: "One" },
    });
    write("scripts/copy-baseline.json", "{}");
    write(
      "components/a.tsx",
      `import { useTranslations } from "next-intl";
       const KEYS = ["picked.a"] as const;
       export function A({ field, value = tl("x") }: { field: string; value?: string }) {
         const t = useTranslations("people");
         const tr = useTranslations("range");
         const tf = useTranslations("fields");
         const te = useTranslations("errors");
         const tn = useTranslations("names");
         const tl = useTranslations("list");
         const say = (key: string) => te(key);
         const key = \`deals.\${field}\`;
         return <p>{t("title")}{t(KEYS[0])}{tr(\`week\`)}{tf.has(key) ? tf(key) : field}{say("x")}{label(tn)}{tl("one")}</p>;
       }`,
    );
    const { errors } = await checkCopy(root);
    expect(errors).toEqual([
      "messages/en.json: people.gone is used by no code; drop it",
      "messages/en.json: people.picked.b is used by no code; drop it",
      "messages/en.json: range.today is used by no code; drop it",
    ]);
  });
});

describe("hard-coded copy", () => {
  const component = (text: string) =>
    write(
      "app/page.tsx",
      `export default function Page() {
         toast.error("Saved");
         toast(\`Hi \${name}\`);
         return <div aria-label="Close" title={label} alt={"Logo"}>{text}  ${text}  · 3</div>;
       }`,
    );

  it("records the offenders once, then holds them to the baseline", async () => {
    catalog({});
    component("Hello\n   world");
    expect((await checkCopy(root)).errors).toEqual([
      "scripts/copy-baseline.json is missing (record it once with --record)",
    ]);

    const recorded = await checkCopy(root, { record: true });
    expect(recorded.recorded).toBe(true);
    const baseline = JSON.parse(readFileSync(join(root, "scripts/copy-baseline.json"), "utf8"));
    expect(baseline).toEqual({
      "app/page.tsx": ["Close", "Hello world · 3", "Hi …", "Logo", "Saved"],
    });
    expect((await checkCopy(root)).errors).toEqual([]);
    expect((await checkCopy(root, { record: true })).errors).toEqual([
      "scripts/copy-baseline.json exists: the baseline only shrinks, so it is never recorded again",
    ]);

    component("Goodbye");
    expect((await checkCopy(root)).errors).toEqual([
      'app/page.tsx: hard-coded copy "Goodbye · 3"; move it to messages/en.json',
      'scripts/copy-baseline.json: app/page.tsx no longer has "Hello world · 3"; drop it from the baseline',
    ]);
  });
});
