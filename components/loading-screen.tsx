"use client";

import { useTranslations } from "next-intl";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { cn } from "@/lib/utils";

/**
 * The one loading screen, the OS's look: the SDK spinner alone, centred on
 * white, named for screen readers by `label` ("Loading…" by default). Full page
 * by default; `className` sizes it to a page's content or a region's frame (R9).
 */
export function LoadingScreen({ label, className }: { label?: string; className?: string }) {
  const tc = useTranslations("common");
  return (
    <output
      aria-live="polite"
      aria-label={label ?? tc("loading")}
      className={cn("flex min-h-screen w-full items-center justify-center bg-white", className)}
    >
      <Spinner className="h-14 w-14 text-[#2563EB]" />
    </output>
  );
}
