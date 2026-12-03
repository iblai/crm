"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { LoadingScreen } from "@/components/loading-screen";
import { parseSsoData, resolveSsoRedirectPath, sessionEntries } from "@/lib/iblai/sso-redirect";

export const dynamic = "force-dynamic";

/**
 * Native (Tauri) SSO landing. Mobile WebViews are refused by SSO providers,
 * so the shell opens the Auth SPA in the system browser and returns through
 * `<scheme>://mobile-sso-login?data=…`, which the Rust side turns into this
 * route. Same storage contract as /sso-login-complete.
 */
function MobileSsoLoginContent() {
  const t = useTranslations("auth");
  const searchParams = useSearchParams();

  useEffect(() => {
    const parsed = parseSsoData(searchParams.get("data"));
    if (!parsed) {
      window.location.replace("/error/400");
      return;
    }
    for (const [key, value] of sessionEntries(parsed)) localStorage.setItem(key, value);
    const saved = localStorage.getItem("redirect-to") || "/";
    localStorage.removeItem("redirect-to");
    const target = resolveSsoRedirectPath(saved, parsed, window.location.search);
    window.location.href = `${window.location.origin}${target}`;
  }, [searchParams]);

  return <LoadingScreen label={t("completingSignIn")} />;
}

export default function MobileSsoLoginPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MobileSsoLoginContent />
    </Suspense>
  );
}
