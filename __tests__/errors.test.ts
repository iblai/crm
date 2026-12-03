import { afterEach, describe, expect, it } from "vitest";

import {
  detailFromBody,
  errorMessage,
  errorNotice,
  errorStatus,
  failureText,
  protectedCount,
  setErrorWords,
} from "../lib/crm/errors";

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

  it("reads nested error data as its messages, never “[object Object]” (FR-113)", () => {
    // A list field's errors, one entry per item; and the same keyed by index.
    expect(detailFromBody({ emails: [{}, { email: ["Enter a valid email address."] }] })).toBe(
      "emails: Enter a valid email address.",
    );
    expect(detailFromBody({ contact_numbers: { "1": ["Too long."], "3": ["Required."] } })).toBe(
      "contact_numbers: Too long. Required.",
    );
    expect(detailFromBody({ detail: [{ code: "x", message: "Locked." }] })).toBe("x Locked.");
    expect(detailFromBody({ emails: [{}, {}] })).toBe("");
    expect(detailFromBody({ count: 3 })).toBe("count: 3");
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

describe("errorMessage and errorStatus", () => {
  it("read the DM's detail, a thrown error's words, or the caller's fallback", () => {
    expect(errorMessage({ status: 400, detail: "Bad." }, "x")).toBe("Bad.");
    expect(errorMessage({ status: "CUSTOM_ERROR", error: "Oops" }, "x")).toBe("Oops");
    expect(errorMessage(new Error("Thrown"), "x")).toBe("Thrown");
    expect(errorMessage({ status: 500, detail: "" }, "x")).toBe("x");
    expect(errorMessage(null, "x")).toBe("x");
    expect(errorMessage("text", "x")).toBe("x");
    expect(errorStatus({ status: 403 })).toBe(403);
    expect(errorStatus({ status: "FETCH_ERROR" })).toBe("FETCH_ERROR");
    expect(errorStatus(undefined)).toBeUndefined();
    expect(errorStatus(7)).toBeUndefined();
  });
});

describe("failureText", () => {
  const words = {
    forbidden: "<forbidden>",
    network: "<network>",
    platform: "<platform>",
    protectedBy: (count: number) => `<${count} deals>`,
  };

  it("says one permission message for every 403, whatever the DM wrote", () => {
    const refusal = { status: 403, detail: "You do not have permission to perform this action." };
    expect(failureText(refusal, "x", words)).toBe("<forbidden>");
    expect(failureText({ status: 403, detail: "" }, "x", words)).toBe("<forbidden>");
  });

  it("says there is no connection when the request never reached the platform", () => {
    expect(failureText({ status: "FETCH_ERROR", error: "TypeError" }, "x", words)).toBe(
      "<network>",
    );
  });

  it("counts the deals that still reference a record, and reads a 409 without them as written", () => {
    const blocked = { status: 409, detail: "", data: { protected_by: { deals: 2 } } };
    expect(failureText(blocked, "x", words)).toBe("<2 deals>");
    expect(failureText({ status: 409, detail: "Taken." }, "x", words)).toBe("Taken.");
  });

  it("keeps the DM's own words, else the caller's fallback", () => {
    expect(failureText({ status: 400, detail: "Name: required" }, "x", words)).toBe(
      "Name: required",
    );
    expect(failureText({ status: 400, detail: "" }, "fallback", words)).toBe("fallback");
    expect(failureText(null, "fallback", words)).toBe("fallback");
  });

  it("says the platform failed for a write's 5xx, a gateway's HTML page included (err-08)", () => {
    expect(failureText({ status: 500, detail: "Server Error (500)" }, "x", words)).toBe(
      "<platform>",
    );
    const gateway = { status: "PARSING_ERROR", originalStatus: 502, detail: "" };
    expect(failureText(gateway, "x", words)).toBe("<platform>");
    expect(failureText({ status: "PARSING_ERROR", detail: "" }, "x", words)).toBe("x");
    // A read keeps the DM's words: nothing was to change.
    const { platform: _, ...reads } = words;
    expect(failureText({ status: 500, detail: "Down." }, "x", reads)).toBe("Down.");
  });

  it("says nothing for a sample write: the upgrade dialog answers it", () => {
    expect(failureText({ status: "SAMPLE", detail: "" }, "x", words)).toBeNull();
  });
});
