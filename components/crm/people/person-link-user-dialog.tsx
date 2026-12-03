"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Dialog,
  DialogClose,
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
import { OwnerSelect } from "@/components/crm/owner-select";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { errorMessage, errorStatus, useLinkPersonUserMutation } from "@/lib/crm/api";
import type { Person } from "@/lib/crm/types";
import { truncate } from "@/lib/crm/format";

/** Link a person to an existing platform account: a member found by search, or a user id. */
export function PersonLinkUserDialog({
  open,
  onOpenChange,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
}) {
  const t = useTranslations("people");
  const tc = useTranslations("common");
  const toastApiError = useToastApiError();
  const [linkUser, { isLoading }] = useLinkPersonUserMutation();
  const [selected, setSelected] = useState<number | null>(null);
  const [manualId, setManualId] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelected(person.platform_user);
    setManualId("");
  }, [open, person.platform_user]);

  const userId = Number(manualId || selected);
  // The member already linked: linking again would change nothing (FR-038).
  const same = userId === person.platform_user;
  const valid = Number.isFinite(userId) && userId > 0 && !same;

  const submit = async () => {
    if (!valid) return;
    try {
      const updated = await linkUser({ id: person.id, user_id: userId }).unwrap();
      // A 200 with the old user: the DM refuses to rebind a linked person.
      if (updated.platform_user !== userId) {
        toast.error(t("linkUser.alreadyLinked"));
        return;
      }
      onOpenChange(false);
      toast.success(t("linkUser.linked", { name: truncate(person.name), id: String(userId) }));
    } catch (err) {
      // Two 403s: no UserPlatformLink (not a member) and no write permission.
      if (errorStatus(err) === 403 && /UserPlatformLink/.test(errorMessage(err, "")))
        toast.error(t("linkUser.notMember"));
      else toastApiError(err, t("linkUser.error"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("linkUser.title")}</DialogTitle>
          <DialogDescription>{t("linkUser.description", { name: person.name })}</DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label>{tc("member")}</Label>
            <OwnerSelect
              value={selected}
              onChange={(id) => {
                setSelected(id);
                setManualId("");
              }}
              emptyLabel={t("linkUser.chooseMember")}
              label={tc("member")}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="link-user-id">{t("linkUser.manualLabel")}</Label>
            <Input
              id="link-user-id"
              inputMode="numeric"
              value={manualId}
              onChange={(e) => setManualId(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder={t("linkUser.manualPlaceholder")}
            />
            <p className="text-muted-foreground text-xs">{t("linkUser.manualHint")}</p>
          </div>

          {same ? (
            <output className="text-muted-foreground block text-xs">
              {t("linkUser.sameUser", { name: person.name })}
            </output>
          ) : null}

          <DialogFooter className="mt-1">
            <DialogClose render={<Button variant="outline" type="button" />}>
              {tc("cancel")}
            </DialogClose>
            <Button type="submit" className="ibl-button-primary" disabled={!valid || isLoading}>
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("linkUser.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
