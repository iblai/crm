"use client";

/**
 * ibl.ai provider chain for a MULTI-ORGANIZATION app (the os.ibl.ai model).
 *
 *   ReduxProvider > AuthProvider > TenantProvider > {children}
 *
 * - AuthProvider: is there a non-expired session? If not, redirect to the
 *   hosted Auth SPA. `PUBLIC_ROUTES` marks the routes that need no sign-in.
 * - TenantProvider: the organization requested by the URL
 *   (`/platform/[tenantKey]/…`) versus the one the session is scoped to. When
 *   they differ it hands the switch to the Auth SPA, which mints the requested
 *   org's tokens and returns the user here.
 *
 * The requested organization is the route's when the user belongs to it, else
 * the one they own (a route organization they lack is previewed by the
 * platform layout, never joined from a link); with neither the SDK signs in
 * without `tenant=` and the Auth SPA picks the user's own.
 */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Provider as ReduxProvider, useDispatch, useSelector } from "react-redux";
import { useParams, usePathname, useRouter } from "next/navigation";
import { initializeDataLayer, useLazyGetUserTenantsQuery } from "@iblai/iblai-js/data-layer";
import {
  AuthProvider,
  TenantProvider,
  useTenantSwitchSync,
  refreshTenantSwitchLock,
  isTenantSwitchInProgress,
  clearCurrentTenantCookie,
  deleteCookieOnAllDomains,
  selectRbacPermissions,
  updateRbacPermissions,
  type Tenant,
} from "@iblai/iblai-js/web-utils";
import { useTranslations } from "next-intl";
import { Toaster, toast } from "sonner";
import { RadixPointerEventsGuard } from "@/components/radix-pointer-events-guard";
import { LoadingScreen } from "@/components/loading-screen";
import { ErrorWordsInstaller } from "@/components/crm/error-words-installer";

import { iblaiStore } from "@/store/iblai-store";
import { useFollowTenantSwitch } from "@/hooks/use-follow-tenant-switch";
import { LocalStorageService } from "@/lib/iblai/storage-service";
import config from "@/lib/iblai/config";
import { decideEntry } from "@/lib/crm/permissions";
import { createOrganizationUrl } from "@/lib/iblai/auth-redirect";
import { signInIfSessionEnded } from "@/lib/iblai/session-check";
import { decideEntry as decideHouseEntry, type OrgEntry } from "@/lib/iblai/house-journeys";
import {
  findTenant,
  isUnnamedTenant,
  readStoredTenantKey,
  readTenants,
  readUserEmail,
  readUsername,
  shortTenantKey,
  tenantDisplayName,
} from "@/lib/iblai/tenant";
import {
  redirectToAuthSpa,
  handleTenantSwitch,
  LOCAL_STORAGE_KEYS,
  SWITCH_FROM,
} from "@/lib/iblai/auth-utils";

const TOKEN_KEYS = [
  LOCAL_STORAGE_KEYS.AXD_TOKEN,
  LOCAL_STORAGE_KEYS.DM_TOKEN,
  LOCAL_STORAGE_KEYS.EDX_TOKEN_KEY,
];

/** A console argument as text, to look for a token in it; "" when it can't be read. */
function asText(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return `${String(value)} ${JSON.stringify(value)}`;
  } catch {
    return "";
  }
}

/**
 * The SDK logs the session tokens to the console (FR-018): every environment drops a line that
 * carries a stored one, and production keeps warnings and errors only.
 */
export function muteSessionTokens(target: Console, production: boolean) {
  for (const method of ["log", "info", "debug", "warn", "error"] as const) {
    const write = target[method];
    target[method] =
      production && method !== "warn" && method !== "error"
        ? () => {}
        : (...args: unknown[]) => {
            const tokens = TOKEN_KEYS.map((key) => localStorage.getItem(key)).filter(
              (token): token is string => !!token,
            );
            const leaks = args.some((arg) => tokens.some((token) => asText(arg).includes(token)));
            if (!leaks) write.apply(target, args);
          };
  }
}

if (typeof window !== "undefined") {
  muteSessionTokens(console, process.env.NODE_ENV === "production");
}

const storageService = LocalStorageService.getInstance();

/** Routes that do NOT require authentication (`false` = public). */
const PUBLIC_ROUTES = new Map<RegExp, () => Promise<boolean>>([
  [new RegExp("^/sso-login"), async () => false],
  [new RegExp("^/mobile-sso-login"), async () => false],
  [new RegExp("^/error/([0-9]+)"), async () => false],
  [new RegExp("^/join$"), async () => false],
]);

/** Whether the platform's permissions have arrived, or failed to: the SDK renders before they do. */
const PermissionsLoaded = createContext(false);
export const usePermissionsLoaded = () => useContext(PermissionsLoaded);

/** One retry of the sign-in without an organization, when a remembered one refused the user. */
const REAUTH_WITHOUT_ORG = "crm_reauth_without_org";

/** The organization the gate just sent the user away from, kept for this tab until they land. */
const SWITCHED_BACK_FROM = "crm_switched_back_from";

/** A readable organization name for the toast; unnamed ones get the shell's generic label. */
function orgLabel(key: string, generic: string): string {
  const entry = findTenant(key);
  return !entry || isUnnamedTenant(entry)
    ? `${generic} ${shortTenantKey(key)}`
    : tenantDisplayName(entry);
}

/**
 * Where a signed-in user may work: an organization whose CRM data they can
 * see. No access here → back to the one they came from, or one they
 * administer; none of their own → ibl.ai registration, then back here — or,
 * on the community organization, its sample data.
 */
function OrganizationGate({ tenantKey, children }: { tenantKey: string; children: ReactNode }) {
  const t = useTranslations("shell");
  const permissions = useSelector(selectRbacPermissions);
  // Read once: the gate re-renders on every client navigation.
  const [arrival] = useState(() => ({
    from: sessionStorage.getItem(SWITCH_FROM),
    bouncedFrom: sessionStorage.getItem(SWITCHED_BACK_FROM),
  }));
  // After a bounce the previous organization is no longer a target, so a user
  // who administers one goes there and the trip ends.
  const entry = decideEntry(
    readTenants(),
    permissions,
    tenantKey,
    arrival.bouncedFrom ? null : arrival.from,
    config.mainTenantKey(),
  );
  const register = entry === "register";
  const switchTo = typeof entry === "object" ? entry.switchTo : "";
  useEffect(() => {
    sessionStorage.removeItem(SWITCH_FROM);
    sessionStorage.removeItem(SWITCHED_BACK_FROM);
    if (register) {
      window.location.replace(createOrganizationUrl(config.appUrl(), readUserEmail()));
    } else if (switchTo) {
      sessionStorage.setItem(SWITCHED_BACK_FROM, tenantKey);
      void handleTenantSwitch(switchTo);
    } else if (arrival.bouncedFrom) {
      const generic = t("organization");
      toast.message(
        t("switchedBack", {
          from: orgLabel(arrival.bouncedFrom, generic),
          to: orgLabel(tenantKey, generic),
        }),
      );
    }
  }, [register, switchTo, tenantKey, arrival.bouncedFrom, t]);
  return register || switchTo ? <LoadingScreen /> : <>{children}</>;
}

function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const params = useParams<{ tenantKey?: string }>();
  const dispatch = useDispatch();
  const routeTenant = params?.tenantKey ? decodeURIComponent(params.tenantKey) : "";

  // initializeDataLayer MUST run synchronously before any child renders so
  // the SDK's RTK Query hooks know the service URLs on their first call.
  const [isInitialized] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      initializeDataLayer(
        config.dmUrl(),
        config.lmsUrl(),
        config.legacyLmsUrl(),
        storageService,
        // The DM answers a dead token 403 on most views: a refusal asks whether the session ended.
        {
          401: () => redirectToAuthSpa(undefined, undefined, true),
          403: () => void signInIfSessionEnded(),
        },
        undefined,
        undefined,
        // LMS calls (the Profile save) go through the DM's edX proxy: sign-ins carry no edX JWT.
        { edxProxy: true },
      );
    } catch (e) {
      console.error("[ibl.ai] initializeDataLayer failed:", e);
    }
    return true;
  });

  // Server and first client render both show LOADING; the tree appears on the
  // next commit — avoids a hydration mismatch on every route.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Landing from an org switch: clear the switching cookie, extend the shared
  // lock so a stale tab cannot revert the switch, and keep this tab in sync
  // with switches made in other tabs.
  useEffect(() => {
    deleteCookieOnAllDomains("ibl_tenant_switching", window.location.hostname);
    refreshTenantSwitchLock();
  }, []);
  useTenantSwitchSync();
  useFollowTenantSwitch(routeTenant);

  const username = useMemo(() => (mounted ? readUsername() : ""), [mounted]);
  const storedTenant = useMemo(() => (mounted ? readStoredTenantKey() : ""), [mounted]);

  // The membership list, before the SDK can attempt a join from a link: what
  // the sign-in stored, else one fetch (/iblai-vibe-house-journeys).
  const storedTenants = useMemo(() => (mounted ? readTenants() : []), [mounted]);
  // A fresh profile has no session to ask with: the AuthProvider signs it in.
  const needFetch = mounted && !!routeTenant && !!username && storedTenants.length === 0;
  const [fetchUserTenants] = useLazyGetUserTenantsQuery();
  const [fetched, setFetched] = useState<OrgEntry[] | null>(null);
  useEffect(() => {
    if (!needFetch || fetched) return;
    fetchUserTenants()
      .unwrap()
      .then((list) => {
        const known: OrgEntry[] = Array.isArray(list) ? list.map((t) => ({ ...t })) : [];
        localStorage.setItem(LOCAL_STORAGE_KEYS.TENANTS, JSON.stringify(known));
        setFetched(known);
      })
      .catch(() => setFetched([]));
  }, [needFetch, fetched, fetchUserTenants]);
  const tenants = needFetch ? fetched : storedTenants;
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  const isPublicRoute =
    pathname.startsWith("/sso-login") ||
    pathname.startsWith("/mobile-sso-login") ||
    pathname.startsWith("/error/") ||
    pathname === "/join";

  // Cross-SPA cookie sync mirrors the session into `ibl_*` cookies on the
  // parent domain so sibling apps (os.ibl.ai, lms.ibl.ai, crm.ibl.ai) notice a
  // sign-in or sign-out. On localhost cookies are shared by every dev server on
  // the machine regardless of port, so another app's session would be read as
  // "logged out elsewhere" and force a logout loop — keep the sync for real
  // hosts only, and off on the shared vibe zone (*.iblai.me), where the parent
  // domain's cookies belong to unrelated apps.
  const enableStorageSync =
    typeof window !== "undefined" &&
    !/^(localhost|127\.0\.0\.1|\[::1\])$|\.iblai\.me$/.test(window.location.hostname);

  const LOADING = <LoadingScreen />;
  if (!isInitialized || !mounted || tenants === null) return LOADING;

  // A route organization the user does not belong to is previewed by the
  // platform layout; the app runs on their own underneath, so the SDK never
  // attempts a join from a link (/iblai-vibe-house-journeys).
  const entry = decideHouseEntry({ routeOrg: routeTenant, stored: storedTenant, tenants });
  const requestedTenant = entry.org;

  return (
    <>
      <RadixPointerEventsGuard />
      <ErrorWordsInstaller />
      <Toaster position="bottom-right" richColors closeButton />
      <AuthProvider
        skip={isPublicRoute}
        redirectToAuthSpa={(redirectTo, platformKey, logout, saveRedirect) => {
          void redirectToAuthSpa(redirectTo, platformKey, logout, saveRedirect);
        }}
        username={username}
        pathname={pathname}
        storageService={storageService}
        middleware={PUBLIC_ROUTES}
        enableStorageSync={enableStorageSync}
        fallback={LOADING}
      >
        <TenantProvider
          skip={isPublicRoute}
          // The platform comes from the URL, never the host: no custom-domain lookup before each page.
          skipCustomDomainCheck
          currentTenant={storedTenant}
          requestedTenant={requestedTenant}
          username={username}
          saveCurrentTenant={(t: Tenant) => {
            localStorage.setItem(LOCAL_STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(t));
            localStorage.setItem(LOCAL_STORAGE_KEYS.TENANT, t.key);
          }}
          saveUserTenants={(t: Tenant[]) =>
            localStorage.setItem(LOCAL_STORAGE_KEYS.TENANTS, JSON.stringify(t))
          }
          saveVisitingTenant={(t: Tenant) =>
            localStorage.setItem(LOCAL_STORAGE_KEYS.VISITING_TENANT, JSON.stringify(t))
          }
          removeVisitingTenant={() => localStorage.removeItem(LOCAL_STORAGE_KEYS.VISITING_TENANT)}
          saveTenant={(t: string) => localStorage.setItem(LOCAL_STORAGE_KEYS.TENANT, t)}
          handleTenantSwitch={async (tenant: string, saveRedirect: boolean) => {
            await handleTenantSwitch(tenant, saveRedirect);
          }}
          redirectToAuthSpa={(redirectTo, platformKey, logout, saveRedirect) => {
            void redirectToAuthSpa(redirectTo, platformKey, logout, saveRedirect);
          }}
          onAuthFailure={(reason: string) => {
            console.error("[TenantProvider] Auth failure:", reason);
            // The community org was remembered, not chosen: sign in again
            // with no org and let the Auth SPA pick the user's own. Once.
            if (
              !routeTenant &&
              requestedTenant === config.mainTenantKey() &&
              !sessionStorage.getItem(REAUTH_WITHOUT_ORG)
            ) {
              sessionStorage.setItem(REAUTH_WITHOUT_ORG, "1");
              localStorage.removeItem(LOCAL_STORAGE_KEYS.TENANT);
              localStorage.removeItem(LOCAL_STORAGE_KEYS.CURRENT_TENANT);
              clearCurrentTenantCookie();
              void redirectToAuthSpa(undefined, undefined, true);
              return;
            }
            // A failed join is also what a dead session gets: the 403 page only while it holds.
            void signInIfSessionEnded().then((ended) => {
              if (!ended) router.push("/error/403");
            });
          }}
          onLoadPlatformPermissions={(permissions) => {
            dispatch(
              updateRbacPermissions(
                (permissions ?? {}) as Parameters<typeof updateRbacPermissions>[0],
              ),
            );
            setPermissionsLoaded(true);
          }}
          onTenantMismatch={() => {
            // A stale tab legitimately sees its old route != the new session
            // org during a switch window; do not ping-pong.
            if (isTenantSwitchInProgress()) return;
            window.location.href = "/";
          }}
          fallback={LOADING}
        >
          <PermissionsLoaded.Provider value={permissionsLoaded}>
            {isPublicRoute || entry.kind === "preview" ? (
              children
            ) : (
              <OrganizationGate tenantKey={requestedTenant}>{children}</OrganizationGate>
            )}
          </PermissionsLoaded.Provider>
        </TenantProvider>
      </AuthProvider>
    </>
  );
}

export function IblaiProviders({ children }: { children: ReactNode }) {
  return (
    <ReduxProvider store={iblaiStore}>
      <Providers>{children}</Providers>
    </ReduxProvider>
  );
}
