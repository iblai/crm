/**
 * ibl.ai runtime configuration for ibl.ai/crm.
 *
 * Hosted-iblai.app defaults live in code: with no env vars at all, every
 * service routes through https://api.iblai.app and sign-in goes through
 * https://login.iblai.app. `.env.local` (copied from `.env.example`) holds
 * the optional overrides for self-hosted deployments.
 *
 * Priority: build-time process.env → fallback.
 *
 * This is a MULTI-ORGANIZATION app (the os.ibl.ai model): the organization
 * comes from the URL (`/platform/[tenantKey]/…`), `NEXT_PUBLIC_MAIN_TENANT_KEY`
 * is only the community org used as the last-resort default.
 */

// Static env declarations — Next.js inlines NEXT_PUBLIC_* values at build
// time only when they appear as literal process.env.NEXT_PUBLIC_* references.
const env = {
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_AUTH_URL: process.env.NEXT_PUBLIC_AUTH_URL,
  NEXT_PUBLIC_LEGACY_LMS_URL: process.env.NEXT_PUBLIC_LEGACY_LMS_URL,
  NEXT_PUBLIC_PLATFORM_BASE_DOMAIN: process.env.NEXT_PUBLIC_PLATFORM_BASE_DOMAIN,
  NEXT_PUBLIC_MAIN_TENANT_KEY: process.env.NEXT_PUBLIC_MAIN_TENANT_KEY,
  NEXT_PUBLIC_IBL_PLATFORM: process.env.NEXT_PUBLIC_IBL_PLATFORM,
  NEXT_PUBLIC_TAURI_CUSTOM_SCHEME: process.env.NEXT_PUBLIC_TAURI_CUSTOM_SCHEME,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_HELP_CENTER_URL: process.env.NEXT_PUBLIC_HELP_CENTER_URL,
  NEXT_PUBLIC_DOCUMENTATION_URL: process.env.NEXT_PUBLIC_DOCUMENTATION_URL,
  NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC:
    process.env.NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC,
  NEXT_PUBLIC_DEFAULT_CURRENCY: process.env.NEXT_PUBLIC_DEFAULT_CURRENCY,
  NEXT_PUBLIC_COMMUNITY_SAMPLE: process.env.NEXT_PUBLIC_COMMUNITY_SAMPLE,
  NEXT_PUBLIC_LEAD_FINDER_SETUP: process.env.NEXT_PUBLIC_LEAD_FINDER_SETUP,
};

/** The build-time value when it isn't empty, else the fallback. */
const getEnv = (key: keyof typeof env, fallback = ""): string => {
  const build = env[key];
  if (build !== undefined && build !== null && build !== "") return build;
  return fallback;
};

const domain = () => getEnv("NEXT_PUBLIC_PLATFORM_BASE_DOMAIN", "iblai.app");

// With no explicit NEXT_PUBLIC_API_BASE_URL, hosted iblai.app always routes
// through the consolidated API — its per-service subdomains reject the
// session tokens the Auth SPA issues. A non-iblai.app domain with no API
// base opts into distributed mode.
const apiBase = () => {
  const explicit = getEnv("NEXT_PUBLIC_API_BASE_URL");
  if (explicit) return explicit;
  return domain() === "iblai.app" ? "https://api.iblai.app" : "";
};

const config = {
  authUrl: () => getEnv("NEXT_PUBLIC_AUTH_URL", `https://login.${domain()}`),

  lmsUrl: () => {
    const base = apiBase();
    if (base) return `${base}/lms`;
    return `https://learn.${domain()}`;
  },

  /** Data Manager — the CRM API lives here (`/api/crm/…`). */
  dmUrl: () => {
    const base = apiBase();
    if (base) return `${base}/dm`;
    return `https://base.manager.${domain()}`;
  },

  /** The agent chat's server (`/api/agent/chat/`), which Find leads talks to. */
  asgiUrl: () => {
    const base = apiBase();
    if (base) return `${base}/asgi`;
    return `https://asgi.data.${domain()}`;
  },

  legacyLmsUrl: () => getEnv("NEXT_PUBLIC_LEGACY_LMS_URL", `https://learn.${domain()}`),

  /** The community organization — the default when nothing else resolves. */
  mainTenantKey: () => getEnv("NEXT_PUBLIC_MAIN_TENANT_KEY", "main"),

  /** `app=` sent to the Auth SPA — its `crm` app: CRM copy, Sign Up goes to registration. */
  iblPlatform: () => getEnv("NEXT_PUBLIC_IBL_PLATFORM", "crm"),

  tauriCustomScheme: () => getEnv("NEXT_PUBLIC_TAURI_CUSTOM_SCHEME", "iblai-crm"),
  platformBaseDomain: () => domain(),

  appName: () => getEnv("NEXT_PUBLIC_APP_NAME", "ibl.ai/crm"),
  /** This app's public URL: where ibl.ai's $0 checkout returns a new organization's admin. */
  appUrl: () => getEnv("NEXT_PUBLIC_APP_URL", "https://crm.iblai.me").replace(/\/+$/, ""),
  helpCenterUrl: () => getEnv("NEXT_PUBLIC_HELP_CENTER_URL", "https://ibl.ai/support"),
  documentationUrl: () => getEnv("NEXT_PUBLIC_DOCUMENTATION_URL", "https://ibl.ai/docs"),

  enableGravatarOnProfilePic: () =>
    getEnv("NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC", "true") !== "false",
  defaultCurrency: () => getEnv("NEXT_PUBLIC_DEFAULT_CURRENCY", "USD"),
  /** `false` sends a user with no organization of their own to registration instead of the sample. */
  communitySample: () => getEnv("NEXT_PUBLIC_COMMUNITY_SAMPLE", "true") !== "false",
  /** `true` gives an admin's platform its own Lead finder the first time they open the CRM. */
  leadFinderSetup: () => getEnv("NEXT_PUBLIC_LEAD_FINDER_SETUP", "false") === "true",
};

export default config;
export { getEnv };
