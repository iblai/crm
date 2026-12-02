"use client";

import { useTranslations } from "next-intl";
import { EntityAvatar } from "@/components/crm/entity-avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fallbackName } from "@/lib/crm/types";

/** Small initials avatar for the platform user who owns a record, named as FR-043 says. */
export function OwnerAvatar({
  ownerId,
  size = "xs",
}: {
  ownerId?: number | null;
  size?: "xs" | "sm" | "md";
}) {
  const tn = useTranslations("names");
  const label = fallbackName(tn, "owner", ownerId);
  if (!ownerId) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <span className="flex size-5 items-center justify-center rounded-full border border-dashed border-gray-300 text-[9px] text-gray-400" />
          }
        >
          ?
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <EntityAvatar name={label} seed={ownerId} size={size} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
