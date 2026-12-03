"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { SimpleSelect, type SelectOption } from "@/components/crm/simple-select";
import { InfoTip } from "@/components/crm/info-tip";
import { cn } from "@/lib/utils";

/** The label of the row an inline field sits in: its control's accessible name. */
const RowLabel = createContext<string | undefined>(undefined);

/** A labelled row in a record's field panel (Twenty's "show page" left column). */
export function FieldRow({
  label,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  /** One short sentence explaining the field, shown as an info tip. */
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations("fields");
  return (
    <div
      className={cn("grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2 py-1.5", className)}
    >
      <dt className="text-muted-foreground flex items-center gap-1 pt-1 text-xs font-medium">
        <span title={typeof label === "string" ? label : undefined} className="min-w-0 truncate">
          {label}
        </span>
        {hint ? (
          <InfoTip label={typeof label === "string" ? t("about", { label }) : t("aboutThisField")}>
            {hint}
          </InfoTip>
        ) : null}
      </dt>
      <dd className="min-w-0 text-sm text-gray-900">
        <RowLabel.Provider value={typeof label === "string" ? label : undefined}>
          {children}
        </RowLabel.Provider>
      </dd>
    </div>
  );
}

/**
 * Click-to-edit text (or textarea) — Enter saves, Escape cancels, blur saves.
 * An `onSave` that resolves to `false` was refused: the editor stays open with the text.
 */
export function InlineText({
  value,
  onSave,
  placeholder,
  type = "text",
  multiline = false,
  disabled,
  className,
  render,
  link,
  label,
  maxLength,
  required,
  validate,
}: {
  value?: string | null;
  onSave: (value: string) => Promise<unknown> | void;
  placeholder?: string;
  type?: "text" | "email" | "url" | "number" | "date" | "datetime-local";
  multiline?: boolean;
  disabled?: boolean;
  className?: string;
  /** Custom read-mode rendering (e.g. a formatted amount). */
  render?: (value: string) => ReactNode;
  /** The value as a link (e.g. mailto), shown beside its own edit button. */
  link?: (value: string) => ReactNode;
  /** The field's name; defaults to its row's label. */
  label?: string;
  /** The server's column length. */
  maxLength?: number;
  /** Refuse an empty value instead of saving it. */
  required?: boolean;
  /** Refuses a value in place: the message to show, or nothing to save it. */
  validate?: (value: string) => string | undefined;
}) {
  const tc = useTranslations("common");
  const rowLabel = useContext(RowLabel);
  const name = label ?? rowLabel;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  // Why the value is refused in place, as the field shows it.
  const [problem, setProblem] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const readRef = useRef<HTMLButtonElement>(null);
  // One save at a time: a second Enter or the ✓ button must not send it again.
  const busy = useRef(false);
  // Back to the field after Enter, Escape, ✓ or ✕ — not after a blur to elsewhere.
  const refocus = useRef(false);
  const problemId = useId();
  const edit = () => {
    setDraft(value ?? "");
    setProblem(null);
    setEditing(true);
  };
  const close = (back: boolean) => {
    refocus.current = back;
    setEditing(false);
  };
  const row =
    "group/field -mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-start justify-between gap-2 rounded-md px-1.5 py-1";
  const pencil =
    "mt-0.5 size-3 shrink-0 text-gray-300 opacity-0 transition-opacity group-hover/field:opacity-100 group-focus-visible/field:opacity-100 pointer-coarse:opacity-100";

  useEffect(() => {
    if (editing) ref.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      readRef.current?.focus();
    }
  }, [editing]);

  const commit = async (back: boolean) => {
    if (busy.current) return;
    if (draft === (value ?? "")) return close(back);
    const refused = required && !draft.trim() ? tc("required") : validate?.(draft);
    if (refused) return setProblem(refused);
    busy.current = true;
    setSaving(true);
    try {
      if ((await onSave(draft)) !== false) close(back);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  if (!editing && value && link) {
    // A link must not sit inside the edit button.
    return (
      <div className={cn(row, className)}>
        <span className="min-w-0 break-words">{link(value)}</span>
        {!disabled ? (
          <button
            ref={readRef}
            type="button"
            onClick={edit}
            aria-label={tc("editField", { field: name ?? "" })}
            title={tc("clickToEdit")}
            className="focus-visible:ring-ring/50 -my-1 inline-grid size-6 shrink-0 place-items-center rounded-sm outline-none focus-visible:ring-[3px]"
          >
            <Pencil className={cn(pencil, "mt-0 group-focus-within/field:opacity-100")} />
          </button>
        ) : null}
      </div>
    );
  }

  if (!editing) {
    return (
      <button
        ref={readRef}
        type="button"
        disabled={disabled}
        onClick={edit}
        title={disabled ? undefined : tc("clickToEdit")}
        className={cn(row, "text-left hover:bg-gray-50 disabled:hover:bg-transparent", className)}
      >
        <span
          className={cn(
            "min-w-0 break-words",
            !value && "text-muted-foreground italic",
            multiline && "whitespace-pre-wrap",
          )}
        >
          {value ? (render ? render(value) : value) : (placeholder ?? tc("empty"))}
        </span>
        {!disabled ? <Pencil className={pencil} /> : null}
      </button>
    );
  }

  const common = {
    ref,
    value: draft,
    // Read-only, not disabled: a disabled input drops focus mid-save.
    readOnly: saving,
    "aria-label": name,
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": problem ? problemId : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDraft(e.target.value);
      setProblem(null);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraft(value ?? "");
        close(true);
      }
      if (e.key === "Enter" && !(multiline && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        void commit(true);
      }
    },
    onBlur: () => void commit(false),
  };

  return (
    <div>
      <div className="flex items-start gap-1">
        {multiline ? (
          <Textarea {...common} rows={3} maxLength={maxLength} className="text-sm" />
        ) : (
          <Input {...common} type={type} maxLength={maxLength} className="h-8 text-sm" />
        )}
        {/* Out of the Tab order: Tab moves on to the next field and saves on the way. */}
        <Button
          variant="ghost"
          size="icon-xs"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void commit(true)}
          aria-label={tc("save")}
        >
          <Check />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setDraft(value ?? "");
            close(true);
          }}
          aria-label={tc("cancel")}
        >
          <X />
        </Button>
      </div>
      {problem ? (
        <p id={problemId} className="text-destructive mt-1 text-xs">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** A select that saves on change. */
export function InlineSelect({
  value,
  options,
  onSave,
  placeholder,
  allowEmpty,
  emptyLabel,
  disabled,
  label,
}: {
  value?: string | null;
  options: SelectOption[];
  onSave: (value: string) => Promise<unknown> | void;
  placeholder?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  disabled?: boolean;
  /** The field's name; defaults to its row's label. */
  label?: string;
}) {
  const rowLabel = useContext(RowLabel);
  // Never disabled while saving: the trigger would drop the focus the pick returned to it.
  return (
    <SimpleSelect
      value={value ?? ""}
      onChange={(v) => void onSave(v)}
      options={options}
      placeholder={placeholder}
      allowEmpty={allowEmpty}
      emptyLabel={emptyLabel}
      size="sm"
      disabled={disabled}
      aria-label={label ?? rowLabel}
      className="h-8 border-transparent bg-transparent shadow-none hover:bg-gray-50"
    />
  );
}
