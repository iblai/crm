"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Handshake, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/loading-screen";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { DealStatusBadge } from "@/components/crm/badges";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { useSession } from "@/hooks/use-session";
import { useListDealsQuery } from "@/lib/crm/api";
import { formatCurrency, formatDate } from "@/lib/crm/format";
import { fallbackName } from "@/lib/crm/types";
import { useCanWrite } from "@/components/crm/write-access";

const th =
  "h-9 whitespace-nowrap px-4 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase";
const td = "border-b border-gray-100 px-4 py-2 align-middle";

/** The tab's page, as the platform's lists page. */
const PAGE_SIZE = 50;

/**
 * The deals attached to a person or an organization, as a compact table on
 * the record's "Deals" tab, paged by the platform. A deal row names no stage,
 * so a stage reads by its id (FR-043); the link goes to the Deals module.
 */
export function DealsMiniTable({
  person,
  organization,
  emptyDescription,
}: {
  person?: string;
  organization?: string;
  emptyDescription?: string;
}) {
  const t = useTranslations("people");
  const tn = useTranslations("names");
  const tDeals = useTranslations("deals");
  const locale = useLocale();
  const router = useRouter();
  const { href } = useSession();
  const [page, setPage] = useState(1);
  const canCreate = useCanWrite("deals");
  const { data, isLoading, isFetching, error } = useListDealsQuery(
    { person, organization, page, page_size: PAGE_SIZE },
    { skip: !person && !organization },
  );

  const newDealHref = person
    ? href(`/deals?new=1&person=${person}`)
    : href(`/deals?new=1&organization=${organization ?? ""}`);

  const deals = data?.results ?? [];

  if (isLoading) return <LoadingScreen className="h-48 min-h-0 bg-transparent" />;

  if (error && !data) return <LoadError error={error} />;

  if (!deals.length) {
    return (
      <EmptyState
        icon={<Handshake strokeWidth={1.75} />}
        title={t("dealsTable.empty")}
        description={emptyDescription ?? t("dealsTable.emptyHint")}
        action={
          canCreate ? (
            <Button
              className="ibl-button-primary"
              size="sm"
              onClick={() => router.push(newDealHref)}
            >
              <Plus data-icon="inline-start" strokeWidth={1.75} /> {t("dealsTable.newDeal")}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div
      aria-busy={isFetching}
      className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium">
          {t("dealsTable.count", { count: data?.count ?? deals.length })}
        </span>
        {canCreate ? (
          <Button variant="outline" size="sm" onClick={() => router.push(newDealHref)}>
            <Plus data-icon="inline-start" strokeWidth={1.75} /> {t("dealsTable.newDeal")}
          </Button>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${th} border-b border-gray-100`}>
                {t("dealsTable.deal")}
              </th>
              <th scope="col" className={`${th} border-b border-gray-100`}>
                {t("dealsTable.status")}
              </th>
              <th scope="col" className={`${th} border-b border-gray-100`}>
                {t("dealsTable.value")}
              </th>
              <th scope="col" className={`${th} border-b border-gray-100`}>
                {t("dealsTable.stage")}
              </th>
              <th scope="col" className={`${th} border-b border-gray-100`}>
                {t("dealsTable.expectedClose")}
              </th>
            </tr>
          </thead>
          <tbody>
            {deals.map((d) => (
              <tr
                key={d.id}
                onClick={() => router.push(href(`/deals/${d.id}`))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") router.push(href(`/deals/${d.id}`));
                }}
                tabIndex={0}
                className="cursor-pointer transition-colors outline-none hover:bg-gray-50 focus-visible:bg-gray-50"
              >
                <td className={td}>
                  <Link
                    href={href(`/deals/${d.id}`)}
                    onClick={(e) => e.stopPropagation()}
                    className="font-medium text-gray-900 hover:text-[#0058cc]"
                  >
                    {d.title}
                  </Link>
                </td>
                <td className={td}>
                  <DealStatusBadge status={d.status} />
                </td>
                <td className={`${td} text-gray-700 tabular-nums`}>
                  {formatCurrency(d.lead_value, d.currency, locale)}
                </td>
                <td className={`${td} text-gray-700`}>{fallbackName(tn, "stage", d.stage)}</td>
                <td className={`${td} text-muted-foreground`}>
                  {d.expected_close_date ? formatDate(d.expected_close_date, locale) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.next_page || data?.previous_page ? (
        <PaginationBar
          data={data}
          // The page shown, which is the one asked for once it arrives.
          page={(data.previous_page ?? 0) + 1}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          label={tDeals("list.paginationLabel", { count: data.count })}
          className="md:px-4"
        />
      ) : null}
    </div>
  );
}
