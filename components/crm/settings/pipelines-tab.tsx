"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CheckCircle2,
  GitBranch,
  GripVertical,
  Layers,
  Plus,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@iblai/iblai-js/web-containers";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { InfoTip } from "@/components/crm/info-tip";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { InlineText } from "@/components/crm/inline-field";
import { SimpleSelect } from "@/components/crm/simple-select";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { codeOf, slugify, wholeNumber } from "@/components/crm/settings/utils";
import { LoadingScreen } from "@/components/loading-screen";
import {
  errorStatus,
  useCreatePipelineMutation,
  useCreateStageMutation,
  useDeletePipelineMutation,
  useDeleteStageMutation,
  useLazyListDealsQuery,
  useListPipelinesQuery,
  useListStagesQuery,
  useUpdatePipelineMutation,
  useReorderStagesMutation,
  useUpdateStageMutation,
} from "@/lib/crm/api";
import { sortStages, truncate } from "@/lib/crm/format";
import { useCrmEnums } from "@/lib/crm/i18n";
import type { Pipeline, PipelineInput, PipelineStage, PipelineStageInput } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

type Terminal = "flight" | "won" | "lost";

/** `taken`: outcomes another stage already holds — Mark won/lost needs one stage each. */
function useTerminalOptions(taken: Terminal[]) {
  const t = useTranslations("settings");
  const { dealStatus } = useCrmEnums();
  return [
    { value: "flight", label: t("pipelines.inFlight") },
    { value: "won", label: dealStatus("won"), disabled: taken.includes("won") },
    { value: "lost", label: dealStatus("lost"), disabled: taken.includes("lost") },
  ];
}

function terminalOf(stage: Pick<PipelineStage, "is_won" | "is_lost">): Terminal {
  if (stage.is_won) return "won";
  if (stage.is_lost) return "lost";
  return "flight";
}

/** A stage is never both won and lost — the picker encodes that. */
type UpdatePipeline = ReturnType<typeof useUpdatePipelineMutation>[0];

/** One default at a time: un-flag `from`, flag `to`, and put `from` back if that fails. */
async function swapDefault(update: UpdatePipeline, from: Pipeline, to: Pipeline) {
  await update({ id: from.id, body: { is_default: false } }).unwrap();
  try {
    await update({ id: to.id, body: { is_default: true } }).unwrap();
  } catch (err) {
    // A failed rollback leaves no default; that error speaks instead.
    await update({ id: from.id, body: { is_default: true } }).unwrap();
    throw err;
  }
}

function terminalBody(value: Terminal) {
  return { is_won: value === "won", is_lost: value === "lost" };
}

/** The pipelines list's page, as the platform's lists page. */
const PAGE_SIZE = 50;

export function PipelinesTab() {
  const t = useTranslations("settings");
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error } = useListPipelinesQuery({
    page,
    page_size: PAGE_SIZE,
  });
  const pipelines = useMemo(() => data?.results ?? [], [data]);
  // The default, asked for by itself: it may sit on another page of the list.
  const { data: defaults } = useListPipelinesQuery({ is_default: true });
  const currentDefault = defaults?.results[0];
  const [pickedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  // The pipeline the user picked, as long as it still exists — otherwise the
  // default one, otherwise the first. Derived, so a refetch never strands us.
  const selected =
    pipelines.find((p) => p.id === pickedId) ?? pipelines.find((p) => p.is_default) ?? pipelines[0];
  const selectedId = selected?.id ?? null;

  if (isLoading) return <LoadingScreen className="h-96 min-h-0" />;

  if (error) return <LoadError error={error} />;

  if (!pipelines.length) {
    return (
      <>
        <EmptyState
          icon={<GitBranch />}
          title={t("pipelines.emptyTitle")}
          description={t("pipelines.emptyDescription")}
          action={
            <Button className="ibl-button-primary" onClick={() => setCreating(true)}>
              <Plus data-icon="inline-start" /> {t("pipelines.new")}
            </Button>
          }
        />
        <PipelineDialog
          open={creating}
          onOpenChange={setCreating}
          onCreated={setSelectedId}
          currentDefault={currentDefault}
        />
      </>
    );
  }

  return (
    <div
      className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]"
      aria-busy={isFetching || undefined}
    >
      <aside className="flex flex-col gap-2 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <ul className="flex flex-col gap-1">
          {pipelines.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelectedId(p.id)}
                aria-current={p.id === selectedId ? "true" : undefined}
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                  p.id === selectedId ? "bg-[#eef6fc]" : "hover:bg-gray-50",
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "truncate text-sm font-medium",
                      p.id === selectedId ? "text-[#0058cc]" : "text-gray-900",
                    )}
                  >
                    {p.name}
                  </span>
                  {p.is_default ? (
                    <span className="rounded-full bg-[#0058cc]/10 px-1.5 py-px text-[11px] font-semibold text-[#0058cc]">
                      {t("pipelines.default")}
                    </span>
                  ) : null}
                </span>
                <span className="text-muted-foreground flex items-center gap-2 text-[11px]">
                  <span className="font-mono">{p.code}</span>
                  <span>·</span>
                  <span>{t("pipelines.stageCount", { count: p.stages?.length ?? 0 })}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {data?.next_page || data?.previous_page ? (
          <PaginationBar
            data={data}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            label={t("pipelines.paginationLabel", { count: data.count })}
            className="border-t-0 bg-transparent px-1 py-1 md:px-1"
          />
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="justify-start border-dashed"
          onClick={() => setCreating(true)}
        >
          <Plus data-icon="inline-start" /> {t("pipelines.new")}
        </Button>
      </aside>

      {selected ? (
        <PipelineEditor
          pipeline={selected}
          currentDefault={currentDefault}
          onDeleted={() => setSelectedId(null)}
        />
      ) : null}

      <PipelineDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={setSelectedId}
        currentDefault={currentDefault}
      />
    </div>
  );
}

function PipelineEditor({
  pipeline,
  currentDefault,
  onDeleted,
}: {
  pipeline: Pipeline;
  /** The pipeline flagged default today; the DM allows one at a time. */
  currentDefault?: Pipeline;
  onDeleted: () => void;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const toastSettingsError = useToastApiError();
  const [update] = useUpdatePipelineMutation();
  const [remove, { isLoading: removing }] = useDeletePipelineMutation();
  const [confirm, setConfirm] = useState(false);
  const [makingDefault, setMakingDefault] = useState(false);

  const patch = async (body: PipelineInput) => {
    try {
      await update({ id: pipeline.id, body }).unwrap();
    } catch (err) {
      toastSettingsError(err);
      return false;
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="max-w-md text-lg font-semibold text-gray-900">
              <InlineText
                value={pipeline.name}
                maxLength={255}
                required
                label={t("pipelines.namePlaceholder")}
                onSave={(v) => patch({ name: v.trim() })}
                placeholder={t("pipelines.namePlaceholder")}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
                {pipeline.code}
              </span>
              {pipeline.is_default ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0058cc]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0058cc]">
                  <Star className="size-3" /> {t("pipelines.defaultPipeline")}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!pipeline.is_default ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={makingDefault}
                      onClick={async () => {
                        setMakingDefault(true);
                        try {
                          if (currentDefault) await swapDefault(update, currentDefault, pipeline);
                          else
                            await update({ id: pipeline.id, body: { is_default: true } }).unwrap();
                          toast.success(
                            t("pipelines.madeDefault", { name: truncate(pipeline.name) }),
                          );
                        } catch (err) {
                          toastSettingsError(err);
                        } finally {
                          setMakingDefault(false);
                        }
                      }}
                    />
                  }
                >
                  <Star data-icon="inline-start" /> {t("pipelines.makeDefault")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("pipelines.makeDefaultHint")}</TooltipContent>
              </Tooltip>
            ) : null}
            {/* New deals land in the default pipeline: another must take its place first. */}
            {!pipeline.is_default ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-gray-500 hover:text-rose-600"
                      onClick={() => setConfirm(true)}
                    />
                  }
                >
                  <Trash2 data-icon="inline-start" /> {tc("delete")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("pipelines.deleteHint")}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>

        <dl className="mt-4 grid gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2">
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
            <dt className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
              {t("pipelines.rottenAfter")}
              <InfoTip label={t("pipelines.rottenLabel")}>{t("pipelines.rottenTip")}</InfoTip>
            </dt>
            <dd className="flex items-center gap-1.5 text-sm text-gray-900">
              <div className="w-20">
                <InlineText
                  value={String(pipeline.rotten_days ?? 30)}
                  type="number"
                  label={t("pipelines.rottenAfter")}
                  validate={(v) =>
                    wholeNumber(v) === null ? t("pipelines.rottenInvalid") : undefined
                  }
                  onSave={(v) => patch({ rotten_days: Number(v) })}
                />
              </div>
              <span className="text-muted-foreground text-xs">{t("pipelines.rottenUnit")}</span>
            </dd>
          </div>
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
            <dt className="text-muted-foreground text-xs font-medium">{t("stages.title")}</dt>
            <dd className="text-sm text-gray-900">{pipeline.stages?.length ?? 0}</dd>
          </div>
        </dl>
      </div>

      <StagesEditor key={pipeline.id} pipeline={pipeline} />

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("deleteTitle", { name: pipeline.name })}
        description={t("pipelines.deleteDescription")}
        confirmLabel={t("pipelines.deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(pipeline.id).unwrap();
            setConfirm(false);
            onDeleted();
            toast.success(t("pipelines.deleted"));
          } catch (err) {
            if (errorStatus(err) === 409) {
              toast.error(t("pipelines.deleteBlocked"));
            } else {
              toastSettingsError(err);
            }
          }
        }}
      />
    </section>
  );
}

function StagesEditor({ pipeline }: { pipeline: Pipeline }) {
  const t = useTranslations("settings");
  const toastSettingsError = useToastApiError();
  const {
    currentData: data,
    isLoading,
    isFetching,
    error,
  } = useListStagesQuery({ pipeline: pipeline.id });
  const [reorderStages] = useReorderStagesMutation();
  const [adding, setAdding] = useState(false);
  // The drag's order, kept only for the server list it was made from.
  const [optimistic, setOptimistic] = useState<{
    base: PipelineStage[];
    next: PipelineStage[];
  } | null>(null);
  const [reordering, setReordering] = useState(false);

  const stages = useMemo(() => sortStages(data?.results ?? []), [data]);
  const order = optimistic?.base === stages ? optimistic.next : stages;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    // A drag during a save or its refetch would race the server order.
    if (!over || active.id === over.id || reordering || isFetching) return;
    const from = order.findIndex((s) => s.id === active.id);
    const to = order.findIndex((s) => s.id === over.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(order, from, to);
    setOptimistic({ base: stages, next });
    setReordering(true);
    try {
      await reorderStages({ pipeline: pipeline.id, order: next.map((s) => s.id) }).unwrap();
      toast.success(t("stages.orderSaved"));
    } catch (err) {
      setOptimistic(null);
      toastSettingsError(err);
    } finally {
      setReordering(false);
    }
  };

  return (
    <div
      className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
      aria-busy={(isFetching && !isLoading) || undefined}
    >
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-[#0058cc]" strokeWidth={1.75} />
          <h3 className="text-sm font-semibold text-gray-900">{t("stages.title")}</h3>
          <span className="text-muted-foreground text-[11px]">{t("stages.reorderHint")}</span>
          {reordering ? <Spinner className="text-muted-foreground size-3.5" /> : null}
        </div>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus data-icon="inline-start" /> {t("stages.add")}
        </Button>
      </div>

      {isLoading ? (
        <LoadingScreen className="h-48 min-h-0 bg-transparent" />
      ) : error ? (
        <LoadError error={error} />
      ) : order.length === 0 ? (
        <p className="text-muted-foreground p-8 text-center text-sm">{t("stages.empty")}</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(e) => void onDragEnd(e)}
        >
          <SortableContext items={order.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ul className="divide-y divide-gray-100">
              {order.map((stage) => (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  pipelineId={pipeline.id}
                  taken={order.filter((s) => s.id !== stage.id).map(terminalOf)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      <AddStageDialog
        open={adding}
        onOpenChange={setAdding}
        pipelineId={pipeline.id}
        nextSortOrder={order.length ? Math.max(...order.map((s) => s.sort_order ?? 0)) + 1 : 0}
        taken={order.map(terminalOf)}
      />
    </div>
  );
}

function StageRow({
  stage,
  pipelineId,
  taken,
}: {
  stage: PipelineStage;
  pipelineId: number;
  taken: Terminal[];
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
  });
  const t = useTranslations("settings");
  const toastSettingsError = useToastApiError();
  const terminalOptions = useTerminalOptions(taken);
  const [updateStage] = useUpdateStageMutation();
  const [removeStage, { isLoading: removing }] = useDeleteStageMutation();
  const [countDeals] = useLazyListDealsQuery();
  const [confirm, setConfirm] = useState(false);
  // Deals still in the stage when its outcome was changed: their status follows it (FR-082).
  const [held, setHeld] = useState(0);
  const terminal = terminalOf(stage);
  const probability = Math.max(0, Math.min(100, stage.probability ?? 0));

  const patch = async (body: PipelineStageInput) => {
    try {
      await updateStage({ pipeline: pipelineId, id: stage.id, body }).unwrap();
    } catch (err) {
      toastSettingsError(err);
      return false;
    }
  };

  const changeOutcome = async (next: Terminal) => {
    if (next === terminal) return;
    setHeld(0);
    try {
      const { count } = await countDeals({ stage: stage.id, page_size: 1 }).unwrap();
      if (count > 0) return setHeld(count);
    } catch (err) {
      return toastSettingsError(err);
    }
    await patch(terminalBody(next));
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 bg-white px-3 py-2.5",
        isDragging && "relative z-10 rounded-lg shadow-[0_6px_16px_rgba(16,24,40,0.12)]",
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              className="shrink-0 cursor-grab touch-none rounded p-1 text-gray-300 hover:text-gray-500 active:cursor-grabbing"
              aria-label={t("stages.reorderLabel", { name: stage.name })}
              {...attributes}
              {...listeners}
            />
          }
        >
          <GripVertical className="size-4" strokeWidth={1.75} />
        </TooltipTrigger>
        <TooltipContent side="right">{t("stages.dragHint")}</TooltipContent>
      </Tooltip>

      <div className="min-w-40 flex-1 text-sm font-medium text-gray-900">
        <InlineText
          value={stage.name}
          maxLength={255}
          required
          label={t("stages.namePlaceholder")}
          onSave={(v) => patch({ name: v.trim() })}
          placeholder={t("stages.namePlaceholder")}
        />
      </div>

      {/* The controls wrap as one group, so every row breaks at the same place. */}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
          {stage.code}
        </span>

        <div className="flex shrink-0 items-center gap-2">
          <div className="w-14">
            <InlineText
              value={String(probability)}
              type="number"
              label={t("stages.probabilityOf", { name: stage.name })}
              validate={(v) =>
                wholeNumber(v, 100) === null ? t("stages.probabilityInvalid") : undefined
              }
              onSave={(v) => patch({ probability: Number(v) })}
            />
          </div>
          <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
            %<InfoTip label={t("stages.probabilityLabel")}>{t("stages.probabilityTip")}</InfoTip>
          </span>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div
              className="h-full rounded-full bg-[#0058cc]"
              style={{ width: `${probability}%` }}
            />
          </div>
        </div>

        <Tooltip>
          <TooltipTrigger render={<div className="w-32 shrink-0" />}>
            <SimpleSelect
              value={terminal}
              onChange={(v) => void changeOutcome(v as Terminal)}
              options={terminalOptions}
              size="sm"
              aria-label={t("stages.outcomeOf", { name: stage.name })}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("stages.outcomeHint")}</TooltipContent>
        </Tooltip>

        <span className="hidden w-5 shrink-0 sm:block">
          {terminal === "won" ? <CheckCircle2 className="size-4 text-emerald-500" /> : null}
          {terminal === "lost" ? <XCircle className="size-4 text-rose-500" /> : null}
        </span>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 text-gray-400 hover:text-rose-600"
                onClick={() => setConfirm(true)}
                aria-label={t("stages.deleteLabel", { name: stage.name })}
              />
            }
          >
            <Trash2 />
          </TooltipTrigger>
          <TooltipContent side="left">{t("stages.deleteHint")}</TooltipContent>
        </Tooltip>
      </div>

      {held ? (
        <p role="alert" className="text-destructive w-full text-xs">
          {t("stages.outcomeHeld", { count: held })}
        </p>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("stages.deleteTitle", { name: stage.name })}
        description={t("stages.deleteDescription")}
        confirmLabel={t("stages.deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await removeStage({ pipeline: pipelineId, id: stage.id }).unwrap();
            setConfirm(false);
            toast.success(t("stages.deleted"));
          } catch (err) {
            if (errorStatus(err) === 409) {
              toast.error(t("stages.deleteBlocked"));
            } else {
              toastSettingsError(err);
            }
          }
        }}
      />
    </li>
  );
}

function PipelineDialog({
  open,
  onOpenChange,
  onCreated,
  currentDefault,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (id: number) => void;
  currentDefault?: Pipeline;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const toastSettingsError = useToastApiError();
  const [create, { isLoading }] = useCreatePipelineMutation();
  const [update] = useUpdatePipelineMutation();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [rottenDays, setRottenDays] = useState("30");
  const [isDefault, setIsDefault] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setCode("");
    setCodeTouched(false);
    setRottenDays("30");
    setIsDefault(false);
    setTouched(false);
  }, [open]);

  // 0 means never stale; an empty field keeps the 30-day default; anything else is refused.
  const rotten = rottenDays.trim() === "" ? 30 : wholeNumber(rottenDays);
  const invalid = !name.trim() || !code.trim() || rotten === null;

  const submit = async () => {
    setTouched(true);
    if (invalid) return;
    let pipeline: Pipeline;
    try {
      pipeline = await create({
        name: name.trim(),
        code: code.trim(),
        rotten_days: rotten,
        // The DM keeps one default: created plain, then swapped in below.
        is_default: isDefault && !currentDefault,
      }).unwrap();
    } catch (err) {
      toastSettingsError(err);
      return;
    }
    toast.success(t("pipelines.created", { name: truncate(pipeline.name) }));
    onCreated?.(pipeline.id);
    onOpenChange(false);
    if (isDefault && currentDefault) {
      try {
        await swapDefault(update, currentDefault, pipeline);
      } catch (err) {
        toastSettingsError(err);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("pipelines.new")}</DialogTitle>
          <DialogDescription>{t("pipelines.dialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3.5 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="pipeline-name">{tc("name")}</Label>
            <Input
              id="pipeline-name"
              maxLength={255}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!codeTouched) setCode(slugify(e.target.value));
              }}
              placeholder={t("pipelines.nameExample")}
              className="h-8 text-sm"
              aria-invalid={touched && !name.trim()}
            />
            <Missing show={touched && !name.trim()}>{t("nameRequired")}</Missing>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pipeline-code">{t("code")}</Label>
            <Input
              id="pipeline-code"
              maxLength={50}
              value={code}
              onChange={(e) => {
                setCodeTouched(true);
                setCode(codeOf(e.target.value));
              }}
              placeholder={t("pipelines.codeExample")}
              className="h-8 font-mono text-sm"
              aria-invalid={touched && !code.trim()}
            />
            <Missing show={touched && !code.trim()}>{t("codeRequired")}</Missing>
            <p className="text-muted-foreground text-[11px]">{t("codeHint")}</p>
          </div>
          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="pipeline-rotten" className="text-muted-foreground text-xs">
                {t("pipelines.rottenAfterDays")}
              </Label>
              <InfoTip label={t("pipelines.rottenLabel")}>{t("pipelines.rottenTip")}</InfoTip>
            </div>
            <Input
              id="pipeline-rotten"
              type="number"
              min={0}
              value={rottenDays}
              onChange={(e) => setRottenDays(e.target.value)}
              className="h-8 w-28 text-sm"
              aria-invalid={rotten === null || undefined}
            />
            <Missing show={rotten === null}>{t("pipelines.rottenInvalid")}</Missing>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] px-3 py-2">
            <div>
              <p className="text-sm font-medium text-gray-900">{t("pipelines.makeItDefault")}</p>
              <p className="text-muted-foreground text-[11px]">
                {t("pipelines.makeItDefaultHint")}
              </p>
            </div>
            <Switch
              checked={isDefault}
              onCheckedChange={setIsDefault}
              aria-label={t("pipelines.makeItDefaultLabel")}
            />
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("pipelines.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddStageDialog({
  open,
  onOpenChange,
  pipelineId,
  nextSortOrder,
  taken,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pipelineId: number;
  nextSortOrder: number;
  taken: Terminal[];
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const toastSettingsError = useToastApiError();
  const terminalOptions = useTerminalOptions(taken);
  const [create, { isLoading }] = useCreateStageMutation();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [probability, setProbability] = useState("50");
  const [terminal, setTerminal] = useState<Terminal>("flight");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setCode("");
    setCodeTouched(false);
    setProbability("50");
    setTerminal("flight");
    setTouched(false);
  }, [open]);

  const chance = wholeNumber(probability, 100);
  const invalid = !name.trim() || !code.trim() || chance === null;

  const submit = async () => {
    setTouched(true);
    if (invalid) return;
    try {
      await create({
        pipeline: pipelineId,
        body: {
          name: name.trim(),
          code: code.trim(),
          probability: chance,
          sort_order: nextSortOrder,
          ...terminalBody(terminal),
        },
      }).unwrap();
      toast.success(t("stages.added"));
      onOpenChange(false);
    } catch (err) {
      toastSettingsError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("stages.add")}</DialogTitle>
          <DialogDescription>{t("stages.dialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3.5 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="stage-name">{tc("name")}</Label>
            <Input
              id="stage-name"
              maxLength={255}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!codeTouched) setCode(slugify(e.target.value));
              }}
              placeholder={t("stages.nameExample")}
              className="h-8 text-sm"
              aria-invalid={touched && !name.trim()}
            />
            <Missing show={touched && !name.trim()}>{t("nameRequired")}</Missing>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="stage-code">{t("code")}</Label>
            <Input
              id="stage-code"
              maxLength={50}
              value={code}
              onChange={(e) => {
                setCodeTouched(true);
                setCode(codeOf(e.target.value));
              }}
              placeholder={t("stages.codeExample")}
              className="h-8 font-mono text-sm"
              aria-invalid={touched && !code.trim()}
            />
            <Missing show={touched && !code.trim()}>{t("codeRequired")}</Missing>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="stage-probability">{t("stages.probability")}</Label>
              <Input
                id="stage-probability"
                type="number"
                min={0}
                max={100}
                value={probability}
                onChange={(e) => setProbability(e.target.value)}
                className="h-8 text-sm"
                aria-invalid={chance === null || undefined}
              />
              <Missing show={chance === null}>{t("stages.probabilityInvalid")}</Missing>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("stages.outcome")}</Label>
              <SimpleSelect
                value={terminal}
                onChange={(v) => setTerminal(v as Terminal)}
                options={terminalOptions}
                size="sm"
                aria-label={t("stages.outcomeLabel")}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("stages.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What a dialog field lacks, said in words, not only outlined in red (FR-083). */
function Missing({ show, children }: { show: boolean; children: React.ReactNode }) {
  return show ? <p className="text-destructive text-xs">{children}</p> : null;
}
