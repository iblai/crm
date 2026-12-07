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

/** A page's site; the agent sometimes leaves out the scheme ("riverbend.edu/staff"). */
const host = (u: string) => {
  try {
    return new URL(/^[a-z][\w+.-]*:\/\//i.test(u) ? u : `https://${u}`).hostname
      .replace(/^www\./, "")
      .toLowerCase();
  } catch {
    return "";
  }
};
const sameSite = (a: string, b: string) =>
  !!a && !!b && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));

const PERSONAL =
  /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton(mail)?|gmx|yandex)\./i;
/** A mailbox several people may share: there, the email alone doesn't tell people apart. */
const SHARED =
  /^(info|contact|contactus|hello|office|admin|enquir(y|ies)|inquir(y|ies)|general|mail|team|support|help|sales|marketing|webmaster|hr|jobs|careers|events?|membership|members|reception|no-?reply)@/i;
/** Organizations that buy training for their people: never sellers of it. */
const BUYS =
  /college|universit|school|association|society|chamber|communit|meetup|club|user group|cowork/i;
/** What the organization itself is, in the agent's `type`: an AI business or a training seller. */
const SELLS =
  /\b(A\.?I|artificial intelligence)\b|training (provider|company|firm)|e-?learning|edtech/i;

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

/** Who a lead is: the email, and the name too when the mailbox may be shared. */
export function leadKey(l: Pick<FoundLead, "contact_email" | "contact_name">): string {
  return SHARED.test(l.contact_email)
    ? `${l.contact_email}#${l.contact_name.trim().toLowerCase()}`
    : l.contact_email;
}

/** Why a lead is left out, or null when it is kept. */
export function leftOutReason(l: FoundLead, pages: string[]): string | null {
  if (!l.organization || !isPerson(l.contact_name, l.organization)) return "no named person";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(l.contact_email)) return "no work email";
  if (PERSONAL.test(l.contact_email)) return "personal email";
  const site = host(l.website) || host(l.contact_url);
  if (!sameSite(l.contact_email.split("@")[1], site)) return "email not on their own domain";
  const page = host(l.contact_url);
  if (!sameSite(page, site)) return "contact page not on their own site";
  if (!pages.some((p) => sameSite(host(p), page))) return "contact page not opened in this search";
  // `why_it_fits` describes the course on offer, so only what the organization is decides this.
  const buyer = BUYS.test(`${l.type} ${l.organization}`);
  if (!buyer && (/\bA\.?I\b/.test(l.organization) || SELLS.test(l.type)))
    return "sells AI training";
  return null;
}
