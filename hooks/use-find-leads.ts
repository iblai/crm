"use client";

import { useEffect, useRef, useState } from "react";
import { useLeadFinder } from "@/hooks/use-lead-finder";
import { useSession } from "@/hooks/use-session";
import {
  useAttachPersonTagMutation,
  useCreateOrganizationMutation,
  useCreatePersonMutation,
  useCreateTagMutation,
  useDeleteTagMutation,
  useLazyListOrganizationsQuery,
  useLazyListPersonsQuery,
  useLazyListTagsQuery,
  useUpdateTagMutation,
} from "@/lib/crm/api";
import {
  LeadFinderError,
  PLACE_IDS,
  searchPlace,
  type LeadFinderCode,
  type Place,
  type PlaceResult,
} from "@/lib/crm/lead-finder";
import { leadKey, type FoundLead } from "@/lib/crm/lead-rules";
import { SEARCH_PREFIX, type LeadSearchResult } from "@/lib/crm/lead-searches";

export type PlaceState = "searching" | "failed" | PlaceResult;
export type Progress = {
  course: string;
  places: Record<Place, PlaceState>;
  saving?: { done: number; total: number };
};

/** One run of Find leads: every kind of place at once, then each lead saved in People under one tag. */
export function useFindLeads() {
  const { tenantKey, username } = useSession();
  const agent = useLeadFinder();
  const [progress, setProgress] = useState<Progress | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const [findTags] = useLazyListTagsQuery();
  const [createTag] = useCreateTagMutation();
  const [updateTag] = useUpdateTagMutation();
  const [deleteTag] = useDeleteTagMutation();
  const [findOrganizations] = useLazyListOrganizationsQuery();
  const [createOrganization] = useCreateOrganizationMutation();
  const [findPeople] = useLazyListPersonsQuery();
  const [createPerson] = useCreatePersonMutation();
  const [attachTag] = useAttachPersonTagMutation();

  /** The search's tag; `made` when this run created it. */
  async function tagFor(course: string): Promise<{ id: number; made: boolean }> {
    const name = SEARCH_PREFIX + course;
    const { results } = await findTags({ name }).unwrap();
    const same = results.find((t) => t.name === name);
    if (same) return { id: same.id, made: false };
    return { id: (await createTag({ name }).unwrap()).id, made: true };
  }

  async function organizationFor(l: FoundLead): Promise<string> {
    const { results } = await findOrganizations({ name: l.organization }).unwrap();
    const same = results.find((o) => o.name.toLowerCase() === l.organization.toLowerCase());
    if (same) return same.id;
    const metadata = { website: l.website, type: l.type, location: l.location };
    return (await createOrganization({ name: l.organization, metadata }).unwrap()).id;
  }

  /** This lead, already in People however they were added. */
  async function inPeople(l: FoundLead) {
    const { results } = await findPeople({ search: l.contact_email }).unwrap();
    const key = leadKey(l);
    return results.find(
      (p) =>
        leadKey({
          contact_email: p.primary_email?.toLowerCase() ?? "",
          contact_name: p.name ?? "",
        }) === key,
    );
  }

  async function save(l: FoundLead, organization: () => Promise<string>, tag: number) {
    const known = await inPeople(l);
    // The same course again: already under this search.
    if (known?.tags?.some((t) => t.id === tag)) return "already";
    const id =
      known?.id ??
      (
        await createPerson({
          name: l.contact_name,
          primary_email: l.contact_email,
          job_title: l.contact_role.slice(0, 255),
          organization: await organization(),
          lifecycle_stage: "lead",
          unique_id: leadKey(l),
          ...(l.contact_phone ? { contact_numbers: [l.contact_phone] } : {}),
          metadata: {
            why_it_fits: l.why_it_fits,
            contact_url: l.contact_url,
            source_url: l.source_url,
            location: l.location,
          },
        }).unwrap()
      ).id;
    // 409: the platform says the tag is already on them.
    await attachTag({ id, tag_id: tag })
      .unwrap()
      .catch((err: { status?: unknown }) => {
        if (err?.status !== 409) throw err;
      });
    return known ? "already" : "saved";
  }

  /** The tag of the finished search, or null when the page was left; throws what went wrong. */
  async function run(course: string, who: string): Promise<number | null> {
    const controller = new AbortController();
    abort.current = controller;
    const places = Object.fromEntries(PLACE_IDS.map((p) => [p, "searching"])) as Progress["places"];
    setProgress({ course, places });
    const set = (place: Place, state: PlaceState) =>
      setProgress((p) => p && { ...p, places: { ...p.places, [place]: state } });
    let tag: { id: number; made: boolean } | undefined;
    let used = false;
    try {
      // Before the searches, so a failure here spends no credits.
      tag = await tagFor(course);
      let refused: LeadFinderCode = "failed";
      const search = { org: tenantKey, username, agent, course, who, signal: controller.signal };
      const results = await Promise.all(
        PLACE_IDS.map(async (place) => {
          try {
            const result = await searchPlace(search, place);
            set(place, result);
            return result;
          } catch (err) {
            // Out of credits says the most, then not shared, then a plain failure.
            if (err instanceof LeadFinderError && refused !== "no_credits") refused = err.code;
            set(place, "failed");
            return null;
          }
        }),
      );
      if (controller.signal.aborted) return null;
      const finished = results.filter((r) => r !== null);
      if (!finished.length) throw new LeadFinderError(refused);

      used = true;
      const leads = [
        ...new Map(finished.flatMap((r) => r.kept).map((l) => [leadKey(l), l])).values(),
      ];
      const saving = { done: 0, total: leads.length };
      setProgress((p) => p && { ...p, saving });
      const organizations = new Map<string, Promise<string>>();
      const organization = (l: FoundLead) => () => {
        const key = l.organization.toLowerCase();
        const known = organizations.get(key) ?? organizationFor(l);
        organizations.set(key, known);
        return known;
      };
      const outcomes = await Promise.all(
        leads.map(async (l) => {
          try {
            return await save(l, organization(l), tag!.id);
          } catch {
            return "failed";
          } finally {
            saving.done += 1;
            setProgress((p) => p && { ...p, saving: { ...saving } });
          }
        }),
      );
      const count = (outcome: string) => outcomes.filter((o) => o === outcome).length;
      const people = await findPeople({ tags: String(tag.id), page_size: 1 })
        .unwrap()
        .then(
          (r) => r.count,
          () => undefined,
        );
      const lead_search: LeadSearchResult = {
        course,
        found: finished.reduce((n, r) => n + r.found, 0),
        saved: count("saved"),
        already: count("already"),
        failed: count("failed"),
        left: finished.reduce((n, r) => n + r.found - r.kept.length, 0),
        ...(people === undefined ? {} : { people }),
      };
      // Everyone is saved: the people open even when these counts can't be stored.
      const store = () => updateTag({ id: tag!.id, body: { metadata: { lead_search } } }).unwrap();
      await store()
        .catch(store)
        .catch(() => undefined);
      // Left while saving: everyone is saved, and the new page stays.
      return controller.signal.aborted ? null : tag.id;
    } finally {
      // A tag this run made for a search that saved nobody would list an empty search.
      if (tag?.made && !used)
        void deleteTag(tag.id)
          .unwrap()
          .catch(() => undefined);
      setProgress(null);
    }
  }

  return { progress, run };
}
