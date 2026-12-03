"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SsoLogin } from "@iblai/iblai-js/web-containers/next";
import { LoadingScreen } from "@/components/loading-screen";
import { SSO_STORAGE_KEYS, parseSsoData, resolveSsoRedirectPath } from "@/lib/iblai/sso-redirect";

/**
 * SSO landing. The Auth SPA redirects here with the session in `?data=`; the
 * SDK's SsoLogin stores it and navigates to the saved return path. This route
 * lives OUTSIDE the providers so AuthProvider cannot bounce it back to login.
 */
function SsoLoginComplete() {
  const t = useTranslations("auth");
  const valid = parseSsoData(useSearchParams().get("data")) !== null;

  useEffect(() => {
    // SsoLogin renders nothing without a payload: send it where /mobile-sso-login sends it.
    if (!valid) window.location.replace("/error/400");
  }, [valid]);

  // SsoLogin renders nothing while it stores the session: the spinner stands for both.
  return (
    <>
      {valid ? (
        <SsoLogin
          localStorageKeys={SSO_STORAGE_KEYS}
          redirectPathKey="redirect-to"
          defaultRedirectPath="/"
          resolveRedirectPath={(resolved, parsedData) =>
            resolveSsoRedirectPath(
              resolved,
              parsedData as Record<string, string>,
              typeof window !== "undefined" ? window.location.search : "",
            )
          }
        />
      ) : null}
      <LoadingScreen label={t("completingSignIn")} />
    </>
  );
}

export default function SsoLoginCompletePage() {
  const t = useTranslations("auth");
  return (
    <Suspense fallback={<LoadingScreen label={t("completingSignIn")} />}>
      <SsoLoginComplete />
    </Suspense>
  );
}
