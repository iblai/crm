"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { TagChip } from "@/components/crm/tag-chip";
import { TagColorSwatches, isValidHex } from "@/components/crm/tags/tag-color-picker";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { useCreateTagMutation } from "@/lib/crm/api";
import type { Tag } from "@/lib/crm/types";
import { truncate } from "@/lib/crm/format";

/** Create a tag: a name (unique per organization) and a colour. */
export function TagDialog({
  open,
  onOpenChange,
  defaultColor = "#0058cc",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultColor?: string;
  onCreated?: (tag: Tag) => void;
}) {
  const t = useTranslations("tags");
  const tc = useTranslations("common");
  const [create, { isLoading }] = useCreateTagMutation();
  const toastApiError = useToastApiError();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const color = picked ?? defaultColor;
  const [touched, setTouched] = useState(false);
  // Held from a send until it is refused or the dialog opens again: one request per submission.
  const sending = useRef(false);

  // Reset on open only; the suggested colour shows until the user picks one.
  useEffect(() => {
    if (!open) return;
    setName("");
    setPicked(null);
    setTouched(false);
    sending.current = false;
  }, [open]);

  const nameMissing = !name.trim();
  const colorInvalid = !isValidHex(color);

  const submit = async () => {
    setTouched(true);
    if (sending.current || nameMissing || colorInvalid) return;
    sending.current = true;
    try {
      const tag = await create({ name: name.trim(), color }).unwrap();
      toast.success(t("dialog.created", { name: truncate(tag.name) }));
      onCreated?.(tag);
      onOpenChange(false);
    } catch (err) {
      sending.current = false;
      toastApiError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("newTag")}</DialogTitle>
          <DialogDescription>{t("dialog.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="tag-name">{tc("name")}</Label>
            <Input
              id="tag-name"
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={t("dialog.namePlaceholder")}
              className="h-8 text-sm"
              aria-invalid={touched && nameMissing}
            />
            {touched && nameMissing ? (
              <p className="text-xs text-red-500">{t("dialog.nameRequired")}</p>
            ) : null}
          </div>

          <div className="grid gap-2">
            <Label>{t("dialog.colorLabel")}</Label>
            <TagColorSwatches color={color} onChange={setPicked} />
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-[#fafbfc] px-3 py-2.5">
            <span className="text-muted-foreground text-[11px]">{t("dialog.preview")}</span>
            <TagChip
              tag={{
                name: name.trim() || t("dialog.previewPlaceholder"),
                color: colorInvalid ? "" : color,
              }}
            />
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button
            className="ibl-button-primary"
            onClick={() => void submit()}
            disabled={isLoading || colorInvalid}
          >
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("dialog.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
