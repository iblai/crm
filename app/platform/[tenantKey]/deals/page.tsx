"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Handshake, Plus, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/crm/page-header";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { LookupSelect } from "@/components/crm/lookup-select";
import { ViewBar } from "@/components/crm/view-bar";
import { DealBoard } from "@/components/crm/deals/deal-board";
import { DealsTable } from "@/components/crm/deals/deals-table";
import { DealDialog } from "@/components/crm/deals/deal-dialog";
import { useDefaultPipeline } from "@/components/crm/deals/use-lookups";
import { useDebounced } from "@/hooks/use-debounced";
import { useDealBoardQuery, useGetPipelineQuery, useListDealsQuery } from "@/lib/crm/api";
import type { SavedView } from "@/lib/crm/types";
import {
  draftFrom,
  emptyDraft,
  filtersToParams,
  sortsToOrdering,
  type ViewDraft,
} from "@/lib/crm/views";
import { useCanWrite } from "@/components/crm/write-access";

const VIEW_KEY = "crm.deals.view";
const PAGE_SIZE = 50;

/** The unsaved default: a board, as the page has always opened. */
function defaultDraft(): ViewDraft {
  return { ...emptyDraft("deals"), type: "kanban" };
}

export default function DealsPage() {
  const tn = useTranslations("nav");
  return (
    <Suspense fallback={<PageHeader icon={<Handshake />} title={tn("deals")} />}>
      <DealsPageContent />
    </Suspense>
  );
}

function DealsPageContent() {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const router = useRouter();
  const searchParams = useSearchParams();

  const [draft, setDraft] = useState<ViewDraft>(defaultDraft);
  const [pickedPipelineId, setPipelineId] = useState("");
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const canCreate = useCanWrite("deals");
  const [seed, setSeed] = useState<{ person?: string; organization?: string }>({});
  const q = useDebounced(search.trim());

  const defaults = useDefaultPipeline();

  // Remember the layout the user last used for the unsaved view.
  useEffect(() => {
    const stored = window.localStorage.getItem(VIEW_KEY);
    if (stored === "kanban" || stored === "table") {
      setDraft((d) => (d.id ? d : { ...d, type: stored }));
    }
  }, []);
  useEffect(() => {
    if (!draft.id) window.localStorage.setItem(VIEW_KEY, draft.type);
  }, [draft.id, draft.type]);

  // `?new=1&person=…&organization=…` opens the create dialog prefilled.
  useEffect(() => {
    if (!canCreate || searchParams.get("new") !== "1") return;
    setSeed({
      person: searchParams.get("person") ?? undefined,
      organization: searchParams.get("organization") ?? undefined,
    });
    setNewOpen(true);
    router.replace(window.location.pathname);
  }, [searchParams, router, canCreate]);

  // The platform's default pipeline until the user picks another; none is ever picked for them.
  const pipelineId = pickedPipelineId || String(defaults.pipeline?.id ?? "");
  const pid = Number(pipelineId);
  const { currentData: pipeline } = useGetPipelineQuery(pid, { skip: !pipelineId });
  // Stage ids belong to their pipeline: another pipeline drops the stage filters.
  const pickPipeline = (id: number | null) => {
    setPipelineId(id ? String(id) : "");
    setDraft((d) => ({ ...d, filters: d.filters.filter((f) => f.field !== "stage") }));
  };
  const serverFilters = useMemo(() => filtersToParams("deals", draft.filters), [draft.filters]);
  const ordering = sortsToOrdering("deals", draft.sorts);
  const isBoard = draft.type === "kanban";
  // The layout is the unsaved view's remembered preference, not a change to save.
  const unsavedDraft = useMemo(() => ({ ...defaultDraft(), type: draft.type }), [draft.type]);

  // A new query starts on page 1 without an effect: the page lives with its key.
  const pagingKey = JSON.stringify([pipelineId, q, serverFilters, ordering]);
  const [paging, setPaging] = useState({ key: pagingKey, page: 1 });
  const page = paging.key === pagingKey ? paging.page : 1;
  const setPage = (next: number) => setPaging({ key: pagingKey, page: next });

  const boardQuery = useDealBoardQuery(
    {
      ...serverFilters,
      pipeline: pid,
      search: [serverFilters.search, q].filter(Boolean).join(" ") || undefined,
      limit: 100,
    },
    { skip: !isBoard || !pipelineId },
  );
  const tableQuery = useListDealsQuery(
    {
      ...serverFilters,
      pipeline: pid,
      search: [serverFilters.search, q].filter(Boolean).join(" ") || undefined,
      ordering,
      page,
      page_size: PAGE_SIZE,
    },
    { skip: isBoard || !pipelineId },
  );
  // What another pipeline left is never shown, even while this one loads (FR-050).
  const board = boardQuery.data?.pipeline.id === pid ? boardQuery.data : undefined;
  const tableDeals = tableQuery.data?.results.some((d) => d.pipeline !== pid)
    ? undefined
    : tableQuery.data;
  const boardLoading = boardQuery.isFetching && !board;
  const tableLoading = tableQuery.isFetching && !tableDeals;
  const boardError = boardQuery.error;
  const tableError = tableQuery.error;

  const tableRows = tableDeals?.results ?? [];
  const visibleColumns = useMemo(
    () => draft.columns.filter((c) => c.visible).map((c) => c.id),
    [draft.columns],
  );

  const selectView = (view: SavedView | null) =>
    setDraft(view ? draftFrom(view) : { ...defaultDraft(), type: draft.type });

  const boardCount = board?.stages.reduce((sum, s) => sum + s.count, 0) ?? null;
  const count = isBoard ? boardCount : (tableDeals?.count ?? null);
  const filtersActive = draft.filters.length > 0 || q.length > 0;
  const clearFilters = () => {
    setSearch("");
    setDraft((d) => ({ ...d, filters: [] }));
  };

  // The board waits on both the pipeline and the deals before it can say
  // "no deals" — otherwise the empty state flashes on every load.
  const noPipeline = !pipelineId && defaults.none;
  const noDefault = !pipelineId && defaults.noDefault;
  const boardBusy = boardLoading || (!pipelineId && defaults.isLoading);
  const loadError = defaults.error ?? (isBoard ? boardError : tableError);
  // A pipeline without stages is the board's own message, not "no deals yet".
  const isEmpty = isBoard
    ? !boardBusy && boardCount === 0 && !!board?.stages.length && !filtersActive
    : !tableLoading && (tableDeals?.count ?? 0) === 0 && !filtersActive;
  const showStage = (stage: number) =>
    setDraft((d) => ({
      ...d,
      type: "table",
      filters: [
        ...d.filters.filter((f) => f.field !== "stage"),
        { field: "stage", op: "is", value: String(stage) },
      ],
    }));

  return (
    <>
      <PageHeader
        icon={<Handshake />}
        title={tn("deals")}
        count={count}
        description={t("list.description")}
        actions={
          canCreate ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="sm"
                    className="ibl-button-primary"
                    onClick={() => {
                      setSeed({});
                      setNewOpen(true);
                    }}
                  />
                }
              >
                <Plus data-icon="inline-start" /> {t("newDeal")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("list.newHint")}</TooltipContent>
            </Tooltip>
          ) : undefined
        }
        toolbar={
          <>
            <LookupSelect
              kind="pipeline"
              value={pipelineId ? pid : null}
              onChange={pickPipeline}
              label={t("fields.pipeline")}
              className="w-44"
            />
            <div className="relative w-56">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("list.searchPlaceholder")}
                className="h-8 pl-7 text-sm"
                aria-label={t("list.searchLabel")}
              />
            </div>
            {filtersActive ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X data-icon="inline-start" /> {tc("clear")}
              </Button>
            ) : null}
            <ViewBar
              objectType="deals"
              draft={draft}
              onChange={setDraft}
              onSelectView={selectView}
              stageOptions={(pipeline?.stages ?? []).map((s) => ({
                value: String(s.id),
                label: s.name,
              }))}
              defaultDraft={unsavedDraft}
              canKanban
              className="basis-full"
            />
          </>
        }
      />

      {loadError ? (
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <LoadError error={loadError} />
        </div>
      ) : noPipeline || noDefault ? (
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <EmptyState
            icon={<Handshake />}
            title={t(noPipeline ? "board.noPipeline" : "board.noDefault")}
            description={noDefault ? t("board.noDefaultHint") : undefined}
          />
        </div>
      ) : isEmpty ? (
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <EmptyState
            icon={<Handshake />}
            title={t("list.emptyTitle")}
            description={t("list.emptyDescription")}
            action={
              canCreate ? (
                <Button
                  className="ibl-button-primary"
                  onClick={() => {
                    setSeed({});
                    setNewOpen(true);
                  }}
                >
                  <Plus data-icon="inline-start" /> {t("newDeal")}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : isBoard ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <DealBoard
            board={board}
            // A reload keeps the board on screen, marked busy.
            isLoading={boardBusy || boardQuery.isFetching}
            onShowStage={showStage}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-auto p-4 md:p-6">
            <DealsTable
              deals={tableRows}
              isLoading={tableLoading}
              stages={pipeline?.stages}
              columns={visibleColumns}
            />
            {!tableLoading && tableRows.length === 0 ? (
              <p className="text-muted-foreground py-10 text-center text-sm">
                {t("list.noMatches")}
              </p>
            ) : null}
          </div>
          <PaginationBar
            data={tableDeals}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            label={t("list.paginationLabel", { count: tableDeals?.count ?? 0 })}
          />
        </div>
      )}

      <DealDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        defaultPerson={seed.person}
        defaultOrganization={seed.organization}
        defaultPipeline={pipelineId ? Number(pipelineId) : undefined}
      />
    </>
  );
}
