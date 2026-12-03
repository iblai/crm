"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Plus, Tag as TagIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLookupSearch } from "@/components/crm/lookup-select";
import { TagChip } from "@/components/crm/tag-chip";
import { nextTagColor } from "@/components/crm/tags/tag-color-picker";
import { useFailureText, useToastApiError } from "@/components/crm/people/crm-error";
import { useCreateTagMutation, useListTagsQuery } from "@/lib/crm/api";
import type { Tag, TagChip as TagChipType } from "@/lib/crm/types";
import { cn } from "@/lib/utils";
import { truncate } from "@/lib/crm/format";
import { useCanWrite } from "@/components/crm/write-access";

/** Tag.name's limit on the platform (FR-045). */
const NAME_MAX = 64;

/**
 * Tag chips for a record plus a picker to attach existing tags or create a
 * new one on the fly. Attach / detach are handed to the caller because each
 * host (person / organization / deal) has its own endpoint.
 */
export function TagPicker({
  tags,
  onAttach,
  onDetach,
  disabled,
  compact,
}: {
  tags: TagChipType[];
  onAttach: (tagId: number) => Promise<unknown> | void;
  onDetach: (tagId: number) => Promise<unknown> | void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const tf = useTranslations("fields");
  const tp = useTranslations("picker");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { items, q, settled, error } = useLookupSearch("tag", query, !open);
  const found = items as Tag[];
  // The platform's tag count picks the next palette colour; the same read as the first page.
  const { data: firstPage } = useListTagsQuery(undefined, { skip: !open });
  const [createTag, { isLoading: creating }] = useCreateTagMutation();
  const mayCreate = useCanWrite("tags");
  const toastApiError = useToastApiError();
  const errorText = useFailureText();

  const attached = useMemo(() => new Set(tags.map((t) => t.id)), [tags]);
  const exact = found.some((t) => t.name.toLowerCase() === q.toLowerCase());
  const status = !settled
    ? tp("searching")
    : error
      ? errorText(error)
      : tf(q ? "tags.noMatch" : "tags.none");

  const toggle = async (tagId: number) => {
    try {
      if (attached.has(tagId)) await onDetach(tagId);
      else await onAttach(tagId);
    } catch (err) {
      toastApiError(err);
    }
  };

  // Set before the first re-render: a second click can arrive while `creating` still reads false.
  const sending = useRef(false);

  const create = async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      const tag = await createTag({ name: q, color: nextTagColor(firstPage?.count ?? 0) }).unwrap();
      await onAttach(tag.id);
      setQuery("");
      toast.success(tf("tags.created", { name: truncate(tag.name) }));
    } catch (err) {
      toastApiError(err);
    } finally {
      sending.current = false;
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <TagChip key={t.id} tag={t} onRemove={disabled ? undefined : () => void toggle(t.id)} />
      ))}
      {!disabled ? (
        <Popover open={open} onOpenChange={setOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      size={compact ? "xs" : "sm"}
                      className={cn(
                        "text-muted-foreground rounded-full border-dashed",
                        compact && "h-6",
                      )}
                    />
                  }
                />
              }
            >
              {tags.length ? (
                <Plus data-icon="inline-start" />
              ) : (
                <TagIcon data-icon="inline-start" />
              )}
              {tags.length ? tf("tags.add") : tf("tags.addTag")}
            </TooltipTrigger>
            <TooltipContent>{tf("tags.pickerHint")}</TooltipContent>
          </Tooltip>
          <PopoverContent className="w-64 p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                autoFocus
                maxLength={NAME_MAX}
                placeholder={tf("tags.search")}
                value={query}
                onValueChange={setQuery}
              />
              {/* Above the list, which holds only options; with none, it hides (FR-116). */}
              {found.length ? null : (
                <p className="text-muted-foreground px-3 py-6 text-center text-sm">{status}</p>
              )}
              <CommandList hidden={!found.length && !(mayCreate && q && settled && !exact)}>
                {found.length ? (
                  <CommandGroup>
                    {found.map((t) => (
                      <CommandItem
                        key={t.id}
                        value={String(t.id)}
                        onSelect={() => void toggle(t.id)}
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: t.color || "#888888" }}
                          aria-hidden
                        />
                        <span className="truncate">{t.name}</span>
                        {attached.has(t.id) ? (
                          <Check className="ml-auto size-4 text-[#0058cc]" />
                        ) : null}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {mayCreate && q && settled && !exact ? (
                  <>
                    <CommandSeparator />
                    <CommandGroup>
                      <CommandItem
                        value="__create"
                        onSelect={() => void create()}
                        disabled={creating}
                      >
                        <Plus className="size-4" />
                        {tf("tags.create", { name: q })}
                      </CommandItem>
                    </CommandGroup>
                  </>
                ) : null}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
