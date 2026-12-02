"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/crm/empty-state";
import { useFailureText } from "@/components/crm/people/crm-error";

/** A list or panel that failed to load, with the DM's reason — never an empty state. */
export function LoadError({ error, className }: { error: unknown; className?: string }) {
  const tc = useTranslations("common");
  const errorText = useFailureText();
  return (
    <EmptyState
      icon={<AlertTriangle strokeWidth={1.75} />}
      title={tc("errorLoadTitle")}
      description={errorText(error) ?? undefined}
      className={className}
    />
  );
}
