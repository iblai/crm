"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Radio, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { PaginationBar } from "@/components/crm/pagination-bar";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { codeOf, slugify } from "@/components/crm/settings/utils";
import { LoadingScreen } from "@/components/loading-screen";
import {
  useCreateLeadSourceMutation,
  useDeleteLeadSourceMutation,
  useListLeadSourcesQuery,
  useUpdateLeadSourceMutation,
} from "@/lib/crm/api";
import { formatDate, truncate } from "@/lib/crm/format";
import type { LeadSource } from "@/lib/crm/types";

/** The lead sources' page, as the platform's lists page. */
const PAGE_SIZE = 50;

export function LeadSourcesTab() {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error } = useListLeadSourcesQuery({
    page,
    page_size: PAGE_SIZE,
  });
  const [creating, setCreating] = useState(false);
  const sources = data?.results ?? [];

  return (
    <div className="flex flex-col gap-3" aria-busy={(isFetching && !isLoading) || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground flex items-center gap-1 text-sm">
          {t("sources.intro")}
          <InfoTip label={t("sources.aboutLabel")}>{t("sources.aboutTip")}</InfoTip>
        </p>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button size="sm" className="ibl-button-primary" onClick={() => setCreating(true)} />
            }
          >
            <Plus data-icon="inline-start" /> {t("sources.new")}
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("sources.newHint")}</TooltipContent>
        </Tooltip>
      </div>

      {isLoading ? (
        <LoadingScreen className="h-48 min-h-0" />
      ) : error ? (
        <LoadError error={error} />
      ) : sources.length === 0 ? (
        <EmptyState
          icon={<Radio />}
          title={t("sources.emptyTitle")}
          description={t("sources.emptyDescription")}
          action={
            <Button className="ibl-button-primary" onClick={() => setCreating(true)}>
              <Plus data-icon="inline-start" /> {t("sources.new")}
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#fafbfc]">
                <TableHead>{tc("name")}</TableHead>
                <TableHead>{t("code")}</TableHead>
                <TableHead>{tc("created")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sources.map((source) => (
                <LeadSourceRow key={source.id} source={source} />
              ))}
            </TableBody>
          </Table>
          {data?.next_page || data?.previous_page ? (
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              label={t("sources.paginationLabel", { count: data.count })}
              className="md:px-4"
            />
          ) : null}
        </div>
      )}

      <LeadSourceDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function LeadSourceRow({ source }: { source: LeadSource }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const locale = useLocale();
  const toastSettingsError = useToastApiError();
  const [update] = useUpdateLeadSourceMutation();
  const [remove, { isLoading: removing }] = useDeleteLeadSourceMutation();
  const [confirm, setConfirm] = useState(false);

  return (
    <TableRow>
      <TableCell className="min-w-48 py-1.5 text-sm font-medium text-gray-900">
        <InlineText
          value={source.name}
          maxLength={128}
          required
          label={tc("name")}
          placeholder={t("sources.namePlaceholder")}
          onSave={async (v) => {
            try {
              await update({ id: source.id, body: { name: v.trim() } }).unwrap();
            } catch (err) {
              toastSettingsError(err);
              return false;
            }
          }}
        />
      </TableCell>
      <TableCell className="py-1.5">
        <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
          {source.code}
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground py-1.5 text-xs">
        {formatDate(source.created_at, locale)}
      </TableCell>
      <TableCell className="py-1.5 text-right">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-gray-400 hover:text-rose-600"
                onClick={() => setConfirm(true)}
                aria-label={t("sources.deleteLabel", { name: source.name })}
              />
            }
          >
            <Trash2 />
          </TooltipTrigger>
          <TooltipContent side="left">{t("sources.deleteHint")}</TooltipContent>
        </Tooltip>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={t("deleteTitle", { name: source.name })}
          description={t("sources.deleteDescription")}
          confirmLabel={tc("delete")}
          destructive
          loading={removing}
          onConfirm={async () => {
            try {
              await remove(source.id).unwrap();
              setConfirm(false);
              toast.success(t("sources.deleted"));
            } catch (err) {
              toastSettingsError(err);
            }
          }}
        />
      </TableCell>
    </TableRow>
  );
}

function LeadSourceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const toastSettingsError = useToastApiError();
  const [create, { isLoading }] = useCreateLeadSourceMutation();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setCode("");
    setCodeTouched(false);
    setTouched(false);
  }, [open]);

  const invalid = !name.trim() || !code.trim();

  // Set before the first re-render: a second click can arrive while `isLoading` still reads false.
  const sending = useRef(false);

  const submit = async () => {
    setTouched(true);
    if (invalid || sending.current) return;
    sending.current = true;
    try {
      const created = await create({ name: name.trim(), code: code.trim() }).unwrap();
      toast.success(t("sources.created", { name: truncate(created.name) }));
      onOpenChange(false);
    } catch (err) {
      toastSettingsError(err);
    } finally {
      sending.current = false;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("sources.new")}</DialogTitle>
          <DialogDescription>{t("sources.dialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3.5 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="source-name">{tc("name")}</Label>
            <Input
              id="source-name"
              maxLength={128}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!codeTouched) setCode(slugify(e.target.value));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={t("sources.nameExample")}
              className="h-8 text-sm"
              aria-invalid={touched && !name.trim()}
            />
            {touched && !name.trim() ? (
              <p className="text-destructive text-xs">{t("nameRequired")}</p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="source-code">{t("code")}</Label>
            <Input
              id="source-code"
              maxLength={50}
              value={code}
              onChange={(e) => {
                setCodeTouched(true);
                setCode(codeOf(e.target.value));
              }}
              placeholder={t("sources.codeExample")}
              className="h-8 font-mono text-sm"
              aria-invalid={touched && !code.trim()}
            />
            {touched && !code.trim() ? (
              <p className="text-destructive text-xs">{t("codeRequired")}</p>
            ) : null}
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
