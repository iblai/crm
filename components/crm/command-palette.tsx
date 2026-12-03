"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  CalendarCheck2,
  Handshake,
  Home,
  Plus,
  Settings,
  Tag,
  Users,
} from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useCanManageCrm } from "@/components/crm/admin-mode";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { useDebounced } from "@/hooks/use-debounced";
import { useFailureText } from "@/components/crm/people/crm-error";
import { useSession } from "@/hooks/use-session";
import { useSearchQuery } from "@/lib/crm/api";
import { formatCurrency } from "@/lib/crm/format";
import { WriteAccess } from "@/components/crm/write-access";

const PaletteContext = createContext<{ open: () => void; close: () => void }>({
  open: () => {},
  close: () => {},
});

export function useCommandPalette() {
  return useContext(PaletteContext);
}

/** ⌘K: server search across people, organizations and deals, plus navigation and "New …" actions. */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // Opened from state, not a Trigger: Base UI has nothing to hand the focus back to.
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback(() => {
    rememberFocus(opener);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        rememberFocus(opener);
        setIsOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <PaletteContext.Provider value={{ open, close }}>
      {children}
      <CommandPalette
        open={isOpen}
        onOpenChange={setIsOpen}
        finalFocus={() => (opener.current?.isConnected ? opener.current : null)}
      />
    </PaletteContext.Provider>
  );
}

/** Keeps what has the focus, unless it is the page or inside a dialog (the palette itself). */
function rememberFocus(ref: { current: HTMLElement | null }) {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el !== document.body && !el.closest('[role="dialog"]'))
    ref.current = el;
}

function CommandPalette({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  finalFocus: () => HTMLElement | null;
}) {
  const t = useTranslations("palette");
  const canWrite = useContext(WriteAccess);
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const errorText = useFailureText();
  const locale = useLocale();
  const router = useRouter();
  const { href } = useSession();
  const canManage = useCanManageCrm();
  const [query, setQuery] = useState("");

  const q = useDebounced(query.trim(), 250);
  const { data, error, isFetching } = useSearchQuery({ q, limit: 6 }, { skip: !open || !q });
  const matchedPeople = q ? (data?.persons ?? []) : [];
  const matchedOrgs = q ? (data?.organizations ?? []) : [];
  const matchedDeals = q ? (data?.deals ?? []) : [];

  // However it closes, it opens again on an empty search (FR-095).
  const close = () => {
    onOpenChange(false);
    setQuery("");
  };
  const go = (path: string) => {
    close();
    router.push(href(path));
  };

  // Commands narrow to what is typed, so Enter opens the typed page.
  const typed = query.trim().toLowerCase();
  const shows = (label: string) => label.toLowerCase().includes(typed);
  const creates = (
    [
      ["newPerson", "/people?new=1", "persons"],
      ["newOrganization", "/organizations?new=1", "organizations"],
      ["newDeal", "/deals?new=1", "deals"],
      ["newActivity", "/activities?new=1", "activities"],
    ] as const
  ).filter(([key, , what]) => canWrite(what) && shows(t(key)));
  const pages = (
    [
      ["home", "", Home],
      ["people", "/people", Users],
      ["organizations", "/organizations", Building2],
      ["deals", "/deals", Handshake],
      ["activities", "/activities", CalendarCheck2],
      ["tags", "/tags", Tag],
      ["settings", "/settings", Settings],
    ] as const
  ).filter(([key]) => (key !== "settings" || canManage) && shows(tn(key)));

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={tc("search")}
      description={t("description")}
      finalFocus={finalFocus}
    >
      <Command shouldFilter={false} className="rounded-xl">
        <CommandInput
          autoFocus
          placeholder={t("placeholder")}
          value={query}
          onValueChange={setQuery}
        />
        {/* Above the list: a listbox holds options and groups only. */}
        {q && error ? (
          <p role="alert" className="text-destructive px-3 py-2 text-xs">
            {errorText(error)}
          </p>
        ) : null}
        <CommandList className="max-h-[60vh]">
          {query.trim() === q && !isFetching ? <CommandEmpty>{t("noResults")}</CommandEmpty> : null}
          {matchedPeople.length ? (
            <CommandGroup heading={tn("people")}>
              {matchedPeople.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`person-${p.id}-${p.name}`}
                  onSelect={() => go(`/people/${p.id}`)}
                >
                  <EntityAvatar name={p.name} seed={p.id} size="sm" />
                  <span className="truncate">{p.name}</span>
                  {p.primary_email ? (
                    <span className="text-muted-foreground ml-auto truncate text-xs">
                      {p.primary_email}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {matchedOrgs.length ? (
            <CommandGroup heading={tn("organizations")}>
              {matchedOrgs.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`org-${o.id}-${o.name}`}
                  onSelect={() => go(`/organizations/${o.id}`)}
                >
                  <EntityAvatar name={o.name} seed={o.id} kind="organization" size="sm" />
                  <span className="truncate">{o.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {matchedDeals.length ? (
            <CommandGroup heading={tn("deals")}>
              {matchedDeals.map((d) => (
                <CommandItem
                  key={d.id}
                  value={`deal-${d.id}-${d.title}`}
                  onSelect={() => go(`/deals/${d.id}`)}
                >
                  <Handshake className="size-4 text-[#0058cc]" />
                  <span className="truncate">{d.title}</span>
                  <span className="text-muted-foreground ml-auto text-xs">
                    {formatCurrency(d.lead_value, d.currency, locale)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          <CommandSeparator />
          {creates.length ? (
            <CommandGroup heading={tc("create")}>
              {creates.map(([key, path]) => (
                <CommandItem key={key} value={key} onSelect={() => go(path)}>
                  <Plus className="size-4" /> {t(key)}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {pages.length ? (
            <CommandGroup heading={t("goTo")}>
              {pages.map(([key, path, Icon]) => (
                <CommandItem key={key} value={`go ${key}`} onSelect={() => go(path)}>
                  <Icon className="size-4" /> {tn(key)}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 px-3 py-2 text-[11px]">
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↑</kbd>
            <kbd className="ml-0.5 rounded border border-gray-200 bg-white px-1 font-sans">
              ↓
            </kbd>{" "}
            {t("toNavigate")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↵</kbd>{" "}
            {t("toOpen")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">{t("esc")}</kbd>{" "}
            {t("toClose")}
          </span>
        </div>
      </Command>
    </CommandDialog>
  );
}
