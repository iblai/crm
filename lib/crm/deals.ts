import type { Deal, HistoryEntry, PipelineStage } from "@/lib/crm/types";

/** What putting a deal in a stage takes; the board and the deal page both switch on it. */
export type StageTransition = "none" | "move" | "lost" | "won" | "reopen";

/**
 * A lost stage asks for the reason `lost/` requires; a won stage or a closed
 * deal leaving its stage asks to confirm; anything else just moves.
 */
export function stageTransition(
  deal: Pick<Deal, "stage" | "status">,
  target: Pick<PipelineStage, "id" | "is_won" | "is_lost">,
): StageTransition {
  if (target.id === deal.stage) return "none";
  if (target.is_lost) return "lost";
  if (target.is_won) return "won";
  return deal.status === "open" ? "move" : "reopen";
}

/** The currencies a deal offers besides the configured default and its own. */
const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "CHF",
  "JPY",
  "INR",
  "BRL",
  "MXN",
  "SGD",
  "ZAR",
];

/** New deal's currencies: the configured default first, and a deal's own wherever it is (FR-056). */
export const currencies = (defaultCurrency: string, own?: string | null) =>
  [...new Set([defaultCurrency, ...CURRENCIES, own ?? ""])].filter(Boolean);

/** 0 or more, at most twelve whole digits: the platform's decimal (FR-055). */
export const isDealValue = (value: string) => /^(\d{1,12}(\.\d*)?|\.\d+)$/.test(value.trim());

/**
 * The stage a closed deal reopens to: the one it left for its close, from the newest history
 * change into its current stage, while that stage is still open; else the first open stage (FR-056).
 */
export function reopenStage(
  open: PipelineStage[],
  history: HistoryEntry[] | undefined,
  current: number | undefined,
): PipelineStage | undefined {
  const left = (history ?? [])
    .filter((e) => e.changes?.stage && String(e.changes.stage[1]) === String(current))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0]?.changes?.stage[0];
  return open.find((s) => String(s.id) === String(left)) ?? open[0];
}
