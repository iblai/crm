"use client";

import { useListPipelinesQuery } from "@/lib/crm/api";
import { sortStages } from "@/lib/crm/format";
import type { Pipeline } from "@/lib/crm/types";

/**
 * The platform's default pipeline, asked for by itself (`is_default`), never the first of a list:
 * a platform without one is told so, and nothing picks one in its place (FR-057).
 */
export function useDefaultPipeline(options?: { skip?: boolean }) {
  const skip = options?.skip;
  const defaults = useListPipelinesQuery({ is_default: true }, { skip });
  // Whether there is any pipeline at all: "none yet" reads differently from "none is the default".
  const any = useListPipelinesQuery({ page_size: 1 }, { skip });
  const loaded = !!defaults.data && !!any.data;
  return {
    pipeline: defaults.data?.results[0],
    isLoading: defaults.isLoading || any.isLoading,
    error: defaults.error ?? any.error,
    /** No pipeline on the platform. */
    none: loaded && any.data!.count === 0,
    /** Pipelines, none of them the default. */
    noDefault: loaded && any.data!.count > 0 && defaults.data!.results.length === 0,
  };
}

/** Stages of a pipeline, in board order. */
export function pipelineStages(pipeline?: Pipeline) {
  return sortStages(pipeline?.stages ?? []);
}

/** The stages a deal can be created in / reopened into. */
export function openStages(pipeline?: Pipeline) {
  return pipelineStages(pipeline).filter((s) => !s.is_won && !s.is_lost);
}
