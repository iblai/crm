"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations, type Messages } from "next-intl";
import {
  ArrowDownAZ,
  Check,
  ChevronDown,
  Columns3,
  Filter,
  KanbanSquare,
  Plus,
  Save,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { OwnerSelect } from "@/components/crm/owner-select";
import { SearchPicker } from "@/components/crm/search-picker";
import { SimpleSelect, type SelectOption } from "@/components/crm/simple-select";
import { LookupSelect } from "@/components/crm/lookup-select";
import { useFailureText, useToastApiError } from "@/components/crm/people/crm-error";
import { useDebounced } from "@/hooks/use-debounced";
import {
  useCreateSavedViewMutation,
  useDeleteSavedViewMutation,
  useListSavedViewsQuery,
  useUpdateSavedViewMutation,
} from "@/lib/crm/api";
import { useCrmEnums } from "@/lib/crm/i18n";
import type { SavedView, SavedViewObject, ViewFilter, ViewSort } from "@/lib/crm/types";
import {
  FILTER_OPERANDS,
  nextFilterOp,
  VIEW_FIELDS,
  isDirty,
  type FieldDef,
  type ViewDraft,
} from "@/lib/crm/views";
import { cn } from "@/lib/utils";
import { truncate } from "@/lib/crm/format";

/** The picker's page of views: a menu, not a list page. */
const VIEW_PAGE = 20;

/** A `fields.<object>.<id>` label; `views.test.ts` proves every view field has one. */
type FieldLabelKey = {
  [O in SavedViewObject]: `${O}.${keyof Messages["fields"][O] & string}`;
}[SavedViewObject];

/**
 * Twenty's view bar: a view picker, filter / sort / columns dropdowns and, for
 * deals, the table ⇄ kanban toggle. The page owns the draft; this component
 * edits it and saves it through `/api/crm/views/`.
 */
export function ViewBar({
  objectType,
  draft,
  onChange,
  onSelectView,
  stageOptions,
  defaultDraft,
  canKanban = false,
  className,
}: {
  objectType: SavedViewObject;
  draft: ViewDraft;
  onChange: (draft: ViewDraft) => void;
  /** `null` = back to the default (unsaved) view. */
  onSelectView: (view: SavedView | null) => void;
  stageOptions?: SelectOption[];
  /** The page's unsaved starting view, when it is not the empty one. */
  defaultDraft?: ViewDraft;
  canKanban?: boolean;
  className?: string;
}) {
  const t = useTranslations("views");
  const tc = useTranslations("common");
  const tf = useTranslations("fields");
  // The user's views, paged and searched on the platform (FR-092); a new search starts on page 1.
  const [viewSearch, setViewSearch] = useState("");
  const viewQuery = useDebounced(viewSearch.trim(), 250);
  const [viewPaging, setViewPaging] = useState({ query: "", page: 1 });
  const { data: views, error: viewsError } = useListSavedViewsQuery({
    object_type: objectType,
    search: viewQuery || undefined,
    page: viewPaging.query === viewQuery ? viewPaging.page : 1,
    page_size: VIEW_PAGE,
  });
  const [createView, { isLoading: creating }] = useCreateSavedViewMutation();
  const [updateView, { isLoading: updating }] = useUpdateSavedViewMutation();
  const [deleteView, { isLoading: deleting }] = useDeleteSavedViewMutation();
  const toastApiError = useToastApiError();
  const errorText = useFailureText();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The view picked last, which may sit on no page the picker shows now.
  const [picked, setPicked] = useState<SavedView | null>(null);
  const saved =
    picked && picked.id === draft.id ? picked : views?.results.find((v) => v.id === draft.id);
  const select = (view: SavedView | null) => {
    setPicked(view);
    onSelectView(view);
  };
  const dirty = isDirty(draft, saved, defaultDraft);
  const fields = VIEW_FIELDS[objectType];
  const fieldLabel = (id: string) => tf(`${objectType}.${id}` as FieldLabelKey);

  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const payload = {
    object_type: objectType,
    type: draft.type,
    columns: draft.columns,
    filters: draft.filters,
    sorts: draft.sorts,
    group_by: draft.group_by,
  };

  // Set before the first re-render: a second click can arrive while `creating` still reads false.
  const sending = useRef(false);

  const saveAsNew = async () => {
    const trimmed = name.trim();
    if (!trimmed || sending.current) return;
    sending.current = true;
    try {
      const view = await createView({ ...payload, name: trimmed }).unwrap();
      setNaming(false);
      setName("");
      select(view);
      toast.success(t("saved", { name: truncate(view.name) }));
    } catch (err) {
      toastApiError(err);
    } finally {
      sending.current = false;
    }
  };

  const update = async () => {
    if (!saved) return;
    try {
      const view = await updateView({ id: saved.id, body: payload }).unwrap();
      select(view);
      toast.success(t("updated", { name: truncate(view.name) }));
    } catch (err) {
      toastApiError(err);
    }
  };

  const remove = async () => {
    if (!saved) return;
    try {
      await deleteView(saved.id).unwrap();
      setConfirmDelete(false);
      select(null);
      toast.success(t("deleted", { name: truncate(saved.name) }));
    } catch (err) {
      toastApiError(err);
    }
  };

  const setFilter = (index: number, filter: ViewFilter) =>
    onChange({ ...draft, filters: draft.filters.map((f, i) => (i === index ? filter : f)) });
  const removeFilter = (index: number) =>
    onChange({ ...draft, filters: draft.filters.filter((_, i) => i !== index) });

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {/* ---------------------------------------------------- view picker */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" size="sm" className="max-w-56 font-medium" />}
          >
            <span className="truncate">{saved ? saved.name : t("allRecords")}</span>
            {dirty ? (
              <span className="size-1.5 rounded-full bg-gray-400" aria-label={t("unsaved")} />
            ) : null}
            <ChevronDown className="text-muted-foreground size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-muted-foreground text-xs">
                {t("pickerTitle")}
              </DropdownMenuLabel>
              {(views?.count ?? 0) > VIEW_PAGE || viewSearch ? (
                <div className="px-1 pb-1">
                  <Input
                    value={viewSearch}
                    onChange={(event) => setViewSearch(event.target.value)}
                    // The menu's type-to-select would take the letters: they belong to the search.
                    onKeyDown={(event) => {
                      if (event.key.length === 1) event.stopPropagation();
                    }}
                    placeholder={t("findViewPlaceholder")}
                    aria-label={t("findView")}
                    className="h-7 text-xs"
                  />
                </div>
              ) : null}
              {viewsError ? (
                <p className="text-muted-foreground px-2 py-1 text-xs">{errorText(viewsError)}</p>
              ) : null}
              <DropdownMenuItem onClick={() => select(null)} className="gap-2">
                <span className="flex-1 truncate">{t("allRecords")}</span>
                {!saved ? <Check className="size-4 text-[#0058cc]" /> : null}
              </DropdownMenuItem>
              {(views?.results ?? []).map((view) => (
                <DropdownMenuItem key={view.id} onClick={() => select(view)} className="gap-2">
                  {view.type === "kanban" ? (
                    <KanbanSquare className="text-muted-foreground size-4" strokeWidth={1.75} />
                  ) : (
                    <Table2 className="text-muted-foreground size-4" strokeWidth={1.75} />
                  )}
                  <span className="flex-1 truncate">{view.name}</span>
                  {view.id === saved?.id ? <Check className="size-4 text-[#0058cc]" /> : null}
                </DropdownMenuItem>
              ))}
              {/* Paging keeps the menu open: the user is still choosing. */}
              {views?.previous_page ? (
                <DropdownMenuItem
                  closeOnClick={false}
                  onClick={() => setViewPaging({ query: viewQuery, page: views.previous_page! })}
                  className="text-muted-foreground"
                >
                  {t("previousViews")}
                </DropdownMenuItem>
              ) : null}
              {views?.next_page ? (
                <DropdownMenuItem
                  closeOnClick={false}
                  onClick={() => setViewPaging({ query: viewQuery, page: views.next_page! })}
                  className="text-muted-foreground"
                >
                  {t("moreViews")}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setNaming(true)} className="gap-2">
              <Plus className="size-4" strokeWidth={1.75} /> {t("saveAsNew")}
            </DropdownMenuItem>
            {saved ? (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
                className="gap-2"
              >
                <Trash2 className="size-4" strokeWidth={1.75} /> {t("deleteView")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        <ConfirmDialog
          open={confirmDelete && !!saved}
          onOpenChange={setConfirmDelete}
          title={t("deleteTitle", { name: saved?.name ?? "" })}
          description={t("deleteDescription")}
          confirmLabel={t("deleteView")}
          destructive
          loading={deleting}
          onConfirm={remove}
        />

        {canKanban ? (
          <div className="flex rounded-md border border-[var(--border-color,#e5e7eb)] bg-white p-0.5">
            {(["table", "kanban"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onChange({ ...draft, type })}
                aria-pressed={draft.type === type}
                aria-label={t(type === "table" ? "tableView" : "kanbanView")}
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded px-2 text-xs",
                  draft.type === type
                    ? "bg-gray-100 text-gray-900"
                    : "text-[#5f5f61] hover:bg-gray-50",
                )}
              >
                {type === "table" ? (
                  <Table2 className="size-3.5" strokeWidth={1.75} />
                ) : (
                  <KanbanSquare className="size-3.5" strokeWidth={1.75} />
                )}
                {t(type === "table" ? "tableView" : "kanbanView")}
              </button>
            ))}
          </div>
        ) : null}

        <div className="-mr-2.5 ml-auto flex flex-wrap items-center justify-end gap-1">
          {/* --------------------------------------------------------- filter */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
              <Filter className="size-3.5" strokeWidth={1.75} /> {t("filter")}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-muted-foreground text-xs">
                  {t("addFilter")}
                </DropdownMenuLabel>
                {fields
                  .flatMap((field) => {
                    const op = nextFilterOp(field, draft.filters);
                    return op ? [{ field, op }] : [];
                  })
                  .map(({ field, op }) => (
                    <DropdownMenuItem
                      key={field.id}
                      onClick={() =>
                        onChange({
                          ...draft,
                          filters: [...draft.filters, { field: field.id, op, value: undefined }],
                        })
                      }
                    >
                      {fieldLabel(field.id)}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* ----------------------------------------------------------- sort */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
              <ArrowDownAZ className="size-3.5" strokeWidth={1.75} /> {t("sort")}
              {draft.sorts[0] ? (
                <span className="text-muted-foreground text-xs">
                  · {fieldLabel(draft.sorts[0].field)} {draft.sorts[0].dir === "desc" ? "↓" : "↑"}
                </span>
              ) : null}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-muted-foreground text-xs">
                  {t("sortBy")}
                </DropdownMenuLabel>
                {fields
                  .filter((f) => f.sortable)
                  .map((field) => {
                    const current = draft.sorts[0];
                    const dir: ViewSort["dir"] =
                      current?.field === field.id && current.dir === "asc" ? "desc" : "asc";
                    return (
                      <DropdownMenuItem
                        key={field.id}
                        onClick={() => onChange({ ...draft, sorts: [{ field: field.id, dir }] })}
                        className="gap-2"
                      >
                        <span className="flex-1">{fieldLabel(field.id)}</span>
                        {current?.field === field.id ? (
                          <span className="text-muted-foreground text-xs">
                            {current.dir === "desc" ? "↓" : "↑"}
                          </span>
                        ) : null}
                      </DropdownMenuItem>
                    );
                  })}
              </DropdownMenuGroup>
              {draft.sorts.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onChange({ ...draft, sorts: [] })}>
                    {t("clearSort")}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* -------------------------------------------------------- columns */}
          {draft.type === "table" && draft.columns.length > 0 ? (
            <Popover>
              <PopoverTrigger render={<Button variant="ghost" size="sm" />}>
                <Columns3 className="size-3.5" strokeWidth={1.75} /> {t("columns")}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 gap-1">
                <p className="text-muted-foreground px-1 text-xs">{t("columnsHint")}</p>
                {draft.columns.map((column) => (
                  <label
                    key={column.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-gray-50"
                  >
                    <Checkbox
                      checked={column.visible}
                      onCheckedChange={(checked) =>
                        onChange({
                          ...draft,
                          columns: draft.columns.map((c) =>
                            c.id === column.id ? { ...c, visible: checked === true } : c,
                          ),
                        })
                      }
                    />
                    <span className="truncate">{fieldLabel(column.id)}</span>
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          ) : null}

          {/* ----------------------------------------------------------- save */}
          {dirty && saved ? (
            <Button variant="outline" size="sm" onClick={() => void update()} disabled={updating}>
              <Save className="size-3.5" strokeWidth={1.75} /> {t("updateView")}
            </Button>
          ) : null}
          {dirty ? (
            <Button variant="outline" size="sm" onClick={() => setNaming(true)}>
              <Plus className="size-3.5" strokeWidth={1.75} /> {t("saveAsNew")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* ------------------------------------------------------ filter chips */}
      {draft.filters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {draft.filters.map((filter, index) => {
            const field = fields.find((f) => f.id === filter.field);
            if (!field) return null;
            return (
              <FilterChip
                // Another view remounts its chips: a text chip keeps no stale draft.
                key={`${draft.id ?? ""}-${filter.field}-${index}`}
                field={field}
                filter={filter}
                label={fieldLabel(field.id)}
                stageOptions={stageOptions}
                onChange={(next) => setFilter(index, next)}
                onRemove={() => removeFilter(index)}
              />
            );
          })}
          <Button variant="ghost" size="sm" onClick={() => onChange({ ...draft, filters: [] })}>
            {tc("clearFilters")}
          </Button>
        </div>
      ) : null}

      {/* ------------------------------------------------------- name prompt */}
      {naming ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveAsNew();
          }}
        >
          <Input
            autoFocus
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("namePlaceholder")}
            className="h-8 max-w-xs text-sm"
            aria-label={t("namePlaceholder")}
          />
          <Button
            type="submit"
            size="sm"
            className="ibl-button-primary"
            disabled={creating || !name.trim()}
          >
            {tc("save")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setNaming(false)}>
            {tc("cancel")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function FilterChip({
  field,
  filter,
  label,
  stageOptions,
  onChange,
  onRemove,
}: {
  field: FieldDef;
  filter: ViewFilter;
  label: string;
  stageOptions?: SelectOption[];
  onChange: (filter: ViewFilter) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("views");
  const enums = useCrmEnums();
  const needsValue = !["isEmpty", "isNotEmpty"].includes(filter.op);
  const value = filter.value as string | number | boolean | null | undefined;

  const operandOptions = FILTER_OPERANDS[field.kind].map((op) => ({
    value: op,
    label: t(`op.${op}`),
  }));
  const enumOptions =
    field.options === "lifecycle"
      ? enums.lifecycleOptions
      : field.options === "dealStatus"
        ? enums.dealStatusOptions
        : field.options === "activityType"
          ? enums.activityTypeOptions
          : [];

  let input: React.ReactNode = null;
  if (needsValue) {
    if (field.kind === "text") {
      input = (
        <TextFilterInput
          value={typeof value === "string" ? value : ""}
          onChange={(text) => onChange({ ...filter, value: text })}
          label={label}
        />
      );
    } else if (field.kind === "date") {
      input = (
        <Input
          type="date"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange({ ...filter, value: event.target.value })}
          className="h-7 w-40 text-xs"
          aria-label={label}
        />
      );
    } else if (field.kind === "boolean") {
      input = (
        <SimpleSelect
          value={value === undefined ? "" : String(value)}
          onChange={(v) => onChange({ ...filter, value: v === "" ? undefined : v === "true" })}
          options={[
            { value: "true", label: t("yes") },
            { value: "false", label: t("no") },
          ]}
          size="sm"
          className="w-28"
          aria-label={label}
        />
      );
    } else if (field.kind === "select") {
      input = (
        <SimpleSelect
          value={typeof value === "string" ? value : ""}
          onChange={(v) => onChange({ ...filter, value: v || undefined })}
          options={enumOptions}
          size="sm"
          className="w-40"
          aria-label={label}
        />
      );
    } else if (field.relation === "owner") {
      input = (
        <OwnerSelect
          value={typeof value === "number" ? value : null}
          onChange={(owner) => onChange({ ...filter, value: owner ?? undefined })}
          emptyLabel={t("anyOwner")}
          size="sm"
          className="w-44"
        />
      );
    } else if (field.relation === "person" || field.relation === "organization") {
      input = (
        <SearchPicker
          kind={field.relation}
          value={typeof value === "string" ? value : null}
          onChange={(id) => onChange({ ...filter, value: id ?? undefined })}
          size="sm"
          className="w-48"
        />
      );
    } else if (field.relation === "stage") {
      // The stages of the pipeline the page shows: one pipeline's, never a capped list.
      input = (
        <SimpleSelect
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(v) => onChange({ ...filter, value: v ? Number(v) : undefined })}
          options={stageOptions ?? []}
          size="sm"
          className="w-44"
          aria-label={label}
        />
      );
    } else if (field.relation === "tag" || field.relation === "source") {
      input = (
        <LookupSelect
          kind={field.relation}
          value={value === undefined || value === null || value === "" ? null : Number(value)}
          onChange={(id) => onChange({ ...filter, value: id ?? undefined })}
          label={label}
          className={field.relation === "tag" ? "w-40" : "w-44"}
        />
      );
    } else {
      input = (
        <Input
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(event) => onChange({ ...filter, value: event.target.value || undefined })}
          className="h-7 w-40 text-xs"
          aria-label={label}
        />
      );
    }
  }

  return (
    <div className="flex max-w-full flex-wrap items-center gap-1 rounded-md border border-[var(--border-color,#e5e7eb)] bg-white py-0.5 pr-0.5 pl-2 text-xs">
      <span className="font-medium text-gray-700">{label}</span>
      <SimpleSelect
        value={filter.op}
        onChange={(op) =>
          onChange({
            ...filter,
            op,
            value: ["isEmpty", "isNotEmpty"].includes(op) ? undefined : filter.value,
          })
        }
        options={operandOptions}
        size="sm"
        className="w-32 border-transparent bg-transparent shadow-none"
        aria-label={t("operand")}
      />
      {input}
      <Button variant="ghost" size="icon-xs" onClick={onRemove} aria-label={t("removeFilter")}>
        <X className="size-3" />
      </Button>
    </div>
  );
}

/** A text chip's value, applied once typing pauses for 300 ms: one request, not one per key (FR-093). */
function TextFilterInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [text, setText] = useState(value);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The pause ends on the draft as it is then: a sort picked meanwhile stays.
  const apply = useRef(onChange);
  useEffect(() => {
    apply.current = onChange;
  });
  useEffect(() => () => clearTimeout(pause.current), []);
  return (
    <Input
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        clearTimeout(pause.current);
        pause.current = setTimeout(() => apply.current(next), 300);
      }}
      className="h-7 w-40 text-xs"
      aria-label={label}
    />
  );
}
