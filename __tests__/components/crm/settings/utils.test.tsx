import { describe, expect, it } from "vitest";
import { codeOf, slugify, wholeNumber } from "@/components/crm/settings/utils";

describe("settings utils", () => {
  it("derives a code from a name, accents folded and dashes trimmed", () => {
    expect(slugify("  New Business Pipeline! ")).toBe("new-business-pipeline");
    expect(slugify("Référral — Partners")).toBe("referral-partners");
    expect(slugify("a".repeat(49) + " b")).toBe("a".repeat(49));
  });

  it("keeps a typed code as typed: dashes and underscores stay, the rest goes", () => {
    expect(codeOf("Key-Accounts_EU!-")).toBe("key-accounts_eu-");
    expect(codeOf("x".repeat(60))).toHaveLength(50);
  });

  it("reads a whole number within bounds, refusing anything else", () => {
    expect(wholeNumber(" 12 ")).toBe(12);
    expect(wholeNumber("0")).toBe(0);
    expect(wholeNumber("100", 100)).toBe(100);
    for (const refused of ["", "12.6", "-3", "1e2", "abc"]) expect(wholeNumber(refused)).toBeNull();
    expect(wholeNumber("101", 100)).toBeNull();
  });
});
