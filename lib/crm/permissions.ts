/** The DM's platform flag behind `Ibl.CRM/Pipelines/write`; CRM Managers hold it. */
export const MANAGE_CRM_FLAG = "can_write_crm_pipelines";

/** A platform's flags in the SDK store's RBAC map, `{"/platforms/<key>/": {<flag>: boolean}}`. */
const platformFlags = (permissions: object, tenantKey: string) =>
  (permissions as Record<string, Record<string, unknown> | undefined>)[`/platforms/${tenantKey}/`];

/** What a CRM write changes: an object, or an invitation. */
export type CrmWrite = "persons" | "organizations" | "deals" | "activities" | "tags" | "invite";

/** The DM's flags behind `Ibl.CRM/<Object>/write` and `Ibl.CRM/Invite/action`; a CRM Viewer holds none. */
const WRITE_FLAG: Record<CrmWrite, string> = {
  persons: "can_write_crm_persons",
  organizations: "can_write_crm_organizations",
  deals: "can_write_crm_deals",
  activities: "can_write_crm_activities",
  tags: "can_write_crm_tags",
  invite: "can_crm_invite",
};

/** Whether controls making this change show (FR-004): an admin's always do, a member's by flag. */
export function canWriteCrm(
  permissions: object,
  tenantKey: string,
  what: CrmWrite,
  isAdmin: boolean,
) {
  return isAdmin || platformFlags(permissions, tenantKey)?.[WRITE_FLAG[what]] === true;
}

/**
 * Settings opens to org admins in Admin mode and to members holding the CRM
 * Manager flag. An admin holds every flag (Tenant Admins → `Ibl.*`), so for
 * them the switch alone decides. `permissions` is the SDK store's RBAC map,
 * `{"/platforms/<key>/": {<flag>: boolean}}`.
 */
export function canManageCrm(
  permissions: object,
  tenantKey: string,
  { isAdmin, adminMode }: { isAdmin: boolean; adminMode: boolean },
) {
  if (isAdmin) return adminMode;
  return Boolean(platformFlags(permissions, tenantKey)?.[MANAGE_CRM_FLAG]);
}

/** The DM's list flags (`Ibl.CRM/<object>/list`): what it takes to see CRM data. */
const VIEW_FLAG = /^can_view_crm_/;

export type Entry = "enter" | "sample" | "register" | { switchTo: string };

/**
 * Where a signed-in user may work. On the community organization `main`
 * everyone browses the sample data, unless the sample is off: then a user
 * goes back where they came from or to another organization of theirs, and
 * with none to ibl.ai registration (the sample stays for main's admins and
 * while their organizations are unknown). Elsewhere `enter` while unknown (no
 * organizations stored, no flags for this platform) or when they can see CRM
 * data here; otherwise back to the organization they came from, or to one
 * they administer; with neither, ibl.ai registration.
 */
export function decideEntry(
  tenants: ReadonlyArray<{ key: string; is_admin?: boolean }>,
  permissions: object,
  tenantKey: string,
  previous?: string | null,
  main?: string,
  sample = true,
): Entry {
  const back =
    previous && previous !== tenantKey && tenants.some((t) => t.key === previous)
      ? previous
      : undefined;
  if (main && tenantKey === main) {
    if (sample || tenants.length === 0) return "sample";
    const own = back ?? tenants.find((t) => t.key && t.key !== main)?.key;
    if (own) return { switchTo: own };
    return tenants.some((t) => t.key === main && t.is_admin) ? "sample" : "register";
  }
  const flags = platformFlags(permissions, tenantKey);
  const admin = !!tenants.find((t) => t.key === tenantKey)?.is_admin;
  const canView =
    !!flags && Object.entries(flags).some(([name, on]) => VIEW_FLAG.test(name) && on === true);
  const target = back ?? tenants.find((t) => t.is_admin && t.key !== tenantKey)?.key;
  if (tenants.length === 0 || !flags || admin || canView) return "enter";
  return target ? { switchTo: target } : "register";
}
