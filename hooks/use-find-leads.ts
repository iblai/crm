"use client";

import { useEffect, useRef, useState } from "react";
import { useLeadFinder } from "@/hooks/use-lead-finder";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useAttachPersonTagMutation,
  useCreateOrganizationMutation,
  useCreatePersonMutation,
  useCreateTagMutation,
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
import type { FoundLead } from "@/lib/crm/lead-rules";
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
  const [findOrganizations] = useLazyListOrganizationsQuery();
  const [createOrganization] = useCreateOrganizationMutation();
  const [findPeople] = useLazyListPersonsQuery();
  const [createPerson] = useCreatePersonMutation();
  const [attachTag] = useAttachPersonTagMutation();

  async function tagFor(course: string): Promise<number> {
    const name = SEARCH_PREFIX + course;
    const { results } = await findTags({ name }).unwrap();
    return (results.find((t) => t.name === name) ?? (await createTag({ name }).unwrap())).id;
  }

  async function organizationFor(l: FoundLead): Promise<string> {
    const { results } = await findOrganizations({ name: l.organization }).unwrap();
    const same = results.find((o) => o.name.toLowerCase() === l.organization.toLowerCase());
    if (same) return same.id;
    const metadata = { website: l.website, type: l.type, location: l.location };
    return (await createOrganization({ name: l.organization, metadata }).unwrap()).id;
  }

  async function save(l: FoundLead, organization: string, tag: number) {
    let id: string | undefined;
    let outcome: "saved" | "already" = "saved";
    try {
      ({ id } = await createPerson({
        name: l.contact_name,
        primary_email: l.contact_email,
        job_title: l.contact_role.slice(0, 255),
        organization,
        lifecycle_stage: "lead",
        unique_id: l.contact_email,
        ...(l.contact_phone ? { contact_numbers: [l.contact_phone] } : {}),
        metadata: {
          why_it_fits: l.why_it_fits,
          contact_url: l.contact_url,
          source_url: l.source_url,
          location: l.location,
        },
      }).unwrap());
    } catch (err) {
      // The external id is the email: the platform refuses a second person with it.
      if (errorStatus(err) !== 400) throw err;
      const { results } = await findPeople({ search: l.contact_email }).unwrap();
      id = results.find((p) => p.primary_email?.toLowerCase() === l.contact_email)?.id;
      if (!id) throw err;
      outcome = "already";
    }
    await attachTag({ id, tag_id: tag }).unwrap();
    return outcome;
  }

  /** The tag of the finished search, or null when the page was left; throws what went wrong. */
  async function run(course: string, who: string): Promise<number | null> {
    const controller = new AbortController();
    abort.current = controller;
    const places = Object.fromEntries(PLACE_IDS.map((p) => [p, "searching"])) as Progress["places"];
    setProgress({ course, places });
    const set = (place: Place, state: PlaceState) =>
      setProgress((p) => p && { ...p, places: { ...p.places, [place]: state } });
    try {
      let refused: LeadFinderCode = "failed";
      const search = { org: tenantKey, username, agent, course, who, signal: controller.signal };
      const results = await Promise.all(
        PLACE_IDS.map(async (place) => {
          try {
            const result = await searchPlace(search, place);
            set(place, result);
            return result;
          } catch (err) {
            if (err instanceof LeadFinderError) refused = err.code;
            set(place, "failed");
            return null;
          }
        }),
      );
      if (controller.signal.aborted) return null;
      const finished = results.filter((r) => r !== null);
      if (!finished.length) throw new LeadFinderError(refused);

      const leads = [
        ...new Map(finished.flatMap((r) => r.kept).map((l) => [l.contact_email, l])).values(),
      ];
      const tag = await tagFor(course);
      const saving = { done: 0, total: leads.length };
      setProgress((p) => p && { ...p, saving });
      const organizations = new Map<string, Promise<string>>();
      const outcomes = await Promise.all(
        leads.map(async (l) => {
          try {
            const key = l.organization.toLowerCase();
            const organization = organizations.get(key) ?? organizationFor(l);
            organizations.set(key, organization);
            return await save(l, await organization, tag);
          } catch {
            return "failed";
          } finally {
            saving.done += 1;
            setProgress((p) => p && { ...p, saving: { ...saving } });
          }
        }),
      );
      const count = (outcome: string) => outcomes.filter((o) => o === outcome).length;
      const lead_search: LeadSearchResult = {
        course,
        found: finished.reduce((n, r) => n + r.found, 0),
        saved: count("saved"),
        already: count("already"),
        failed: count("failed"),
      };
      await updateTag({ id: tag, body: { metadata: { lead_search } } }).unwrap();
      // Left while saving: everyone is saved, and the new page stays.
      return controller.signal.aborted ? null : tag;
    } finally {
      setProgress(null);
    }
  }

  return { progress, run };
}
