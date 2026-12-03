"use client";

import { useLocale, useTranslations } from "next-intl";
import { History } from "lucide-react";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { LoadingScreen } from "@/components/loading-screen";
import {
  useDealHistoryQuery,
  useGetOrganizationQuery,
  useGetPersonQuery,
  useOrganizationHistoryQuery,
  usePersonHistoryQuery,
} from "@/lib/crm/api";
import { formatDateTime, formatHistoryValue, formatRelative } from "@/lib/crm/format";
import { useCrmEnums } from "@/lib/crm/i18n";
import { fallbackName, type HistoryEntry, type UnnamedKind } from "@/lib/crm/types";

type Props =
  | { kind: "person"; id: string }
  | { kind: "organization"; id: string }
  | { kind: "deal"; id: number };

function useHistory(props: Props) {
  const person = usePersonHistoryQuery(props.kind === "person" ? props.id : "", {
    skip: props.kind !== "person",
  });
  const organization = useOrganizationHistoryQuery(props.kind === "organization" ? props.id : "", {
    skip: props.kind !== "organization",
  });
  const deal = useDealHistoryQuery(props.kind === "deal" ? props.id : 0, {
    skip: props.kind !== "deal",
  });
  if (props.kind === "person") return person;
  if (props.kind === "organization") return organization;
  return deal;
}

type FieldNamespace = "persons" | "organizations" | "deals";
type Names = Partial<Record<string, (value: string) => string | undefined>>;

/** A linked person or organization by name, or its id once it is gone. */
function LinkedName({ field, id }: { field: "person" | "organization"; id: string }) {
  const person = useGetPersonQuery(id, { skip: field !== "person" });
  const organization = useGetOrganizationQuery(id, { skip: field !== "organization" });
  return <>{(field === "person" ? person.data?.name : organization.data?.name) ?? id}</>;
}

/** The DM keeps raw columns: codes, ids and UTC times read as the record shows them. */
function Value({ field, value, names }: { field: string; value: string; names: Names }) {
  const t = useTranslations("history");
  const tn = useTranslations("names");
  const locale = useLocale();
  const text = formatHistoryValue(value, locale, names[field]);
  if (text === null) return <>{field === "owner" ? tn("unassigned") : t("empty")}</>;
  if (field === "person" || field === "organization")
    return <LinkedName field={field} id={value} />;
  return <>{text}</>;
}

function Diff({
  changes,
  ns,
  names,
}: {
  changes: NonNullable<HistoryEntry["changes"]>;
  ns: FieldNamespace;
  names: Names;
}) {
  const tf = useTranslations("fields");
  // The DM names columns; show the field label where one exists.
  const label = (field: string) => {
    const key = `${ns}.${field}` as never;
    return tf.has(key) ? tf(key) : field;
  };
  return (
    <dl className="mt-1 grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
      {Object.entries(changes).map(([field, [before, after]]) => (
        <div key={field} className="contents">
          <dt title={label(field)} className="truncate text-[11px] text-gray-500">
            {label(field)}
          </dt>
          <dd className="min-w-0 text-gray-700">
            <span className="text-gray-400 line-through">
              <Value field={field} value={before} names={names} />
            </span>{" "}
            <span aria-hidden>→</span>{" "}
            <span className="font-medium text-gray-900">
              <Value field={field} value={after} names={names} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The most entries the history route returns, newest first. */
const HISTORY_LIMIT = 200;

/** The record's audit entries, newest first: creation and field changes. */
export function HistoryTab(props: Props) {
  const t = useTranslations("history");
  const locale = useLocale();
  const { data, isLoading, isFetching, error } = useHistory(props);
  const ns: FieldNamespace =
    props.kind === "person" ? "persons" : props.kind === "organization" ? "organizations" : "deals";
  const enums = useCrmEnums();
  const tn = useTranslations("names");
  // The history route keeps ids and names none of them (FR-044).
  const unnamed = (kind: UnnamedKind) => (id: string) => fallbackName(tn, kind, id);
  const names: Names = {
    lifecycle_stage: enums.lifecycle,
    status: enums.dealStatus,
    stage: unnamed("stage"),
    pipeline: unnamed("pipeline"),
    source: unnamed("source"),
    owner: unnamed("owner"),
  };

  if (isLoading) return <LoadingScreen className="h-48 min-h-0 bg-transparent" />;
  // A failed refetch keeps what is on screen: the error shows only when there is nothing to keep.
  if (error && !data) return <LoadError error={error} />;
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={<History strokeWidth={1.75} />}
        title={t("emptyTitle")}
        description={t("emptyDescription")}
      />
    );
  }
  return (
    <>
      <ol
        aria-busy={isFetching}
        className="divide-y divide-gray-100 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white"
      >
        {data.map((entry) => (
          <li key={entry.id} className="px-4 py-3">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
              <span className="font-medium text-gray-900">
                {entry.actor_username ?? t("system")}
              </span>
              <span className="text-gray-600">{t(`action.${entry.action}`)}</span>
              <time
                dateTime={entry.timestamp}
                title={formatDateTime(entry.timestamp, locale)}
                className="text-muted-foreground ml-auto text-xs"
              >
                {formatRelative(entry.timestamp, locale)}
              </time>
            </div>
            {entry.action === "update" && entry.changes ? (
              <Diff changes={entry.changes} ns={ns} names={names} />
            ) : null}
          </li>
        ))}
      </ol>
      {data.length >= HISTORY_LIMIT ? (
        <p className="text-muted-foreground mt-2 px-1 text-xs">
          {t("truncated", { count: HISTORY_LIMIT })}
        </p>
      ) : null}
    </>
  );
}
