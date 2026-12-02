"use client";

import { Suspense, useCallback, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { GitBranch, Info, Radio, Settings } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/crm/page-header";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { PipelinesTab } from "@/components/crm/settings/pipelines-tab";
import { LeadSourcesTab } from "@/components/crm/settings/lead-sources-tab";
import { AboutTab } from "@/components/crm/settings/about-tab";
import { useCanManageCrm } from "@/components/crm/admin-mode";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";

const TABS = ["pipelines", "sources", "about"] as const;
type TabValue = (typeof TABS)[number];

/**
 * Settings opens to a CRM Manager, or in Admin mode (FR-080); anyone else goes home, told why.
 * A member waits for their permissions, which the SDK loads after the page renders.
 */
export default function SettingsPage() {
  const canManage = useCanManageCrm();
  const router = useRouter();
  const { href } = useSession();
  const t = useTranslations("settings");

  useEffect(() => {
    if (canManage !== false) return;
    toast.message(t("notAllowed"), { id: "settings-not-allowed" });
    router.replace(href());
  }, [canManage, router, href, t]);

  if (canManage === undefined) return <LoadingScreen className="min-h-0 flex-1" />;
  if (!canManage) return null;
  return (
    <Suspense fallback={<SettingsFallback />}>
      <SettingsView />
    </Suspense>
  );
}

function SettingsFallback() {
  const t = useTranslations("settings");
  const tn = useTranslations("nav");
  return (
    <>
      <PageHeader icon={<Settings />} title={tn("settings")} description={t("description")} />
      <LoadingScreen className="min-h-0 flex-1" />
    </>
  );
}

function SettingsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("settings");
  const tn = useTranslations("nav");
  const { href } = useSession();
  useBreadcrumbs([{ label: tn("settings"), href: href("/settings") }]);

  const tab = useMemo<TabValue>(() => {
    const raw = searchParams.get("tab");
    return TABS.includes(raw as TabValue) ? (raw as TabValue) : "pipelines";
  }, [searchParams]);

  const setTab = useCallback(
    (value: TabValue) => {
      router.replace(
        value === "pipelines" ? href("/settings") : `${href("/settings")}?tab=${value}`,
      );
    },
    [router, href],
  );

  return (
    <>
      <PageHeader icon={<Settings />} title={tn("settings")} description={t("description")} />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)} className="gap-4">
          <TabsList variant="line" className="h-9 border-b border-gray-200 pb-1">
            <TabsTrigger value="pipelines">
              <GitBranch strokeWidth={1.75} /> {t("tabs.pipelines")}
            </TabsTrigger>
            <TabsTrigger value="sources">
              <Radio strokeWidth={1.75} /> {t("tabs.sources")}
            </TabsTrigger>
            <TabsTrigger value="about">
              <Info strokeWidth={1.75} /> {t("tabs.about")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pipelines">
            <PipelinesTab />
          </TabsContent>
          <TabsContent value="sources">
            <LeadSourcesTab />
          </TabsContent>
          <TabsContent value="about">
            <AboutTab />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
