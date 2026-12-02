"use client";

import { WebContainersI18nProvider } from "@iblai/iblai-js/web-containers/next";
import { LOCALE } from "@/i18n/config";

/** Pins the SDK's components (UserProfileModal and the rest) to English, as the app is (FR-110). */
export function WebContainersLocaleProvider({ children }: { children: React.ReactNode }) {
  return <WebContainersI18nProvider locale={LOCALE}>{children}</WebContainersI18nProvider>;
}
