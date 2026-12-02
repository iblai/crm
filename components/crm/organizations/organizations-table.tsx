"use client";

import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { OwnerName } from "@/components/crm/owner-select";
import { TagList } from "@/components/crm/tag-chip";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/crm/format";
import type { Address, Organization } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const th =
  "h-9 whitespace-nowrap px-4 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase border-b border-[var(--border-color,#e5e7eb)]";
const td = "border-b border-gray-100 px-4 py-2 align-middle";

/** The columns a view can hide, by their view field ids; Name always shows. */
export type OrganizationColumn = "location" | "owner" | "tags" | "created_at";
const ALL_COLUMNS: OrganizationColumn[] = ["location", "owner", "tags", "created_at"];

/** "City, Country" — the one-line location we show in the grid. */
export function locationLabel(address?: Address) {
  const parts = [address?.city, address?.country].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );
  return parts.join(", ");
}

/** The organizations grid — compact rows, whole row opens the record. */
export function OrganizationsTable({
  organizations,
  isLoading,
  columns = ALL_COLUMNS,
}: {
  organizations: Organization[];
  isLoading?: boolean;
  /** The view's visible columns (FR-040). */
  columns?: OrganizationColumn[];
}) {
  const t = useTranslations("organizations");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const { href } = useSession();
  const shown = ALL_COLUMNS.filter((c) => columns.includes(c));
  const headings: Record<OrganizationColumn, string> = {
    location: t("table.location"),
    owner: tc("owner"),
    tags: tc("tags"),
    created_at: tc("created"),
  };

  if (isLoading) return <LoadingScreen className="h-full min-h-0" />;

  return (
    <table className="w-full min-w-[48rem] border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-white">
        <tr>
          <th scope="col" className={th}>
            {tc("name")}
          </th>
          {shown.map((c) => (
            <th key={c} scope="col" className={th}>
              {headings[c]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {organizations.map((o) => {
          const location = locationLabel(o.address);
          const cells: Record<OrganizationColumn, ReactNode> = {
            location: (
              <td className={cn(td, location ? "text-gray-700" : "text-muted-foreground")}>
                {location || "—"}
              </td>
            ),
            owner: (
              <td className={`${td} text-gray-700`}>
                <OwnerName ownerId={o.owner} />
              </td>
            ),
            tags: (
              <td className={td}>
                {o.tags?.length ? (
                  <TagList tags={o.tags} max={2} size="xs" />
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
            ),
            created_at: (
              <td className={`${td} text-muted-foreground`}>{formatDate(o.created_at, locale)}</td>
            ),
          };
          return (
            <tr
              key={o.id}
              onClick={() => router.push(href(`/organizations/${o.id}`))}
              className="cursor-pointer transition-colors hover:bg-gray-50"
            >
              <td className={td}>
                <div className="flex items-center gap-2.5">
                  <EntityAvatar name={o.name} seed={o.id} kind="organization" />
                  <Link
                    href={href(`/organizations/${o.id}`)}
                    onClick={(e) => e.stopPropagation()}
                    className="focus-visible:ring-ring/50 truncate rounded-sm font-medium text-gray-900 outline-none focus-visible:ring-[3px]"
                  >
                    {o.name}
                  </Link>
                </div>
              </td>
              {shown.map((c) => (
                <Fragment key={c}>{cells[c]}</Fragment>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
