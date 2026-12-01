"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { NOTICE_PRIMARY, NOTICE_SECONDARY, NoticeCard } from "@/components/notice-card";
import { errorNotice } from "@/lib/crm/errors";
import { handleLogout } from "@/lib/iblai/auth-utils";

/** The app's error notice, for `/error/<code>` and for routes that do not exist. */
export function ErrorView({ code }: { code: string }) {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  const key = errorNotice(code);
  const message = key
    ? { title: t(`${key}.title`), body: t(`${key}.body`) }
    : { title: tc("errorGeneric"), body: t("fallbackBody") };
  // Signing in again helps only when the sign-in failed (400) or was refused (403).
  const signIn = code === "400" || code === "403";
  return (
    <NoticeCard
      eyebrow={t("code", { code: key ? code : "—" })}
      title={message.title}
      body={message.body}
    >
      <Link href="/" className={signIn ? NOTICE_SECONDARY : NOTICE_PRIMARY}>
        {t("goHome")}
      </Link>
      {signIn ? (
        <button type="button" onClick={() => handleLogout()} className={NOTICE_PRIMARY}>
          {t("signInAgain")}
        </button>
      ) : null}
    </NoticeCard>
  );
}
