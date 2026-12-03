"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Building2,
  CircleCheckBig,
  CircleX,
  Handshake,
  RotateCcw,
  Trash2,
  User,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DealStatusBadge } from "@/components/crm/badges";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { FieldRow, InlineSelect, InlineText } from "@/components/crm/inline-field";
import { LookupSelect, type LookupItem } from "@/components/crm/lookup-select";
import { OwnerSelect } from "@/components/crm/owner-select";
import { TagPicker } from "@/components/crm/tag-picker";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { FavoriteButton } from "@/components/crm/favorite-button";
import { HistoryTab } from "@/components/crm/history-tab";
import { SearchPicker } from "@/components/crm/search-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { isOverdue } from "@/components/crm/deals/deal-card";
import { StageStepper } from "@/components/crm/deals/stage-stepper";
import { LostDialog } from "@/components/crm/deals/lost-dialog";
import { openStages } from "@/components/crm/deals/use-lookups";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useAttachDealTagMutation,
  useDeleteDealMutation,
  useDetachDealTagMutation,
  useGetDealQuery,
  useGetPipelineQuery,
  useMarkDealLostMutation,
  useMarkDealWonMutation,
  useMoveDealStageMutation,
  useDealHistoryQuery,
  useUpdateDealMutation,
} from "@/lib/crm/api";
import { currencies, isDealValue, reopenStage, stageTransition } from "@/lib/crm/deals";
import { formatCurrency, formatDate, formatDateTime, formatRelative } from "@/lib/crm/format";
import { fallbackName, type DealInput, type Pipeline, type PipelineStage } from "@/lib/crm/types";
import { cn } from "@/lib/utils";
import { useCanWrite } from "@/components/crm/write-access";
import config from "@/lib/iblai/config";

export default function DealDetailPage() {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const tu = useTranslations("names");
  const locale = useLocale();
  const params = useParams<{ id: string }>();
  const dealId = Number(params?.id);
  const router = useRouter();
  const { href } = useSession();

  const {
    data: deal,
    isLoading,
    isFetching,
    error,
  } = useGetDealQuery(dealId, { skip: !Number.isFinite(dealId) });
  // The deal's own pipeline names its stages (never the last one's, mid-move).
  const { currentData: pipeline, isLoading: pipelineLoading } = useGetPipelineQuery(
    deal?.pipeline ?? 0,
    { skip: !deal },
  );
  const [updateDeal] = useUpdateDealMutation();
  const [moveStage, { isLoading: moving }] = useMoveDealStageMutation();
  const [markWon, { isLoading: winning }] = useMarkDealWonMutation();
  const [markLost, { isLoading: losing }] = useMarkDealLostMutation();
  const [removeDeal, { isLoading: removing }] = useDeleteDealMutation();
  const [attachTag] = useAttachDealTagMutation();
  const [detachTag] = useDetachDealTagMutation();
  const toastApiError = useToastApiError();

  // Kept while the dialog closes, so its words don't change under the closing animation.
  const [pendingStage, setPendingStage] = useState<{ stage: PipelineStage; reopen: boolean }>();
  const [confirmMove, setConfirmMove] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [lostStage, setLostStage] = useState<PipelineStage | null>(null);
  const [confirmWon, setConfirmWon] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canEdit = useCanWrite("deals");

  useBreadcrumbs(
    useMemo(
      () => [{ label: tn("deals"), href: href("/deals") }, { label: deal?.title ?? t("deal") }],
      [href, deal?.title, t, tn],
    ),
  );

  // A closed deal reopens to the stage it left (FR-056): its history names it.
  const { currentData: history, isError: historyFailed } = useDealHistoryQuery(deal?.id ?? 0, {
    skip: !deal || deal.status === "open",
  });
  const reopenTo = reopenStage(openStages(pipeline), history, deal?.stage);

  const patch = async (body: DealInput) => {
    if (!deal) return;
    try {
      await updateDeal({ id: deal.id, body }).unwrap();
    } catch (err) {
      toastApiError(err);
      return false;
    }
  };

  const doMove = async (stageId: number, message: string) => {
    if (!deal) return;
    try {
      await moveStage({ id: deal.id, stage_id: stageId }).unwrap();
      setConfirmMove(false);
      toast.success(message);
    } catch (err) {
      // A refused move keeps its question open, saying why (FR-053).
      toastApiError(err, t("toast.moveFailed"));
    }
  };

  if (!Number.isFinite(dealId) || errorStatus(error) === 404) {
    return (
      <div className="flex-1 overflow-auto p-6">
        <EmptyState
          icon={<Handshake />}
          title={t("detail.notFoundTitle")}
          description={t("detail.notFoundDescription")}
          action={
            <Button variant="outline" onClick={() => router.push(href("/deals"))}>
              {t("detail.backToDeals")}
            </Button>
          }
        />
      </div>
    );
  }

  // A failed refetch (offline) keeps the deal on screen; reconnecting reloads it.
  if (error && !deal) {
    return (
      <div className="flex-1 overflow-auto p-6">
        <LoadError error={error} />
      </div>
    );
  }

  // The stage pills and the pipeline's names are part of the header: wait for them too.
  if (isLoading || pipelineLoading || !deal) return <LoadingScreen className="min-h-0 flex-1" />;

  const pipelineName = pipeline?.name ?? fallbackName(tu, "pipeline", deal.pipeline);
  const stage = pipeline?.stages.find((s) => s.id === deal.stage);
  const closed = deal.status !== "open";
  // Reopen waits for the history that names the stage the deal left; without one, the first open stage.
  const historyPending = closed && !history && !historyFailed;
  const overdue = isOverdue(deal.expected_close_date, deal.status);
  const askMove = (stage: PipelineStage) => {
    setPendingStage({ stage, reopen: closed && !stage.is_won && !stage.is_lost });
    setConfirmMove(true);
  };

  const onStageSelect = (target: PipelineStage) => {
    const kind = stageTransition(deal, target);
    if (kind === "lost") {
      setLostStage(target);
      setLostOpen(true);
    } else if (kind === "move") {
      void doMove(target.id, t("toast.moved", { stage: target.name }));
    } else if (kind !== "none") {
      askMove(target);
    }
  };

  // Another pipeline is a PATCH of both fields, to its first open stage: `move-stage/` refuses
  // another pipeline's stage. The pills move it on from there.
  const changePipeline = (id: number | null, picked?: LookupItem) => {
    if (!id || id === deal.pipeline) return;
    const first = openStages(picked as Pipeline | undefined)[0];
    if (!first) {
      toast.error(t("dialog.noStages"));
      return;
    }
    void patch({ pipeline: id, stage: first.id });
  };

  return (
    <div className="flex-1 overflow-auto" aria-busy={isFetching}>
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-6">
        {/* ------------------------------------------------------- header */}
        <section
          className={cn(
            "rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:p-5",
            deal.status === "won" && "border-emerald-200",
            deal.status === "lost" && "border-rose-200",
            deal.status === "open" && "border-[var(--border-color,#e5e7eb)]",
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
              <EntityAvatar name={deal.title} seed={deal.id} kind="deal" size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="min-w-0 text-lg font-semibold text-gray-900">
                    <InlineText
                      value={deal.title}
                      maxLength={255}
                      required
                      label={t("fields.title")}
                      onSave={(v) => patch({ title: v.trim() })}
                      disabled={!canEdit}
                      placeholder={t("detail.untitled")}
                    />
                  </h1>
                  <DealStatusBadge status={deal.status} />
                </div>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 tabular-nums">
                  {formatCurrency(deal.lead_value, deal.currency, locale)}
                </p>
                <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <Link
                    href={href(`/people/${deal.person}`)}
                    className="inline-flex items-center gap-1 text-[#0058cc] hover:underline"
                  >
                    <User className="size-3" />
                    {deal.person_name}
                  </Link>
                  {deal.organization ? (
                    <Link
                      href={href(`/organizations/${deal.organization}`)}
                      className="inline-flex items-center gap-1 text-[#0058cc] hover:underline"
                    >
                      <Building2 className="size-3" />
                      {deal.organization_name ?? t("fields.organization")}
                    </Link>
                  ) : null}
                  <span>{pipelineName}</span>
                  {deal.expected_close_date ? (
                    <span className={cn(overdue && "font-medium text-rose-600")}>
                      {t(overdue ? "closeDate.overdue" : "closeDate.closes", {
                        date: formatDate(deal.expected_close_date, locale),
                      })}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <FavoriteButton target={{ deal: deal.id }} />
              {!canEdit ? null : closed ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!reopenTo || moving || historyPending}
                        onClick={() => reopenTo && askMove(reopenTo)}
                      />
                    }
                  >
                    <RotateCcw data-icon="inline-start" /> {t("actions.reopen")}
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {t("detail.reopenHint", {
                      stage: reopenTo?.name ?? t("detail.firstStage"),
                    })}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          size="sm"
                          className="ibl-button-primary"
                          onClick={() => setConfirmWon(true)}
                          disabled={winning}
                        />
                      }
                    >
                      <CircleCheckBig data-icon="inline-start" /> {t("actions.markWon")}
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("detail.markWonHint")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setLostStage(null);
                            setLostOpen(true);
                          }}
                          disabled={losing}
                        />
                      }
                    >
                      <CircleX data-icon="inline-start" /> {t("actions.markLost")}
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("detail.markLostHint")}</TooltipContent>
                  </Tooltip>
                </>
              )}
              {canEdit ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("detail.deleteLabel")}
                        className="text-gray-400 hover:text-rose-600"
                        onClick={() => setConfirmDelete(true)}
                      />
                    }
                  >
                    <Trash2 />
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("detail.deleteHint")}</TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          </div>

          <div className="mt-4 border-t border-gray-100 pt-3">
            <StageStepper
              pipeline={pipeline}
              currentStageId={deal.stage}
              status={deal.status}
              onSelect={onStageSelect}
              disabled={moving || winning || losing}
              readOnly={!canEdit}
            />
          </div>
        </section>

        {/* --------------------------------------------- fields + timeline */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <aside className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <h2 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
              {tc("details")}
            </h2>
            <dl className="divide-y divide-gray-100">
              <FieldRow label={t("fields.person")}>
                <div className="space-y-1">
                  <SearchPicker
                    kind="person"
                    value={deal.person}
                    label={deal.person_name}
                    required
                    onChange={(id, hit) => {
                      if (!id) return;
                      // The server refuses a person from another organization unless both change.
                      void patch(
                        deal.organization
                          ? { person: id, organization: hit?.organization ?? null }
                          : { person: id },
                      );
                    }}
                    disabled={!canEdit}
                    size="sm"
                    className="h-8 border-transparent bg-transparent shadow-none hover:bg-gray-50"
                  />
                  <Link
                    href={href(`/people/${deal.person}`)}
                    className="ml-1.5 text-xs text-[#0058cc] hover:underline"
                  >
                    {t("detail.openPerson")}
                  </Link>
                </div>
              </FieldRow>

              <FieldRow label={t("fields.organization")}>
                <div className="space-y-1">
                  <SearchPicker
                    kind="organization"
                    value={deal.organization}
                    label={deal.organization_name}
                    onChange={(id) => void patch({ organization: id })}
                    disabled={!canEdit}
                    placeholder={t("fields.noOrganization")}
                    size="sm"
                    className="h-8 border-transparent bg-transparent shadow-none hover:bg-gray-50"
                  />
                  {deal.organization ? (
                    <Link
                      href={href(`/organizations/${deal.organization}`)}
                      className="ml-1.5 text-xs text-[#0058cc] hover:underline"
                    >
                      {t("detail.openOrganization")}
                    </Link>
                  ) : null}
                </div>
              </FieldRow>

              <FieldRow label={t("fields.pipeline")}>
                {closed ? (
                  <span className="text-gray-700">{pipelineName}</span>
                ) : (
                  <LookupSelect
                    kind="pipeline"
                    value={deal.pipeline}
                    onChange={changePipeline}
                    disabled={!canEdit}
                    label={t("fields.pipeline")}
                    className="h-8 w-full border-transparent bg-transparent shadow-none hover:bg-gray-50"
                  />
                )}
              </FieldRow>

              <FieldRow label={t("fields.stage")} hint={t("detail.stageHint")}>
                <span className="text-gray-700">
                  {stage?.name ?? fallbackName(tu, "stage", deal.stage)}
                </span>
              </FieldRow>

              <FieldRow label={t("fields.value")}>
                <InlineText
                  value={deal.lead_value ?? ""}
                  type="number"
                  required
                  validate={(v) => (isDealValue(v) ? undefined : t("dialog.valueInvalid"))}
                  onSave={(v) => patch({ lead_value: String(Number(v)) })}
                  disabled={!canEdit}
                  placeholder={t("detail.noValue")}
                  render={(v) => formatCurrency(v, deal.currency, locale)}
                />
              </FieldRow>

              <FieldRow label={t("fields.currency")}>
                <InlineSelect
                  value={deal.currency ?? "USD"}
                  options={currencies(config.defaultCurrency(), deal.currency).map((c) => ({
                    value: c,
                    label: c,
                  }))}
                  onSave={(v) => patch({ currency: v })}
                  disabled={!canEdit}
                />
              </FieldRow>

              <FieldRow label={t("fields.source")} hint={t("detail.sourceHint")}>
                <LookupSelect
                  kind="source"
                  value={deal.source ?? null}
                  onChange={(id) => {
                    if (id !== (deal.source ?? null)) void patch({ source: id });
                  }}
                  label={t("fields.source")}
                  emptyLabel={t("fields.noSource")}
                  disabled={!canEdit}
                  className="h-8 w-full border-transparent bg-transparent shadow-none hover:bg-gray-50"
                />
              </FieldRow>

              <FieldRow label={tc("owner")}>
                <OwnerSelect
                  value={deal.owner}
                  onChange={(o) => void patch({ owner: o })}
                  disabled={!canEdit}
                  size="sm"
                  className="border-transparent bg-transparent shadow-none hover:bg-gray-50"
                />
              </FieldRow>

              <FieldRow label={t("fields.expectedClose")} hint={t("detail.expectedCloseHint")}>
                <InlineText
                  value={deal.expected_close_date ?? ""}
                  type="date"
                  onSave={(v) => patch({ expected_close_date: v || null })}
                  disabled={!canEdit}
                  placeholder={t("detail.noDate")}
                  render={(v) => (
                    <span className={cn(overdue && "font-medium text-rose-600")}>
                      {formatDate(v, locale)}
                    </span>
                  )}
                />
              </FieldRow>

              {closed ? (
                <FieldRow label={t("fields.closedAt")}>
                  <span className="text-gray-700">{formatDateTime(deal.closed_at, locale)}</span>
                </FieldRow>
              ) : null}

              {deal.status === "lost" ? (
                <FieldRow label={t("fields.lostReason")}>
                  <span className="text-rose-700">{deal.lost_reason || "—"}</span>
                </FieldRow>
              ) : null}

              <FieldRow label={tc("tags")} hint={t("detail.tagsHint")}>
                <TagPicker
                  tags={deal.tags ?? []}
                  onAttach={(tagId) => attachTag({ id: deal.id, tag_id: tagId }).unwrap()}
                  onDetach={(tagId) => detachTag({ id: deal.id, tag_id: tagId }).unwrap()}
                  disabled={!canEdit}
                  compact
                />
              </FieldRow>

              <FieldRow label={tc("description")}>
                <InlineText
                  value={deal.description ?? ""}
                  multiline
                  onSave={(v) => patch({ description: v })}
                  disabled={!canEdit}
                  placeholder={t("detail.descriptionPlaceholder")}
                />
              </FieldRow>

              <FieldRow label={tc("created")}>
                <span className="text-gray-600" title={formatDateTime(deal.created_at, locale)}>
                  {formatRelative(deal.created_at, locale)}
                </span>
              </FieldRow>

              <FieldRow label={tc("updated")}>
                <span className="text-gray-600" title={formatDateTime(deal.updated_at, locale)}>
                  {formatRelative(deal.updated_at, locale)}
                </span>
              </FieldRow>
            </dl>
          </aside>

          <section className="min-w-0">
            <Tabs defaultValue="timeline">
              <TabsList variant="line">
                <TabsTrigger value="timeline">{t("detail.activity")}</TabsTrigger>
                <TabsTrigger value="history">{tc("history")}</TabsTrigger>
              </TabsList>
              <TabsContent value="timeline" className="pt-4">
                <ActivityTimeline deal={deal.id} />
              </TabsContent>
              <TabsContent value="history" className="pt-4">
                <HistoryTab kind="deal" id={deal.id} />
              </TabsContent>
            </Tabs>
          </section>
        </div>
      </div>

      {/* ------------------------------------------------------- dialogs */}
      <ConfirmDialog
        open={confirmMove}
        onOpenChange={setConfirmMove}
        title={
          pendingStage?.reopen
            ? t("confirm.reopenTitle")
            : t("confirm.moveTitle", { stage: pendingStage?.stage.name ?? t("confirm.stage") })
        }
        description={
          pendingStage?.reopen
            ? t("confirm.reopenDescription", { stage: pendingStage.stage.name })
            : t(
                pendingStage?.stage.is_won
                  ? "confirm.moveWonDescription"
                  : "confirm.moveDescription",
                {
                  title: deal.title,
                  stage: pendingStage?.stage.name ?? t("confirm.thisStage"),
                },
              )
        }
        confirmLabel={pendingStage?.reopen ? t("actions.reopen") : t("confirm.move")}
        loading={moving}
        onConfirm={() =>
          pendingStage
            ? doMove(
                pendingStage.stage.id,
                pendingStage.reopen
                  ? t("toast.reopened")
                  : t("toast.moved", { stage: pendingStage.stage.name }),
              )
            : undefined
        }
      />

      <ConfirmDialog
        open={confirmWon}
        onOpenChange={setConfirmWon}
        title={t("confirm.wonTitle")}
        description={t("confirm.wonDescription", {
          title: deal.title,
          value: formatCurrency(deal.lead_value, deal.currency, locale),
        })}
        confirmLabel={t("actions.markWon")}
        loading={winning}
        onConfirm={async () => {
          try {
            await markWon({ id: deal.id }).unwrap();
            setConfirmWon(false);
            toast.success(t("toast.won"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />

      <LostDialog
        open={lostOpen}
        onOpenChange={setLostOpen}
        loading={losing}
        onConfirm={async (reason) => {
          try {
            await markLost({
              id: deal.id,
              lost_reason: reason,
              stage_code: lostStage?.code,
            }).unwrap();
            setLostOpen(false);
            setLostStage(null);
            toast.success(t("toast.lost"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("confirm.deleteTitle")}
        description={t("confirm.deleteDescription", { title: deal.title })}
        confirmLabel={tc("delete")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await removeDeal(deal.id).unwrap();
            toast.success(t("toast.deleted"));
            router.push(href("/deals"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />
    </div>
  );
}
