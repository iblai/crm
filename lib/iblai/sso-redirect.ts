/**
 * Decide the post-SSO landing path.
 *
 * An explicit `?redirect-path=` wins over the path SsoLogin resolved from
 * localStorage (`redirect-to`); whichever wins must be a plain same-origin
 * path (one leading slash, no `//` or `/\` authority, no control characters, no malformed `%`
 * escape), or the landing is `/`
 * — both inputs reach this page from the URL, so either could be an open
 * redirect. Finally, a path scoped to `/platform/<org>` for an org other than
 * the one just authenticated is stale — reset to `/`, which resolves the
 * session's org.
 */
const PLAIN_PATH = /^\/(?![/\\])/;
const decodes = (p: string) => {
  try {
    decodeURIComponent(p);
    return true;
  } catch {
    return false;
  }
};
const plain = (p?: string | null): p is string =>
  !!p && PLAIN_PATH.test(p) && !/\p{Cc}/u.test(p) && decodes(p);

export function resolveSsoRedirectPath(
  resolvedPath: string,
  parsedData: Record<string, string>,
  search: string,
): string {
  // The sign-in app sends `/` when it was given no path: the saved page still wins then (FR-018).
  const explicit = new URLSearchParams(search).get("redirect-path");
  let redirectPath =
    plain(explicit) && explicit !== "/" ? explicit : plain(resolvedPath) ? resolvedPath : "/";

  const match = redirectPath.match(/^\/platform\/([^/]+)/);
  if (match) {
    const pathTenant = decodeURIComponent(match[1]);
    const authenticated = parsedData?.tenant;
    if (authenticated && pathTenant !== authenticated) {
      redirectPath = "/";
    }
  }

  return redirectPath;
}

/** The session's keys in storage, by the SDK's names; both sign-in landings use these. */
export const SSO_STORAGE_KEYS = {
  CURRENT_TENANT: "current_tenant",
  USER_DATA: "userData",
  TENANTS: "tenants",
  AXD_TOKEN: "axd_token",
  AXD_TOKEN_EXPIRES: "axd_token_expires",
  DM_TOKEN: "dm_token",
  DM_TOKEN_EXPIRES: "dm_token_expires",
  EDX_TOKEN_KEY: "edx_jwt_token",
} as const;

/** The payload's session entries, `tenant` among them; nothing else an address carries is stored. */
export function sessionEntries(parsed: Record<string, unknown>): [string, string][] {
  return [...Object.values(SSO_STORAGE_KEYS), "tenant"]
    .filter((key) => parsed[key] !== undefined)
    .map((key) => {
      const value = parsed[key];
      return [key, typeof value === "string" ? value : JSON.stringify(value)];
    });
}

/** The session payload in `?data=`, or null when it is missing, malformed or not an object. */
export function parseSsoData(raw: string | null): Record<string, string> | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? "");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : null;
  } catch {
    return null;
  }
}
