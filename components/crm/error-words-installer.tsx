"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { setErrorWords } from "@/lib/crm/errors";

const RECORDS = ["persons", "organizations", "deals", "activities"] as const;

/** Gives the DM's field errors the field's label and the locale's message. */
export function ErrorWordsInstaller() {
  const t = useTranslations("fieldErrors");
  const tf = useTranslations("fields");
  useEffect(() => {
    setErrorWords({
      label: (field) => {
        for (const record of RECORDS) {
          // A DM column name: the label exists only for the fields the CRM shows.
          const key = `${record}.${field}` as Parameters<typeof tf>[0];
          if (tf.has(key)) return tf(key);
        }
        return undefined;
      },
      message: (key, values) => t(key, values),
    });
    return () => setErrorWords(undefined);
  }, [t, tf]);
  return null;
}
