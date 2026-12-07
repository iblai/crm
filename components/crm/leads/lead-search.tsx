"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { useFailureText } from "@/components/crm/people/crm-error";
import { useCanWrite } from "@/components/crm/write-access";
import { useFindLeads, type Progress } from "@/hooks/use-find-leads";
import { useSession } from "@/hooks/use-session";
import { useListTagsQuery } from "@/lib/crm/api";
import { formatDate } from "@/lib/crm/format";
import { LeadFinderError, PLACE_IDS } from "@/lib/crm/lead-finder";
import { COURSE_MAX, SEARCH_PREFIX, searchResult } from "@/lib/crm/lead-searches";
import { sampleSession } from "@/lib/crm/sample/mode";

const PAGE_SIZE = 20;

/** The course form, the running search, and the searches made before. */
export function LeadSearch() {
  const t = useTranslations("leads");
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useDispatch();
  const { href } = useSession();
  const failure = useFailureText(true);
  const { progress, run } = useFindLeads();
  const canSave = [useCanWrite("persons"), useCanWrite("organizations"), useCanWrite("tags")];
  const [course, setCourse] = useState("");
  const [who, setWho] = useState("");

  async function submit() {
    // On the community platform nothing is written and no agent runs: the plan picker opens.
    if (sampleSession(pathname)) {
      dispatch(setOpenPricingModal(true));
      return;
    }
    try {
      const tag = await run(course.trim(), who.trim());
      if (tag) router.push(href(`/leads?search=${tag}`));
    } catch (err) {
      toast.error(
        err instanceof LeadFinderError ? t(`errors.${err.code}`) : failure(err, t("errors.failed")),
      );
    }
  }

  if (progress) return <Searching progress={progress} />;
  return (
    <>
      {canSave.every(Boolean) ? (
        <form
          className="grid max-w-xl gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="lead-course">{t("course")}</Label>
            <Input
              id="lead-course"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder={t("coursePlaceholder")}
              maxLength={COURSE_MAX}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="lead-who">{t("who")}</Label>
            <Input
              id="lead-who"
              value={who}
              onChange={(e) => setWho(e.target.value)}
              placeholder={t("whoPlaceholder")}
              maxLength={400}
            />
          </div>
          <p className="text-muted-foreground text-sm">{t("rule")}</p>
          <Button
            type="submit"
            className="ibl-button-primary justify-self-start"
            disabled={!course.trim()}
          >
            {t("submit")}
          </Button>
        </form>
      ) : null}
      <PastSearches />
    </>
  );
}

function Searching({ progress: { course, places, saving } }: { progress: Progress }) {
  const t = useTranslations("leads");
  return (
    <section className="max-w-xl" aria-live="polite">
      <h2 className="text-base font-semibold text-gray-900">{t("searching", { course })}</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        {saving ? t("saving", saving) : t("searchingHint")}
      </p>
      <ul className="mt-4 divide-y divide-gray-100">
        {PLACE_IDS.map((id) => {
          const state = places[id];
          return (
            <li key={id} className="flex items-center gap-2.5 py-2.5 text-sm text-gray-900">
              {state === "searching" ? (
                <Spinner size="sm" className="size-4" />
              ) : state === "failed" ? (
                <X className="size-4 text-amber-600" aria-hidden="true" />
              ) : (
                <Check className="size-4 text-green-600" aria-hidden="true" />
              )}
              {t(`places.${id}`)}
              <span className="text-muted-foreground ml-auto text-xs">
                {state === "searching"
                  ? null
                  : state === "failed"
                    ? t("notFinished")
                    : t("kept", { kept: state.kept.length, found: state.found })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PastSearches() {
  const t = useTranslations("leads");
  const locale = useLocale();
  const { href } = useSession();
  const [page, setPage] = useState(1);
  const { data, error } = useListTagsQuery({
    search: SEARCH_PREFIX.trim(),
    ordering: "-created_at",
    page,
    page_size: PAGE_SIZE,
  });
  if (error) return <LoadError error={error} />;
  return (
    <section className="max-w-xl">
      <h2 className="mb-2 text-sm font-semibold text-gray-900">{t("past")}</h2>
      {data?.count === 0 ? (
        <EmptyState title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <ul className="divide-y divide-gray-100">
          {data?.results.map((tag) => {
            const result = searchResult(tag);
            return (
              <li key={tag.id}>
                <Link
                  href={href(`/leads?search=${tag.id}`)}
                  className="flex justify-between gap-3 py-2.5 text-sm text-gray-900 hover:underline"
                >
                  <span className="min-w-0 truncate">{result?.course ?? tag.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {result
                      ? `${t("found", { count: result.people ?? result.saved + result.already })} · `
                      : null}
                    {formatDate(tag.created_at, locale)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.count > PAGE_SIZE ? (
        <PaginationBar data={data} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
      ) : null}
    </section>
  );
}
