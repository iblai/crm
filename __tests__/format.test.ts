import { addDays } from "date-fns";
import { describe, expect, it } from "vitest";

import {
  avatarColor,
  contrastText,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatHistoryValue,
  formatRelative,
  formatTime,
  initials,
  isEmail,
  isOverdue,
  isPhone,
  scheduleState,
  sortStages,
  tagStyle,
  toDate,
  truncate,
} from "../lib/crm/format";

/** Noon today / tomorrow, so the assertions never straddle midnight. */
function atNoon(offsetDays = 0) {
  const d = addDays(new Date(), offsetDays);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

describe("formatCurrency", () => {
  it("drops the cents on whole amounts", () => {
    expect(formatCurrency("1500.00")).toBe("$1,500");
    expect(formatCurrency(1500)).toBe("$1,500");
  });

  it("keeps two decimals when the amount has cents", () => {
    expect(formatCurrency("1500.50")).toBe("$1,500.50");
    expect(formatCurrency(0.5)).toBe("$0.50");
  });

  it("honors the currency code", () => {
    expect(formatCurrency("1234.56", "EUR")).toBe("€1,234.56");
  });

  it("falls back to USD for an empty currency", () => {
    expect(formatCurrency(10, "")).toBe("$10");
  });

  it("returns an em dash for values that are not numbers", () => {
    expect(formatCurrency("not-a-number")).toBe("—");
    expect(formatCurrency(Number.NaN)).toBe("—");
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("treats null and undefined as zero", () => {
    expect(formatCurrency(null)).toBe("$0");
    expect(formatCurrency(undefined)).toBe("$0");
  });

  it("degrades gracefully for an invalid currency code", () => {
    expect(formatCurrency(12, "NOT_A_CODE")).toBe("NOT_A_CODE 12.00");
  });
});

describe("formatCompactCurrency", () => {
  it("compacts large amounts", () => {
    expect(formatCompactCurrency(1_500_000)).toBe("$1.5M");
    expect(formatCompactCurrency(12_000)).toBe("$12K");
  });

  it("leaves small amounts readable", () => {
    expect(formatCompactCurrency(950)).toBe("$950");
  });

  it("degrades gracefully for an invalid currency code", () => {
    expect(formatCompactCurrency(1200, "NOT_A_CODE")).toBe("NOT_A_CODE 1200");
  });
});

describe("scheduleState", () => {
  it("is unscheduled with no date", () => {
    expect(scheduleState(undefined)).toEqual({ kind: "unscheduled", date: null });
    expect(scheduleState(null)).toEqual({ kind: "unscheduled", date: null });
    expect(scheduleState("")).toEqual({ kind: "unscheduled", date: null });
  });

  it("recognises today and tomorrow", () => {
    expect(scheduleState(atNoon(0)).kind).toBe("today");
    expect(scheduleState(atNoon(1)).kind).toBe("tomorrow");
  });

  it("marks a past, open item as overdue but not a done one", () => {
    expect(scheduleState("2020-01-02T12:00:00.000Z").kind).toBe("overdue");
    expect(scheduleState("2020-01-02T12:00:00.000Z", true).kind).toBe("date");
  });

  it("returns the parsed date for a future item", () => {
    const future = atNoon(30);
    const state = scheduleState(future);
    expect(state.kind).toBe("date");
    expect(state.date?.toISOString()).toBe(future);
  });
});

describe("formatDate / formatDateTime / formatRelative", () => {
  it("formats in the given locale", () => {
    expect(formatDate("2026-09-03T12:00:00.000Z", "en-US")).toBe("Sep 3, 2026");
    expect(formatDate("2026-09-03T12:00:00.000Z", "fr-FR")).toBe("3 sept. 2026");
    expect(formatDateTime("2026-09-03T12:30:00.000Z", "en-US")).toContain("Sep 3, 2026");
  });

  it("returns an em dash for nothing", () => {
    expect(formatDate(null, "en-US")).toBe("—");
    expect(formatRelative(undefined, "en-US")).toBe("—");
  });

  it("picks the largest fitting unit, relative to now", () => {
    const now = new Date("2026-09-03T12:00:00.000Z");
    expect(formatRelative("2026-09-01T12:00:00.000Z", "en-US", now)).toBe("2 days ago");
    expect(formatRelative("2026-09-03T14:00:00.000Z", "en-US", now)).toBe("in 2 hours");
    expect(formatRelative("2026-09-03T12:00:10.000Z", "en-US", now)).toBe("now");
    expect(formatRelative("2026-08-31T12:00:00.000Z", "es-ES", now)).toBe("hace 3 días");
  });
});

describe("formatHistoryValue", () => {
  it("reads the audit log's zoneless stamp as UTC, shown in the reader's zone", () => {
    const tz = process.env.TZ;
    process.env.TZ = "Asia/Singapore";
    try {
      // 18:38 UTC is 02:38 the next day in Singapore; read as local it would stay Oct 30.
      expect(formatHistoryValue("2026-10-30 18:38:05.243985", "en-US")).toContain("Oct 31, 2026");
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });

  it("keeps a date a date, names codes and ids, and leaves the rest as written", () => {
    expect(formatHistoryValue("2026-11-15", "en-US")).toBe("Nov 15, 2026");
    expect(formatHistoryValue("qualified", "en-US", (v) => v.toUpperCase())).toBe("QUALIFIED");
    expect(formatHistoryValue("8480", "en-US", () => undefined)).toBe("8480");
    expect(formatHistoryValue("Bad timing", "en-US")).toBe("Bad timing");
  });

  it("shows a list as its items, as JSON or as the DM's Python repr writes it (FR-044)", () => {
    expect(formatHistoryValue('["a@x.example", "b@y.example"]', "en-US")).toBe(
      "a@x.example, b@y.example",
    );
    expect(formatHistoryValue("['+1 555 0100', '+1 555 0101']", "en-US")).toBe(
      "+1 555 0100, +1 555 0101",
    );
    expect(
      formatHistoryValue("[{'label': 'work', 'email': 'g@fleet.example', 'note': None}]", "en-US"),
    ).toBe("work: g@fleet.example");
    expect(formatHistoryValue("[]", "en-US")).toBeNull();
    // Brackets that aren't a list read as written.
    expect(formatHistoryValue("[Draft] O'Brien's renewal", "en-US")).toBe(
      "[Draft] O'Brien's renewal",
    );
    expect(formatHistoryValue('[{"a": 1}', "en-US")).toBe('[{"a": 1}');
    expect(formatHistoryValue('[1, "x"]', "en-US")).toBe("1, x");
  });

  it("shows an address as its parts in reading order, not as JSON", () => {
    expect(
      formatHistoryValue('{"country": "US", "city": "Testburg", "state": "CA"}', "en-US"),
    ).toBe("Testburg, CA, US");
    expect(
      formatHistoryValue(
        "{'street': '1 Main St', 'city': 'Testville', 'zone': 'B', 'country': None}",
        "en-US",
      ),
    ).toBe("1 Main St, Testville, B");
    expect(formatHistoryValue("{}", "en-US")).toBeNull();
    // Braces that aren't an object read as written.
    expect(formatHistoryValue("{draft} renewal", "en-US")).toBe("{draft} renewal");
    expect(formatHistoryValue('{"a": 1', "en-US")).toBe('{"a": 1');
  });

  it("reads None and an empty string as no value", () => {
    expect(formatHistoryValue("None", "en-US")).toBeNull();
    expect(formatHistoryValue("", "en-US")).toBeNull();
  });
});

describe("initials", () => {
  it("uses the first and last name", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  Ada   Byron   King  ")).toBe("AK");
  });

  it("uses the first two letters of a single name", () => {
    expect(initials("Ada")).toBe("AD");
    expect(initials("x")).toBe("X");
  });

  it("takes whole characters from the words that start with a letter (ppl-30)", () => {
    expect(initials("🚀 Rocket Team")).toBe("RT");
    expect(initials("Ada 🚀")).toBe("AD");
    expect(initials("José Ñúñez")).toBe("JÑ");
    expect(initials("Zoë")).toBe("ZO");
    expect(initials("李小龍")).toBe("李小");
    expect(initials("e\u0301mile zola")).toBe("E\u0301Z");
    // No word starts with a letter: whole emoji, never half of one.
    expect(initials("🚀🎉 ✨")).toBe("🚀✨");
  });

  it("falls back to a question mark", () => {
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
    expect(initials(undefined)).toBe("?");
    expect(initials("   ")).toBe("?");
  });
});

describe("avatarColor", () => {
  it("is stable for the same seed", () => {
    expect(avatarColor("acme-inc")).toBe(avatarColor("acme-inc"));
    expect(avatarColor(42)).toBe(avatarColor(42));
  });

  it("always returns a palette hex", () => {
    const seeds: Array<string | number | null | undefined> = [
      "a",
      "bb",
      "ccc",
      1,
      2,
      3,
      null,
      undefined,
    ];
    for (const seed of seeds) {
      expect(avatarColor(seed)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("spreads different seeds across the palette", () => {
    const seen = new Set(
      ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta"].map((s) =>
        avatarColor(s),
      ),
    );
    expect(seen.size).toBeGreaterThan(1);
  });

  it("only picks colours white initials read on at 4.5:1 or more (WCAG AA)", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const palette = new Set(Array.from({ length: 400 }, (_, i) => avatarColor(`seed-${i}`)));
    expect(palette.size).toBe(8);
    for (const color of palette)
      expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("contrastText", () => {
  it("picks dark text on light backgrounds", () => {
    expect(contrastText("#ffffff")).toBe("#111827");
    expect(contrastText("#ffff00")).toBe("#111827");
  });

  it("picks white text on dark backgrounds", () => {
    expect(contrastText("#0058cc")).toBe("#ffffff");
    expect(contrastText("#000000")).toBe("#ffffff");
  });

  it("accepts uppercase hex", () => {
    expect(contrastText("#0058CC")).toBe("#ffffff");
  });

  it("falls back to dark text for anything that is not a 6-digit hex", () => {
    expect(contrastText(undefined)).toBe("#111827");
    expect(contrastText("")).toBe("#111827");
    expect(contrastText("#fff")).toBe("#111827");
    expect(contrastText("rebeccapurple")).toBe("#111827");
  });
});

describe("tagStyle", () => {
  it("tints the background and border, and leaves the text to the page, readable on any tint", () => {
    expect(tagStyle({ color: "#eab308" })).toEqual({
      backgroundColor: "#eab3081f",
      borderColor: "#eab30855",
    });
  });

  it("falls back to grey for a bad hex", () => {
    expect(tagStyle({ color: "blue" })).toEqual({
      backgroundColor: "#8888881f",
      borderColor: "#88888855",
    });
    expect(tagStyle({ color: "" }).backgroundColor).toBe("#8888881f");
    expect(tagStyle({ color: "#12345" }).backgroundColor).toBe("#8888881f");
  });
});

describe("sortStages", () => {
  it("orders by sort_order then id", () => {
    const stages = [
      { id: 3, sort_order: 2 },
      { id: 1, sort_order: 0 },
      { id: 2, sort_order: 2 },
    ];
    expect(sortStages(stages).map((s) => s.id)).toEqual([1, 2, 3]);
  });

  it("treats a missing sort_order as 0", () => {
    const stages = [{ id: 9, sort_order: 1 }, { id: 4 }];
    expect(sortStages(stages).map((s) => s.id)).toEqual([4, 9]);
  });

  it("does not mutate the input", () => {
    const stages = [
      { id: 2, sort_order: 1 },
      { id: 1, sort_order: 0 },
    ];
    const sorted = sortStages(stages);
    expect(stages.map((s) => s.id)).toEqual([2, 1]);
    expect(sorted).not.toBe(stages);
  });
});

describe("truncate", () => {
  it("leaves short strings alone", () => {
    expect(truncate("short")).toBe("short");
    expect(truncate("exactly-ten", 11)).toBe("exactly-ten");
  });

  it("ellipsizes longer strings to the max length", () => {
    const long = "a".repeat(70);
    const out = truncate(long);
    expect(out).toHaveLength(60);
    expect(out.endsWith("…")).toBe(true);
  });

  it("respects a custom max", () => {
    expect(truncate("abcdefgh", 4)).toBe("abc…");
  });

  it("cuts on whole characters, never half an emoji", () => {
    expect(truncate("🚀🚀🚀🚀", 3)).toBe("🚀🚀…");
    expect(truncate("🚀🚀", 2)).toBe("🚀🚀");
  });

  it("returns an empty string for nothing", () => {
    expect(truncate(undefined)).toBe("");
    expect(truncate(null)).toBe("");
    expect(truncate("")).toBe("");
  });
});

describe("formatting in English, whatever the browser's locale (FR-112)", () => {
  it("formats dates, times and amounts in English by default", () => {
    const at = "2026-03-04T15:05:00Z";
    expect(formatDate(at, undefined, { timeZone: "UTC", dateStyle: "medium" })).toBe("Mar 4, 2026");
    expect(formatTime(at)).toMatch(/^\d{1,2}:\d{2}\s?[AP]M$/);
    expect(formatCurrency(1234.5, "EUR")).toBe("€1,234.50");
  });

  it("reads no date from a value that isn't a string", () => {
    expect(toDate(123 as unknown as string)).toBeNull();
  });
});

describe("isOverdue", () => {
  const now = new Date("2026-03-04T12:00:00Z");
  it("is an open deal whose expected close date has passed", () => {
    expect(isOverdue("2026-03-01", "open", now)).toBe(true);
    expect(isOverdue("2026-03-01", undefined, now)).toBe(true);
    expect(isOverdue("2026-03-09", "open", now)).toBe(false);
    expect(isOverdue("2026-03-01", "won", now)).toBe(false);
    expect(isOverdue(null, "open", now)).toBe(false);
  });
});

describe("isEmail and isPhone (FR-034, FR-035)", () => {
  it("takes an address with one @ and a dotted domain, and a phone with a digit", () => {
    for (const ok of ["ada@example.com", " a.b+c@x.co.uk "]) expect(isEmail(ok)).toBe(true);
    for (const bad of ["ada@", "ada@example", "ada example@x.io", "@x.io", "a@b@c.io"])
      expect(isEmail(bad)).toBe(false);
    expect(isPhone("+1 (555) 0100")).toBe(true);
    expect(isPhone("call me")).toBe(false);
  });
});
