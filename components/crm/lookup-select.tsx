"use client";

import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFailureText } from "@/components/crm/people/crm-error";
import { useDebounced } from "@/hooks/use-debounced";
import {
  useGetLeadSourceQuery,
  useGetPipelineQuery,
  useGetTagQuery,
  useListLeadSourcesQuery,
  useListPipelinesQuery,
  useListTagsQuery,
} from "@/lib/crm/api";
import { fallbackName, type LeadSource, type Pipeline, type Tag } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

export type LookupKind = "tag" | "pipeline" | "source";
export type LookupItem = Tag | Pipeline | LeadSource;

/**
 * The platform's tags, pipelines or lead sources matching what was typed (`?search=`), its first
 * page until then: one beyond any first page is found by typing, never looked up in a list
 * (FR-043, FR-045).
 */
export function useLookupSearch(kind: LookupKind, query: string, skip: boolean) {
  const typed = query.trim();
  const q = useDebounced(typed, 250);
  const args = q ? { search: q } : undefined;
  const tags = useListTagsQuery(args, { skip: skip || kind !== "tag" });
  const pipelines = useListPipelinesQuery(args, { skip: skip || kind !== "pipeline" });
  const sources = useListLeadSourcesQuery(args, { skip: skip || kind !== "source" });
  const { currentData, isFetching, error } =
    kind === "tag" ? tags : kind === "pipeline" ? pipelines : sources;
  return {
    items: (currentData?.results ?? []) as LookupItem[],
    q,
    // The list answers what is typed now, not a search still waiting or in flight.
    settled: q === typed && !isFetching,
    error,
  };
}

/** One tag, pipeline or lead source, picked by the platform's search and named by it. */
export function LookupSelect({
  kind,
  value,
  onChange,
  label,
  emptyLabel,
  size = "sm",
  disabled,
  className,
}: {
  kind: LookupKind;
  value: number | null;
  /** The picked row comes along: a pipeline brings its stages. */
  onChange: (id: number | null, item?: LookupItem) => void;
  label: string;
  /** Offers no choice at all, in these words ("No source"). */
  emptyLabel?: string;
  size?: "sm" | "default";
  /** Read-only: the value without a picker (FR-004). */
  disabled?: boolean;
  className?: string;
}) {
  const tc = useTranslations("common");
  const errorText = useFailureText();
  const tf = useTranslations("fields");
  const tp = useTranslations("picker");
  const tn = useTranslations("names");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { items, q, settled, error } = useLookupSearch(kind, query, !open);
  // Named by the platform, wherever it sits in the list: a saved view or a record holds any id.
  const unnamed = (k: LookupKind) => kind !== k || !value;
  const tag = useGetTagQuery(value ?? 0, { skip: unnamed("tag") });
  const pipeline = useGetPipelineQuery(value ?? 0, { skip: unnamed("pipeline") });
  const source = useGetLeadSourceQuery(value ?? 0, { skip: unnamed("source") });
  const picked = kind === "tag" ? tag : kind === "pipeline" ? pipeline : source;
  // A value the platform can't name reads as FR-043 says; a tag has no such name.
  const unread = kind === "tag" ? tc("errorGeneric") : fallbackName(tn, kind, value);
  const browsing = !query.trim();
  const status = !settled
    ? tp("searching")
    : error
      ? errorText(error)
      : tp(q ? "noMatches" : "none");

  const pick = (id: number | null, item?: LookupItem) => {
    onChange(id, item);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size={size}
            // A select-only combobox (no native one searches); Base UI sets its aria-expanded/-controls.
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role, jsx-a11y/role-has-required-aria-props
            role="combobox"
            aria-label={label}
            disabled={disabled}
            className={cn("justify-between font-normal disabled:opacity-100", className)}
          />
        }
      >
        <span
          className={cn("min-w-0 flex-1 truncate text-left", !value && "text-muted-foreground")}
        >
          {!value
            ? (emptyLabel ?? tf("select"))
            : (picked.data?.name ?? (picked.error ? unread : "…"))}
        </span>
        {disabled ? null : <ChevronsUpDown className="text-muted-foreground size-3.5" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--anchor-width] min-w-60 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={tp("searchPlaceholder")}
          />
          <CommandList>
            {emptyLabel && browsing ? (
              <CommandGroup>
                <CommandItem value="__none" data-checked={!value} onSelect={() => pick(null)}>
                  {emptyLabel}
                </CommandItem>
              </CommandGroup>
            ) : null}
            {items.length ? (
              <CommandGroup>
                {items.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={String(item.id)}
                    data-checked={item.id === value}
                    onSelect={() => pick(item.id, item)}
                  >
                    {"color" in item ? (
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color || "#888888" }}
                        aria-hidden
                      />
                    ) : null}
                    <span className="truncate">{item.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : (
              // Outside CommandEmpty: cmdk hides that while another row is mounted.
              <p className="text-muted-foreground px-3 py-6 text-center text-sm">{status}</p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
