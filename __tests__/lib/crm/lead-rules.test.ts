import { describe, expect, it } from "vitest";
import { leadKey, leftOutReason, type FoundLead } from "@/lib/crm/lead-rules";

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

  it("reads web addresses the agent wrote without https://", () => {
    expect(
      reason({ website: "www.riverbend.example", contact_url: "riverbend.example/staff" }),
    ).toBeNull();
  });

  it("leaves out a contact page that isn't on their own site, or wasn't opened in this search", () => {
    const linkedin = "https://www.linkedin.com/in/dana-rivera";
    expect(reason({ contact_url: linkedin }, [linkedin])).toBe(
      "contact page not on their own site",
    );
    expect(reason({}, [])).toBe("contact page not opened in this search");
  });

  it("leaves out businesses that sell AI or training, by what they are", () => {
    const company = (organization: string, type: string) => ({
      organization,
      type,
      website: "https://skillwise.example",
      contact_email: "sam.lee@skillwise.example",
      contact_url: "https://skillwise.example/team",
    });
    const pages = ["https://skillwise.example/team"];
    expect(reason(company("Skillwise AI", "company"), pages)).toBe("sells AI training");
    expect(reason(company("Skillwise", "AI training company"), pages)).toBe("sells AI training");
    expect(reason(company("Skillwise", "e-learning provider"), pages)).toBe("sells AI training");
  });

  it("keeps buyers whose sentence talks about the AI course, and AI communities", () => {
    const buyer = {
      organization: "Northgate Logistics",
      type: "company",
      website: "https://northgate.example",
      contact_email: "sam.lee@northgate.example",
      contact_url: "https://northgate.example/team",
      why_it_fits:
        "Their L&D team delivers upskilling, and a course on Claude AI would fit their programs.",
    };
    expect(reason(buyer, ["https://northgate.example/team"])).toBeNull();
    const meetup = {
      ...buyer,
      organization: "Boston AI Meetup",
      type: "meetup",
      website: "https://bostonaimeetup.example",
      contact_email: "jane.park@bostonaimeetup.example",
      contact_url: "https://bostonaimeetup.example/organizers",
    };
    expect(reason(meetup, ["https://bostonaimeetup.example/organizers"])).toBeNull();
    expect(reason({ why_it_fits: "The college offers AI training courses to adults." })).toBeNull();
  });
});

describe("leadKey", () => {
  it("is the email, with the name added when the mailbox may be shared", () => {
    expect(leadKey(lead())).toBe("dana.rivera@riverbend.example");
    expect(leadKey(lead({ contact_email: "info@riverbend.example" }))).toBe(
      "info@riverbend.example#dana rivera",
    );
    expect(
      leadKey(lead({ contact_email: "Hello@riverbend.example", contact_name: " Sam Lee " })),
    ).toBe("Hello@riverbend.example#sam lee");
  });
});
