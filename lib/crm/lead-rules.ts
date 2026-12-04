/** Who counts as a lead: the rules Find leads applies to what its agent found. Pure, unit-tested. */
export interface FoundLead {
  organization: string;
  website: string;
  type: string;
  location: string;
  why_it_fits: string;
  contact_name: string;
  contact_role: string;
  contact_email: string;
  contact_phone: string;
  contact_url: string;
  source_url: string;
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};
const sameSite = (a: string, b: string) =>
  !!a && !!b && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));

const PERSONAL =
  /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton(mail)?|gmx|yandex)\./i;
const SELLS =
  /\b(offers|provides|delivers|sells|runs|builds?)\b[^.]{0,60}\b(AI|artificial intelligence)\b[^.]{0,40}\b(training|courses?|programs?|upskilling|learning|skills|consulting)\b/i;

const NOT_A_PERSON =
  /\b(committee|team|office|department|dept|desk|staff|cent(er|re)|association|chamber|council|board|admissions|events?|connect|info|support|services|group|club|society|institute|university|college|school|workspaces?|company|inc|llc|ltd)\b/i;

/** A named person, not the organization, a mailbox or a committee. */
function isPerson(name: string, organization: string): boolean {
  const bare = name.replace(/,.*$/, "").trim();
  const words = bare.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5 || /[@&\d]/.test(bare) || NOT_A_PERSON.test(bare))
    return false;
  const a = bare.toLowerCase();
  const b = organization.toLowerCase();
  return !(b.includes(a) || a.includes(b));
}

/** Why a lead is left out, or null when it is kept. */
export function leftOutReason(l: FoundLead, pages: string[]): string | null {
  if (!l.organization || !isPerson(l.contact_name, l.organization)) return "no named person";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(l.contact_email)) return "no work email";
  if (PERSONAL.test(l.contact_email)) return "personal email";
  const site = host(l.website) || host(l.contact_url);
  if (!sameSite(l.contact_email.split("@")[1], site)) return "email not on their own domain";
  if (!pages.some((p) => sameSite(host(p), host(l.contact_url))))
    return "contact page not opened in this search";
  const school = /college|universit|school|association|society|chamber/i.test(
    `${l.type} ${l.organization}`,
  );
  if (!school && (/\bA\.?I\b/.test(l.organization) || SELLS.test(l.why_it_fits)))
    return "sells AI training";
  return null;
}
