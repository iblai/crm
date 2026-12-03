"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarCheck2, ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/crm/page-header";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SimpleSelect } from "@/components/crm/simple-select";
import { ActivityRow } from "@/components/crm/activity-timeline";
import { InfoTip } from "@/components/crm/info-tip";
import { ActivityDialog } from "@/components/crm/activities/activity-dialog";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  RANGE_OPTIONS,
  SECTIONS,
  sectionParams,
  type Range,
  type Section,
} from "@/lib/crm/activities";
import { useListActivitiesQuery } from "@/lib/crm/api";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useCrmEnums } from "@/lib/crm/i18n";
import type { Activity, ActivityType, Paginated } from "@/lib/crm/types";
import { cn } from "@/lib/utils";
import { useCanWrite } from "@/components/crm/write-access";

/** A section's page, as the platform's lists page. */
const PAGE_SIZE = 50;

type Scope = "mine" | "everyone";
type Status = "open" | "done" | "all";

export default function ActivitiesPage() {
  return (
    <Suspense fallback={<ActivitiesFallback />}>
      <ActivitiesView />
    </Suspense>
  );
}

function ActivitiesFallback() {
  const tn = useTranslations("nav");
  return (
    <>
      <PageHeader icon={<CalendarCheck2 />} title={tn("activities")} />
      <LoadingScreen className="min-h-0 flex-1" />
    </>
  );
}

function ActivitiesView() {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const { activityTypeOptions } = useCrmEnums();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { userId, href } = useSession();
  useBreadcrumbs([{ label: tn("activities"), href: href("/activities") }]);

  // Home's Up next lists everyone's work, so its View all asks for Everyone (FR-072).
  const [scope, setScope] = useState<Scope>(() =>
    searchParams.get("scope") === "everyone" ? "everyone" : "mine",
  );
  const [status, setStatus] = useState<Status>("open");
  const [type, setType] = useState<string>("");
  const [range, setRange] = useState<Range>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const canCreate = useCanWrite("activities");
  const [editing, setEditing] = useState<Activity | undefined>(undefined);
  const [showDone, setShowDone] = useState(false);
  // ponytail: "today" is the day the page opened; a tab left open past midnight keeps it until reload.
  const [now] = useState(() => new Date());

  // `?new=1` (from the command palette / a link) opens the composer once.
  useEffect(() => {
    if (canCreate && searchParams.get("new") === "1") {
      setEditing(undefined);
      setDialogOpen(true);
      router.replace(href("/activities"));
    }
  }, [searchParams, router, href, canCreate]);

  // Without the session's user id "Mine" would silently list everyone's.
  const meUnknown = scope === "mine" && userId == null;
  const filters = {
    range,
    owner: scope === "mine" ? (userId ?? undefined) : undefined,
    type: (type || undefined) as ActivityType | undefined,
  };
  // Every filter change returns each section to its first page: the pages live with the filters.
  const filterKey = JSON.stringify([scope, status, type, range]);
  const [paging, setPaging] = useState({ key: filterKey, pages: {} as Record<string, number> });
  const pageOf = (section: Section) => (paging.key === filterKey && paging.pages[section]) || 1;
  const setPage = (section: Section) => (page: number) =>
    setPaging((p) => ({
      key: filterKey,
      pages: { ...(p.key === filterKey ? p.pages : {}), [section]: page },
    }));

  // Each section is the platform's own query, with its own count and paging (FR-060).
  const shown = SECTIONS.filter((section) =>
    status === "all" ? true : (section === "done") === (status === "done"),
  );
  const asked = (section: Section) => {
    const params = shown.includes(section) && !meUnknown && sectionParams(section, filters, now);
    return params ? { ...params, page: pageOf(section), page_size: PAGE_SIZE } : skipToken;
  };
  const queries: Record<Section, ReturnType<typeof useListActivitiesQuery>> = {
    overdue: useListActivitiesQuery(asked("overdue")),
    today: useListActivitiesQuery(asked("today")),
    upcoming: useListActivitiesQuery(asked("upcoming")),
    done: useListActivitiesQuery(asked("done")),
  };
  const live = shown.filter((section) => asked(section) !== skipToken);
  const isLoading = live.some((section) => queries[section].isLoading);
  const error = live.map((section) => queries[section]).find((q) => q.error && !q.data)?.error;
  const total = live.reduce((sum, section) => sum + (queries[section].data?.count ?? 0), 0);
  const refetching = !isLoading && live.some((section) => queries[section].isFetching);

  const openEdit = (activity?: Activity) => {
    setEditing(activity);
    setDialogOpen(true);
  };

  return (
    <>
      <PageHeader
        icon={<CalendarCheck2 />}
        title={tn("activities")}
        count={isLoading || meUnknown ? null : total}
        description={t("list.description")}
        actions={
          canCreate ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button size="sm" className="ibl-button-primary" onClick={() => openEdit()} />
                }
              >
                <Plus data-icon="inline-start" /> {t("newActivity")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("list.newHint")}</TooltipContent>
            </Tooltip>
          ) : undefined
        }
        toolbar={
          <>
            <ToggleGroup
              value={[scope]}
              onValueChange={(v) => {
                const next = (v[0] as Scope) ?? scope;
                setScope(next);
              }}
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("list.scopeLabel")}
            >
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToggleGroupItem
                      value="mine"
                      className="data-pressed:bg-[#eef6fc] data-pressed:text-[#0058cc]"
                    />
                  }
                >
                  {t("list.mine")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("list.mineHint")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToggleGroupItem
                      value="everyone"
                      className="data-pressed:bg-[#eef6fc] data-pressed:text-[#0058cc]"
                    />
                  }
                >
                  {t("list.everyone")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("list.everyoneHint")}</TooltipContent>
              </Tooltip>
            </ToggleGroup>

            <ToggleGroup
              value={[status]}
              onValueChange={(v) => {
                const next = (v[0] as Status) ?? status;
                setStatus(next);
                // Choosing Done opens the Done section; its header still folds it.
                setShowDone(next === "done");
              }}
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("list.statusLabel")}
            >
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToggleGroupItem
                      value="open"
                      className="data-pressed:bg-[#eef6fc] data-pressed:text-[#0058cc]"
                    />
                  }
                >
                  {tc("open")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("list.openHint")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToggleGroupItem
                      value="done"
                      className="data-pressed:bg-[#eef6fc] data-pressed:text-[#0058cc]"
                    />
                  }
                >
                  {tc("done")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("list.doneHint")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToggleGroupItem
                      value="all"
                      className="data-pressed:bg-[#eef6fc] data-pressed:text-[#0058cc]"
                    />
                  }
                >
                  {tc("all")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("list.allHint")}</TooltipContent>
              </Tooltip>
            </ToggleGroup>

            <SimpleSelect
              value={type}
              onChange={setType}
              options={activityTypeOptions}
              allowEmpty
              emptyLabel={t("list.allTypes")}
              placeholder={t("list.allTypes")}
              size="sm"
              className="w-36"
              aria-label={t("typeLabel")}
            />

            <SimpleSelect
              value={range}
              onChange={(v) => setRange(v as Range)}
              options={RANGE_OPTIONS.map((value) => ({
                value,
                label: value === "overdue" || value === "today" ? tc(value) : t(`range.${value}`),
              }))}
              size="sm"
              className="w-36"
              aria-label={t("list.rangeLabel")}
            />

            {refetching ? <Spinner size="sm" /> : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-auto" aria-busy={refetching}>
        {isLoading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : (
          <div className="flex-1 p-4 md:p-6">
            {meUnknown ? (
              <EmptyState
                icon={<AlertTriangle strokeWidth={1.75} />}
                title={tc("errorLoadTitle")}
                description={t("list.mineUnknown")}
              />
            ) : error ? (
              <LoadError error={error} />
            ) : total === 0 ? (
              <EmptyState
                icon={<CalendarCheck2 />}
                title={t("list.emptyTitle")}
                description={scope === "mine" ? t("list.emptyMine") : t("list.emptyEveryone")}
                action={
                  <Button className="ibl-button-primary" onClick={() => openEdit()}>
                    <Plus data-icon="inline-start" /> {t("newActivity")}
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-6">
                {live.map((section) => (
                  <ActivitySection
                    key={section}
                    kind={section}
                    data={queries[section].data}
                    page={pageOf(section)}
                    onPageChange={setPage(section)}
                    // Done stays folded until opened, or until Done is chosen.
                    folded={section === "done" ? !showDone : undefined}
                    onFold={() => setShowDone((open) => !open)}
                    onEdit={openEdit}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ActivityDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(undefined);
        }}
        activity={editing}
      />
    </>
  );
}

const TONES = {
  // rose-600 is 4.4:1 on the page's #fafbfc; 700 passes AA (FR-116).
  overdue: "text-rose-700",
  today: "text-[#0058cc]",
  upcoming: "text-muted-foreground",
  done: "text-muted-foreground",
};

/** One section: its title and the platform's count, its rows, and its own paging. */
function ActivitySection({
  kind,
  data,
  page,
  onPageChange,
  folded,
  onFold,
  onEdit,
}: {
  kind: Section;
  data?: Paginated<Activity>;
  page: number;
  onPageChange: (page: number) => void;
  /** Done only: whether its rows are folded away under the header. */
  folded?: boolean;
  onFold: () => void;
  onEdit: (activity: Activity) => void;
}) {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  if (!data?.count) return null;
  const count = (
    <span className="rounded-full bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-600 normal-case">
      {data.count}
    </span>
  );
  const heading = "mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase";
  return (
    <section>
      {kind === "done" ? (
        <h2>
          <button
            type="button"
            onClick={onFold}
            className={cn(heading, TONES.done, "hover:text-gray-900")}
            aria-expanded={!folded}
          >
            {folded ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            {tc("done")}
            {count}
          </button>
        </h2>
      ) : (
        <h2 className={cn(heading, TONES[kind])}>
          {kind === "upcoming" ? t("sections.upcoming") : tc(kind)}
          {count}
          <InfoTip label={t(`sections.${kind}About`)}>{t(`sections.${kind}Info`)}</InfoTip>
        </h2>
      )}
      {folded ? null : (
        <>
          <ul className="space-y-2">
            {data.results.map((a) => (
              <ActivityRow
                key={a.id}
                activity={a}
                showDealLink
                showPersonLink
                showOrganizationLink
                onEdit={() => onEdit(a)}
              />
            ))}
          </ul>
          {data.next_page || data.previous_page ? (
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={onPageChange}
              label={t("list.paginationLabel", { count: data.count })}
              className="mt-2 border-t-0 bg-transparent px-0 py-0 md:px-0"
            />
          ) : null}
        </>
      )}
    </section>
  );
}
