"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/crm/empty-state";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { useGetTagQuery, useListPersonsQuery } from "@/lib/crm/api";
import { searchResult } from "@/lib/crm/lead-searches";

const PAGE_SIZE = 50;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The people one search found, read from People by the search's tag. */
export function LeadResults({ tagId }: { tagId: number }) {
  const t = useTranslations("leads");
  const { href } = useSession();
  const [page, setPage] = useState(1);
  const tag = useGetTagQuery(tagId);
  const people = useListPersonsQuery({ tags: String(tagId), page, page_size: PAGE_SIZE });
  const error = tag.error ?? people.error;
  if (error) return <LoadError error={error} />;
  if (!tag.data || !people.data) return <LoadingScreen className="h-full min-h-0" />;
  const result = searchResult(tag.data);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            {result?.course ?? tag.data.name}
          </h2>
          {result ? (
            <p className="text-muted-foreground mt-1 text-sm">
              {t("summary", {
                saved: result.saved,
                already: result.already,
                left: result.left ?? result.found - result.saved - result.already - result.failed,
              })}
            </p>
          ) : null}
          {result?.failed ? (
            <p className="mt-1 text-sm text-red-600">{t("unsaved", { count: result.failed })}</p>
          ) : null}
        </div>
        <Link href={href("/leads")} className="text-sm text-[#0058cc] hover:underline">
          {t("backToSearch")}
        </Link>
      </div>
      {people.data.count === 0 ? (
        <EmptyState title={t("none.title")} description={t("none.description")} />
      ) : (
        <ul className="divide-y divide-gray-100">
          {people.data.results.map((p) => (
            <li
              key={p.id}
              className="grid gap-x-6 gap-y-1.5 py-3 text-sm md:grid-cols-[1.2fr_1fr_1.3fr_1.5fr]"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <EntityAvatar name={p.name} size="sm" />
                <div className="min-w-0">
                  <Link
                    href={href(`/people/${p.id}`)}
                    className="font-medium text-gray-900 hover:underline"
                  >
                    {p.name}
                  </Link>
                  <p className="text-muted-foreground text-xs">{p.job_title}</p>
                </div>
              </div>
              <div className="text-gray-900">
                {p.organization_name}
                <p className="text-muted-foreground text-xs">{str(p.metadata?.location)}</p>
              </div>
              <div className="min-w-0 break-words text-gray-900">
                {p.primary_email}
                {/^https?:/.test(str(p.metadata?.contact_url)) ? (
                  <a
                    href={str(p.metadata?.contact_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-xs text-[#0058cc] hover:underline"
                  >
                    {t("page")}
                  </a>
                ) : null}
              </div>
              <p className="text-muted-foreground">{str(p.metadata?.why_it_fits)}</p>
            </li>
          ))}
        </ul>
      )}
      {people.data.count > PAGE_SIZE ? (
        <PaginationBar data={people.data} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
      ) : null}
    </>
  );
}
