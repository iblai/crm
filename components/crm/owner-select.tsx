"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMembers } from "@/hooks/use-members";
import { useFailureText } from "@/components/crm/people/crm-error";
import { useSession } from "@/hooks/use-session";
import { fallbackName } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/**
 * Pick the platform user who owns a record, found by the platform's member search. The pick
 * reads as a row shows it (FR-043), but the signed-in user's own name comes from the session.
 */
export function OwnerSelect({
  value,
  onChange,
  size = "default",
  className,
  disabled,
  emptyLabel,
  label,
}: {
  value: number | null | undefined;
  onChange: (owner: number | null) => void;
  size?: "sm" | "default";
  className?: string;
  disabled?: boolean;
  /** Label for the empty choice — "Unassigned" on a record, "Anyone" in a filter. */
  emptyLabel?: string;
  /** The control's name, "Owner" unless it picks another kind of member. */
  label?: string;
}) {
  const t = useTranslations("fields");
  const tc = useTranslations("common");
  const errorText = useFailureText();
  const tp = useTranslations("picker");
  const tn = useTranslations("names");
  const { userId, displayName } = useSession();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { members, isFetching, error } = useMembers(query, { skip: !open });
  const empty = emptyLabel ?? tn("unassigned");
  const me = t("owner.meOption", { name: displayName || t("owner.me") });
  // Until the user types, the empty choice and "me" lead the platform's first page.
  const browsing = !query.trim();
  const shown = browsing ? members.filter((m) => m.id !== userId) : members;
  const status = isFetching
    ? tp("searching")
    : error
      ? errorText(error)
      : browsing
        ? null
        : tp("noMatches");

  const pick = (owner: number | null) => {
    onChange(owner);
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
            // A select-only combobox (no native tag searches); Base UI sets its aria-expanded/-controls.
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role, jsx-a11y/role-has-required-aria-props
            role="combobox"
            disabled={disabled}
            aria-label={label ?? tc("owner")}
            // Disabled is read-only (FR-004): the value stays legible.
            className={cn("w-full justify-between font-normal disabled:opacity-100", className)}
          />
        }
      >
        <span
          className={cn("min-w-0 flex-1 truncate text-left", !value && "text-muted-foreground")}
        >
          {!value ? empty : value === userId ? me : fallbackName(tn, "owner", value)}
        </span>
        {disabled ? null : <ChevronsUpDown className="text-muted-foreground size-3.5" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--anchor-width] min-w-72 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={tp("searchPlaceholder")}
          />
          <CommandList>
            {browsing ? (
              <CommandGroup>
                <CommandItem value="__empty" data-checked={!value} onSelect={() => pick(null)}>
                  {empty}
                </CommandItem>
                {userId ? (
                  <CommandItem
                    value="__me"
                    data-checked={value === userId}
                    onSelect={() => pick(userId)}
                  >
                    {me}
                  </CommandItem>
                ) : null}
              </CommandGroup>
            ) : null}
            {shown.length > 0 ? (
              <CommandGroup>
                {shown.map((m) => {
                  const hint = [m.name && m.username, m.email].filter(Boolean).join(" · ");
                  return (
                    <CommandItem
                      key={m.id}
                      value={String(m.id)}
                      data-checked={m.id === value}
                      onSelect={() => pick(m.id)}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {m.name || m.username || fallbackName(tn, "owner", m.id)}
                        {hint ? (
                          <span className="text-muted-foreground text-xs"> {hint}</span>
                        ) : null}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : status ? (
              <p className="text-muted-foreground px-3 py-6 text-center text-sm">{status}</p>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** An owner as a row shows it: the platform names none (FR-043). */
export function OwnerName({ ownerId }: { ownerId?: number | null }) {
  const tn = useTranslations("names");
  const name = fallbackName(tn, "owner", ownerId);
  return ownerId ? <>{name}</> : <span className="text-muted-foreground">{name}</span>;
}
