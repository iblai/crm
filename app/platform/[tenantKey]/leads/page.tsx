"use client";

import { useSearchParams } from "next/navigation";
import { UserSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { EmptyState } from "@/components/crm/empty-state";
import { LeadResults } from "@/components/crm/leads/lead-results";
import { LeadSearch } from "@/components/crm/leads/lead-search";
import { PageHeader } from "@/components/crm/page-header";
import { useLeadFinder } from "@/hooks/use-lead-finder";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";

/** Find leads: a course in, the people who can bring it students out, saved in People. */
export default function LeadsPage() {
  const t = useTranslations("leads");
  const tn = useTranslations("nav");
  const { href } = useSession();
  useBreadcrumbs([{ label: tn("leads"), href: href("/leads") }]);
  const agent = useLeadFinder();
  const sample = useSampleMode();
  // The community platform has no agent: its sample's search shows, and a search upgrades.
  const ready = !!agent || sample;
  const search = Number(useSearchParams().get("search"));

  return (
    <>
      <PageHeader icon={<UserSearch />} title={tn("leads")} description={t("description")} />
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
        {!ready ? (
          <EmptyState
            icon={<UserSearch />}
            title={t("notSetUp.title")}
            description={t("notSetUp.description")}
          />
        ) : search ? (
          <LeadResults tagId={search} />
        ) : (
          <LeadSearch />
        )}
      </div>
    </>
  );
}
