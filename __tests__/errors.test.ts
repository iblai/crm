import { afterEach, describe, expect, it } from "vitest";

import { detailFromBody, errorNotice, protectedCount, setErrorWords } from "../lib/crm/errors";

describe("detailFromBody", () => {
  it("reads the DM's detail, as a string or a list", () => {
    expect(detailFromBody({ detail: "Not found." })).toBe("Not found.");
    expect(detailFromBody({ detail: ["Pass exactly one of", "person"] })).toBe(
      "Pass exactly one of person",
    );
    expect(detailFromBody({ message: "Throttled." })).toBe("Throttled.");
    expect(detailFromBody({ error: "Bad gateway." })).toBe("Bad gateway.");
  });

  it("names the field of a DRF field error", () => {
    expect(detailFromBody({ name: ["This field is required."] })).toBe(
      "name: This field is required.",
    );
  });

  it("says nothing for an HTML page or an empty body", () => {
    expect(detailFromBody("<html>500</html>")).toBe("");
    expect(detailFromBody(undefined)).toBe("");
    expect(detailFromBody({})).toBe("");
  });

  describe("with the locale's words installed", () => {
    afterEach(() => setErrorWords(undefined));
    const words = (labels: Record<string, string>) =>
      setErrorWords({
        label: (field) => labels[field],
        message: (key, { max }) => `<${key}${max ? ` ${max}` : ""}>`,
      });

    it("gives the field its label and the message its translation", () => {
      words({ primary_email: "Correo" });
      expect(detailFromBody({ primary_email: ["Enter a valid email address."] })).toBe(
        "Correo: <invalidEmail>",
      );
    });

    it("matches every message the CRM meets, the length limit with its number", () => {
      words({});
      const cases: [string, string][] = [
        ["Enter a valid URL.", "<invalidUrl>"],
        ["A Tag with this name already exists in this Platform.", "<taken>"],
        ["Ensure this field has no more than 255 characters.", "<tooLong 255>"],
        ["This field may not be blank.", "<required>"],
        ["This field is required.", "<required>"],
        ["A valid integer is required.", "<number>"],
        ["Stage does not belong to the supplied pipeline.", "<stagePipeline>"],
      ];
      for (const [dm, words] of cases) expect(detailFromBody({ x: [dm] })).toBe(words);
    });

    it("keeps an unknown message as the DM wrote it, and drops a column it cannot name", () => {
      words({});
      expect(detailFromBody({ user_id: ['Invalid pk "9" - object does not exist.'] })).toBe(
        'Invalid pk "9" - object does not exist.',
      );
      expect(detailFromBody({ code: "Bad code." })).toBe("Bad code.");
    });
  });
});

describe("protectedCount", () => {
  it("sums what still references the record", () => {
    expect(protectedCount({ status: 409, data: { protected_by: { deals: 3 } } })).toBe(3);
    expect(protectedCount({ status: 400, data: { name: ["x"] } })).toBe(0);
    expect(protectedCount(null)).toBe(0);
  });
});

describe("errorNotice", () => {
  it("names the message for 400, 403 and 404, and nothing for any other code", () => {
    expect(errorNotice("400")).toBe("badRequest");
    expect(errorNotice("403")).toBe("forbidden");
    expect(errorNotice("404")).toBe("notFound");
    for (const code of ["500", "", "constructor", "__proto__", "toString"])
      expect(errorNotice(code)).toBeUndefined();
  });
});
