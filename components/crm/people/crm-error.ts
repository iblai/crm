import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { failureText } from "@/lib/crm/errors";

/** A failed request in the catalog's words, through `failureText` (FR-113); `writes` for saves. */
export function useFailureText(writes = false) {
  const tc = useTranslations("common");
  return (err: unknown, fallback = tc("errorGeneric")) =>
    failureText(err, fallback, {
      forbidden: tc("errorForbidden"),
      network: tc("errorNetwork"),
      platform: writes ? tc("errorPlatform") : undefined,
      protectedBy: (count) => tc("errorProtectedByDeals", { count }),
    });
}

/** Toast a failed request; a sample write stays quiet, since the upgrade dialog answers it (FR-100). */
export function useToastApiError() {
  const text = useFailureText(true);
  return (err: unknown, fallback?: string) => {
    const message = text(err, fallback);
    if (message !== null) toast.error(message);
  };
}
