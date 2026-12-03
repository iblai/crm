"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Check, CalendarClock, Circle, MapPin, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LoadingScreen } from "@/components/loading-screen";
import { ActivityIcon } from "@/components/crm/activity-icon";
import { InfoTip } from "@/components/crm/info-tip";
import { LoadError } from "@/components/crm/load-error";
import { ActivityTypeBadge } from "@/components/crm/badges";
import { SimpleSelect } from "@/components/crm/simple-select";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { OwnerName } from "@/components/crm/owner-select";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { useToastApiError } from "@/components/crm/people/crm-error";
import { useSession } from "@/hooks/use-session";
import {
  useCreateActivityMutation,
  useDeleteActivityMutation,
  useListActivitiesQuery,
  useMarkActivityDoneMutation,
  useUpdateActivityMutation,
} from "@/lib/crm/api";
import {
  formatDate,
  formatDateTime,
  formatRelative,
  formatTime,
  scheduleState,
} from "@/lib/crm/format";
import { isAutoStageNote } from "@/lib/crm/activities";
import { useCrmEnums } from "@/lib/crm/i18n";
import type { Activity, ActivityType } from "@/lib/crm/types";
import { cn } from "@/lib/utils";
import { useCanWrite } from "@/components/crm/write-access";

/** A timeline section's page, as the platform's lists page. */
const SECTION_SIZE = 50;

/**
 * The activity timeline of a person, a deal or an organization: quick-log
 * composer on top, then open work (scheduled, overdue) and the history (done,
 * notes, the DM's own "Stage changed" entries) below. Pass `person` (UUID),
 * `deal` (id) or `organization` (UUID).
 */
export function ActivityTimeline({
  person,
  deal,
  organization,
  showDealLinks = true,
  className,
}: {
  person?: string;
  deal?: number;
  /** An organization's own timeline — activities attached to it directly. */
  organization?: string;
  showDealLinks?: boolean;
  className?: string;
}) {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  const canLog = useCanWrite("activities");
  const [openPage, setOpenPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const record = { person: deal ? undefined : person, deal, organization };
  const skip = !person && !deal && !organization;
  // Each section is the platform's own query, paged (FR-064): open work soonest first, the
  // unscheduled last; History by last change.
  const open = useListActivitiesQuery(
    {
      ...record,
      is_done: false,
      ordering: "schedule_from",
      page: openPage,
      page_size: SECTION_SIZE,
    },
    { skip },
  );
  const history = useListActivitiesQuery(
    {
      ...record,
      is_done: true,
      ordering: "-updated_at",
      page: historyPage,
      page_size: SECTION_SIZE,
    },
    { skip },
  );
  // A failed reload keeps what is shown; only a section with nothing to show fails loudly.
  const failed =
    (open.error && !open.data ? open.error : undefined) ??
    (history.error && !history.data ? history.error : undefined);

  const section = (
    kind: "open" | "history",
    query: typeof open,
    setPage: (page: number) => void,
  ) => {
    const data = query.data;
    if (!data?.count) return null;
    return (
      <section>
        <h3 className="text-muted-foreground mb-2 flex items-center gap-1 text-xs font-semibold tracking-wide uppercase">
          {tc(kind)} · {data.count}
          <InfoTip label={t(`timeline.${kind}About`)}>{t(`timeline.${kind}Hint`)}</InfoTip>
        </h3>
        <ul
          className={cn(
            "space-y-2",
            kind === "history" &&
              "relative before:absolute before:top-3 before:bottom-3 before:left-[15px] before:w-px before:bg-gray-200",
          )}
        >
          {data.results.map((a) => (
            <ActivityRow
              key={a.id}
              activity={a}
              showDealLink={showDealLinks && !deal}
              showOrganizationLink={!organization}
            />
          ))}
        </ul>
        {data.next_page || data.previous_page ? (
          <PaginationBar
            data={data}
            // The page shown, which is the one asked for once it arrives.
            page={(data.previous_page ?? 0) + 1}
            pageSize={SECTION_SIZE}
            onPageChange={setPage}
            label={t("list.paginationLabel", { count: data.count })}
            className="mt-2 border-t-0 bg-transparent px-0 py-0 md:px-0"
          />
        ) : null}
      </section>
    );
  };

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {canLog ? <ActivityComposer person={person} deal={deal} organization={organization} /> : null}

      {open.isLoading || history.isLoading ? (
        <LoadingScreen className="h-48 min-h-0 bg-transparent" />
      ) : (
        <div aria-busy={open.isFetching || history.isFetching} className="flex flex-col gap-5">
          {failed ? <LoadError error={failed} /> : null}

          {!failed && !open.data?.count && !history.data?.count ? (
            <p className="text-muted-foreground rounded-lg border border-dashed border-gray-200 bg-white p-6 text-center text-sm">
              {t("timeline.empty")}
            </p>
          ) : null}

          {section("open", open, setOpenPage)}
          {section("history", history, setHistoryPage)}
        </div>
      )}
    </div>
  );
}

/** One activity — renders an `<li>`; wrap a list of them in a `<ul>`. */
export function ActivityRow({
  activity,
  showDealLink,
  showPersonLink,
  showOrganizationLink,
  onEdit,
}: {
  activity: Activity;
  showDealLink?: boolean;
  showPersonLink?: boolean;
  showOrganizationLink?: boolean;
  /** An Edit button on the row (the Activities page). */
  onEdit?: () => void;
}) {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { href } = useSession();
  const [markDone, { isLoading: marking }] = useMarkActivityDoneMutation();
  const [update] = useUpdateActivityMutation();
  const [remove, { isLoading: removing }] = useDeleteActivityMutation();
  const toastApiError = useToastApiError();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rowRef = useRef<HTMLLIElement>(null);
  const neighbour = useRef<HTMLElement | null>(null);
  const at = activity.schedule_from;
  // The stage-change note the DM writes itself, like any row for a role that can't write: read-only.
  const isAutoNote = isAutoStageNote(activity);
  const readOnly = !useCanWrite("activities") || isAutoNote;
  const { kind } = scheduleState(at, !!activity.is_done);
  const scheduleText =
    kind === "unscheduled"
      ? tc("unscheduled")
      : kind === "today"
        ? t("schedule.today", { time: formatTime(at, locale) })
        : kind === "tomorrow"
          ? t("schedule.tomorrow", { time: formatTime(at, locale) })
          : kind === "overdue"
            ? t("schedule.overdue", {
                date: formatDate(at, locale, { month: "short", day: "numeric" }),
              })
            : formatDate(at, locale);

  const toggleDone = async () => {
    try {
      if (activity.is_done) await update({ id: activity.id, body: { is_done: false } }).unwrap();
      else await markDone(activity.id).unwrap();
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <li
      ref={rowRef}
      data-activity-row
      className={cn(
        "group/row relative flex gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)]",
        activity.is_done && "bg-gray-50/60",
      )}
    >
      <ActivityIcon type={activity.type} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn(
              "text-sm font-medium text-gray-900",
              activity.is_done && "text-gray-500 line-through decoration-gray-300",
            )}
          >
            {isAutoNote ? t("timeline.stageChanged") : activity.title}
          </span>
          <ActivityTypeBadge type={activity.type} />
          {activity.is_done ? (
            <span className="text-muted-foreground text-[11px]">
              {t("timeline.doneAgo", {
                when: formatRelative(activity.done_at ?? activity.updated_at, locale),
              })}
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                kind === "overdue" && "text-rose-600",
                kind === "today" && "text-[#0058cc]",
                kind === "tomorrow" && "text-amber-600",
                (kind === "unscheduled" || kind === "date") && "text-muted-foreground",
              )}
            >
              <CalendarClock className="size-3" /> {scheduleText}
            </span>
          )}
        </div>
        {activity.comment ? (
          <p className="mt-1 text-sm whitespace-pre-wrap text-gray-600">{activity.comment}</p>
        ) : null}
        <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {activity.location ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" /> {activity.location}
            </span>
          ) : null}
          <span>
            <OwnerName ownerId={activity.owner} />
          </span>
          <span title={formatDateTime(activity.created_at, locale)}>
            {t("timeline.loggedAgo", { when: formatRelative(activity.created_at, locale) })}
          </span>
          {showDealLink && activity.deal ? (
            <Link href={href(`/deals/${activity.deal}`)} className="text-[#0058cc] hover:underline">
              {t("timeline.dealLink", { id: activity.deal })}
            </Link>
          ) : null}
          {showPersonLink && activity.person ? (
            <Link
              href={href(`/people/${activity.person}`)}
              className="text-[#0058cc] hover:underline"
            >
              {t("timeline.viewPerson")}
            </Link>
          ) : null}
          {showOrganizationLink && activity.organization ? (
            <Link
              href={href(`/organizations/${activity.organization}`)}
              className="text-[#0058cc] hover:underline"
            >
              {t("timeline.viewOrganization")}
            </Link>
          ) : null}
        </div>
      </div>
      {onEdit && !readOnly ? (
        <button
          type="button"
          onClick={onEdit}
          className="absolute top-2 right-20 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#0058cc] opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-[#eef6fc] focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          {tc("edit")}
        </button>
      ) : null}
      {readOnly ? null : (
        <div className="flex shrink-0 items-start gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void toggleDone()}
                  disabled={marking}
                  aria-label={
                    activity.is_done ? t("timeline.markNotDoneLabel") : t("timeline.markDoneLabel")
                  }
                  className={
                    activity.is_done ? "text-emerald-600" : "text-gray-400 hover:text-emerald-600"
                  }
                />
              }
            >
              {activity.is_done ? <Check /> : <Circle />}
            </TooltipTrigger>
            <TooltipContent>
              {activity.is_done ? t("timeline.markNotDone") : t("timeline.markDone")}
            </TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" aria-label={tc("moreActions")} />
                    }
                  />
                }
              >
                <MoreHorizontal />
              </TooltipTrigger>
              <TooltipContent>{t("timeline.moreHint")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> {tc("delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("confirm.deleteTitle")}
        description={t("confirm.deleteDescription", { title: activity.title })}
        confirmLabel={tc("delete")}
        destructive
        loading={removing}
        // The row leaves with the menu that opened this: a neighbour takes the focus.
        finalFocus={() => neighbour.current}
        onConfirm={async () => {
          try {
            await remove(activity.id).unwrap();
            const rows = [...document.querySelectorAll<HTMLElement>("[data-activity-row]")];
            const at = rowRef.current ? rows.indexOf(rowRef.current) : -1;
            neighbour.current =
              (rows[at + 1] ?? rows[at - 1])?.querySelector<HTMLElement>("a[href], button") ?? null;
            setConfirmDelete(false);
            toast.success(t("toast.deleted"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />
    </li>
  );
}

/** Quick-log composer: type · title · optional note, schedule and location. */
export function ActivityComposer({
  person,
  deal,
  organization,
  onCreated,
  defaultType = "note",
}: {
  person?: string;
  deal?: number;
  organization?: string;
  onCreated?: (activity: Activity) => void;
  defaultType?: ActivityType;
}) {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  const { activityTypeOptions } = useCrmEnums();
  const { userId } = useSession();
  const [create, { isLoading }] = useCreateActivityMutation();
  const toastApiError = useToastApiError();
  const [type, setType] = useState<ActivityType>(defaultType);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [scheduleFrom, setScheduleFrom] = useState("");
  const [location, setLocation] = useState("");
  const [reminder, setReminder] = useState(false);
  // Set before the first re-render: a second Enter can arrive while `isLoading` still reads false.
  const sending = useRef(false);

  const submit = async () => {
    if (!title.trim() || sending.current) return;
    sending.current = true;
    try {
      const scheduled = scheduleFrom ? new Date(scheduleFrom).toISOString() : null;
      // No time means it happened now: logged done, at this moment (FR-064). Notes keep no time.
      const now = type === "note" ? null : new Date().toISOString();
      const created = await create({
        title: title.trim(),
        type,
        comment: comment.trim() || undefined,
        person: person ?? undefined,
        deal: deal ?? undefined,
        organization: organization ?? undefined,
        owner: userId ?? undefined,
        schedule_from: scheduled ?? now,
        location: location.trim() || undefined,
        reminder_at: reminder && scheduled ? scheduled : undefined,
        is_done: type === "note" || !scheduled,
      }).unwrap();
      setTitle("");
      setComment("");
      setScheduleFrom("");
      setLocation("");
      setReminder(false);
      setExpanded(false);
      onCreated?.(created);
      toast.success(type === "note" ? t("toast.noteAdded") : t("toast.logged"));
    } catch (err) {
      toastApiError(err);
    } finally {
      sending.current = false;
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex w-32" />}>
            <SimpleSelect
              value={type}
              onChange={(v) => setType(v as ActivityType)}
              options={activityTypeOptions}
              size="sm"
              className="w-32"
              aria-label={t("typeLabel")}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("typeHint")}</TooltipContent>
        </Tooltip>
        <Input
          value={title}
          maxLength={255}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => setExpanded(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("composer.placeholder", { type })}
          className="h-8 min-w-40 flex-1 text-sm"
          aria-label={t("composer.titleLabel")}
        />
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={!title.trim() || isLoading}
          onClick={() => void submit()}
        >
          <Plus data-icon="inline-start" /> {t("composer.add")}
        </Button>
      </div>
      {expanded ? (
        <div className="mt-3 grid gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t("composer.detailsPlaceholder")}
              rows={2}
              className="text-sm"
              aria-label={tc("details")}
            />
          </div>
          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="activity-schedule" className="text-muted-foreground text-xs">
                {t("composer.when")}
              </Label>
              <InfoTip label={t("composer.whenAbout")}>{t("composer.whenHint")}</InfoTip>
            </div>
            <Input
              id="activity-schedule"
              type="datetime-local"
              value={scheduleFrom}
              onChange={(e) => setScheduleFrom(e.target.value)}
              className="h-8 text-sm"
              min={format(new Date(2000, 0, 1), "yyyy-MM-dd'T'HH:mm")}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-location">{t("location")}</Label>
            <Input
              id="activity-location"
              maxLength={255}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t("locationPlaceholder")}
              className="h-8 text-sm"
            />
          </div>
          <label
            className="text-muted-foreground flex items-center gap-2 text-xs sm:col-span-2"
            title={scheduleFrom ? t("composer.reminderHint") : t("composer.reminderNeedsWhen")}
          >
            <input
              type="checkbox"
              checked={reminder}
              disabled={!scheduleFrom}
              onChange={(e) => setReminder(e.target.checked)}
              className="size-3.5 accent-[#0058cc]"
            />
            {t("composer.remind")}
            {!scheduleFrom ? (
              <span className="text-muted-foreground/70">{t("composer.needsTime")}</span>
            ) : null}
          </label>
        </div>
      ) : null}
    </div>
  );
}
