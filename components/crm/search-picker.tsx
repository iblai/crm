"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { useFailureText } from "@/components/crm/people/crm-error";
import { useDebounced } from "@/hooks/use-debounced";
import {
  useGetDealQuery,
  useGetOrganizationQuery,
  useGetPersonQuery,
  useSearchQuery,
} from "@/lib/crm/api";
import { cn } from "@/lib/utils";

type Kind = "person" | "organization" | "deal";

/**
 * A combobox over `/api/crm/search/` for one person, organization or deal — the server
 * matches, so the list is never "the first 100 rows".
 */
export function SearchPicker({
  kind,
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  required,
  label,
  size = "default",
  className,
}: {
  kind: Kind;
  value: string | null | undefined;
  /** The selected record's name when the caller already has it: shown at once, no lookup. */
  label?: string | null;
  /** `hit.organization` is the picked person's or deal's organization, `hit.person` a deal's person. */
  onChange: (
    id: string | null,
    hit?: { organization?: string | null; person?: string | null },
  ) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** No clear row: the value can be replaced, not removed. */
  required?: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  const t = useTranslations("picker");
  const tc = useTranslations("common");
  const errorText = useFailureText();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 250);
  const {
    currentData: data,
    isFetching,
    error,
  } = useSearchQuery({ q, limit: 10 }, { skip: q.length === 0 });
  const person = useGetPersonQuery(value ?? "", { skip: kind !== "person" || !value || !!label });
  const organization = useGetOrganizationQuery(value ?? "", {
    skip: kind !== "organization" || !value || !!label,
  });
  const deal = useGetDealQuery(Number(value), { skip: kind !== "deal" || !value || !!label });
  const selectedLabel =
    label ||
    (kind === "person"
      ? person.data?.name
      : kind === "organization"
        ? organization.data?.name
        : deal.data?.title);
  const unread = person.error || organization.error || deal.error;
  const results =
    kind === "person"
      ? (data?.persons ?? []).map((p) => ({
          id: p.id,
          label: p.name,
          hint: p.primary_email,
          organization: p.organization,
          person: undefined,
        }))
      : kind === "organization"
        ? (data?.organizations ?? []).map((o) => ({
            id: o.id,
            label: o.name,
            hint: undefined,
            organization: undefined,
            person: undefined,
          }))
        : (data?.deals ?? []).map((d) => ({
            id: String(d.id),
            label: d.title,
            hint: undefined,
            organization: d.organization,
            person: d.person,
          }));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size={size}
            disabled={disabled}
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            // Disabled is read-only (FR-004): the value stays legible.
            className={cn("w-full justify-between font-normal disabled:opacity-100", className)}
          />
        }
      >
        <span
          className={cn("min-w-0 flex-1 truncate text-left", !value && "text-muted-foreground")}
        >
          {value
            ? (selectedLabel ?? (unread ? tc("errorGeneric") : "…"))
            : (placeholder ?? t(kind))}
        </span>
        {disabled ? null : <ChevronsUpDown className="text-muted-foreground size-3.5" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--anchor-width] min-w-72 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={t("searchPlaceholder")}
          />
          {/* Above the list, which holds only options; with none, it hides (FR-116). */}
          {results.length === 0 ? (
            <p className="text-muted-foreground px-3 py-6 text-center text-sm">
              {q.length === 0
                ? t("typeToSearch")
                : isFetching
                  ? t("searching")
                  : error
                    ? errorText(error)
                    : t("noMatches")}
            </p>
          ) : null}
          <CommandList hidden={!(value && !required) && results.length === 0}>
            {value && !required ? (
              <CommandGroup>
                <CommandItem
                  value="__clear"
                  onSelect={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                  className="text-muted-foreground gap-2"
                >
                  <X className="size-4" /> {placeholder ?? t("clear")}
                </CommandItem>
              </CommandGroup>
            ) : null}
            {results.length > 0 ? (
              <CommandGroup>
                {results.map((row) => (
                  <CommandItem
                    key={row.id}
                    value={row.id}
                    onSelect={() => {
                      onChange(row.id, row);
                      setOpen(false);
                      setQuery("");
                    }}
                    className="gap-2"
                  >
                    <EntityAvatar name={row.label} seed={row.id} kind={kind} size="xs" />
                    <span className="min-w-0 flex-1 truncate">{row.label}</span>
                    {row.hint ? (
                      <span className="text-muted-foreground truncate text-xs">{row.hint}</span>
                    ) : null}
                    {row.id === value ? <Check className="size-4 text-[#0058cc]" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
