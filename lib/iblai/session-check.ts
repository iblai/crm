import config from "@/lib/iblai/config";
import { LOCAL_STORAGE_KEYS, redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { readCurrentTenantKey, readUsername } from "@/lib/iblai/tenant";

/** How long the check may take before the refusal stands as it came. */
const CHECK_TIMEOUT_MS = 10_000;

let asking: Promise<boolean> | null = null;
let ended = false;

/**
 * After a refusal: whether the session has ended, asked of a DM read that answers a dead token 401
 * where the CRM's views answer it 403 (FR-018). An ended session signs in again, once; refusals
 * that arrive together share one ask.
 */
export function signInIfSessionEnded(): Promise<boolean> {
  if (ended) return Promise.resolve(true);
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

async function ask(): Promise<boolean> {
  const platform = readCurrentTenantKey();
  const username = readUsername();
  if (!platform || !username) return false;
  const token = window.localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN);
  const status = await fetch(
    `${config.dmUrl()}/api/ai-mentor/orgs/${encodeURIComponent(platform)}/users/${encodeURIComponent(username)}/recently-accessed-mentors/`,
    {
      credentials: "omit",
      headers: token ? { Authorization: `Token ${token}` } : {},
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    },
  ).then(
    (response) => response.status,
    () => 0,
  );
  if (status !== 401) return false;
  ended = true;
  // Forced: the SDK skips an unforced redirect while a revoked token's stored dates still hold.
  void redirectToAuthSpa(undefined, undefined, true, true, true);
  return true;
}
