import { describe, expect, it } from "vitest";
import { leftOutReason, type FoundLead } from "@/lib/crm/lead-rules";

const lead = (over: Partial<FoundLead> = {}): FoundLead => ({
  organization: "Riverbend College",
  website: "https://www.riverbend.example",
  type: "college",
  location: "Ohio, USA",
  why_it_fits: "Its evening program is for working adults.",
  contact_name: "Dana Rivera",
  contact_role: "Head of Continuing Education",
  contact_email: "dana.rivera@riverbend.example",
  contact_phone: "",
  contact_url: "https://riverbend.example/staff",
  source_url: "https://riverbend.example/staff",
  ...over,
});
const opened = ["https://riverbend.example/staff"];
const reason = (over: Partial<FoundLead>, pages = opened) => leftOutReason(lead(over), pages);

describe("leftOutReason", () => {
  it("keeps a named person with a work email at their own domain", () => {
    expect(reason({})).toBeNull();
    expect(reason({ contact_name: "Aaron P. Hernandez, CAE" })).toBeNull();
    expect(reason({ contact_email: "dana@mail.riverbend.example" })).toBeNull();
  });

  it("leaves out organizations, committees and mailboxes", () => {
    for (const contact_name of [
      "Riverbend College",
      "Education Committee",
      "Dana",
      "info@riverbend.example",
      "",
    ]) {
      expect(reason({ contact_name })).toBe("no named person");
    }
  });

  it("leaves out personal, missing and foreign emails", () => {
    expect(reason({ contact_email: "dana.rivera@gmail.com" })).toBe("personal email");
    expect(reason({ contact_email: "" })).toBe("no work email");
    expect(reason({ contact_email: "dana@elsewhere.example" })).toBe(
      "email not on their own domain",
    );
  });

  it("leaves out a contact page the agent did not open in this search", () => {
    expect(reason({}, [])).toBe("contact page not opened in this search");
  });

  it("leaves out companies that sell AI training, never schools", () => {
    const seller = {
      organization: "Skillwise AI",
      type: "company",
      website: "https://skillwise.example",
      contact_email: "sam@skillwise.example",
      contact_url: "https://skillwise.example/team",
    };
    expect(reason(seller, ["https://skillwise.example/team"])).toBe("sells AI training");
    expect(reason({ why_it_fits: "The college offers AI training courses to adults." })).toBeNull();
  });
});
