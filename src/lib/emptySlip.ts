/**
 * Empty-slip taxonomy — coverage ledger + PLACE_THESE, not FEH shortlist.
 * Celebrate only honest_empty (file finished, 0 survivors).
 */
import type { CoverageHealth, CoverageLedger, ViewId } from "@/types";
import {
  isCoverageLedgerLoaded,
  parseCoverageLedger,
} from "@/lib/coverageLedger";

export type EmptySlipKind =
  | "has_picks"
  | "process_miss"
  | "coverage_unavailable"
  | "honest_empty"
  | "waveL_empty";

export type EmptySlipInput = {
  /** PLACE_THESE has no place rows / NO BETS */
  placeEmpty: boolean;
  /** Real coverage ledger payload present */
  coverageLoaded: boolean;
  coverage_complete?: boolean | null;
  n_unfinished?: number | null;
  full_coverage_empty?: boolean | null;
  n_survivors?: number | null;
  waveL_empty?: boolean | null;
  wave2_should_run?: boolean | null;
  wave2_ran?: boolean | null;
  rescan_should_run?: boolean | null;
  rescan_ran?: boolean | null;
  n_logged_u?: number | null;
};

export type EmptySlipCta = {
  label: string;
  view: ViewId;
};

export type EmptySlipResult = {
  kind: EmptySlipKind;
  isSuccess: boolean;
  title: string;
  detail: string;
  primaryCta: EmptySlipCta;
  secondaryCta?: EmptySlipCta;
};

function waveSkipped(input: EmptySlipInput): boolean {
  return input.wave2_should_run === true && input.wave2_ran !== true;
}

function rescanSkipped(input: EmptySlipInput): boolean {
  return input.rescan_should_run === true && input.rescan_ran !== true;
}

function unfinished(input: EmptySlipInput): boolean {
  if (input.coverage_complete === false) return true;
  if (input.n_unfinished != null && input.n_unfinished > 0) return true;
  if (waveSkipped(input) || rescanSkipped(input)) return true;
  return false;
}

/** Fail-closed unless the coverage ledger says the file is finished and empty. */
export function classifyEmptySlip(input: EmptySlipInput): EmptySlipResult {
  const placeEmpty = Boolean(input.placeEmpty);

  if (!placeEmpty) {
    return {
      kind: "has_picks",
      isSuccess: false,
      title: "Place slip has picks",
      detail: "PLACE_THESE has rows — place on NT, then place-ack.",
      primaryCta: { label: "Open Today", view: "dashboard" },
    };
  }

  if (!input.coverageLoaded) {
    return {
      kind: "coverage_unavailable",
      isSuccess: false,
      title: "No coverage ledger yet",
      detail:
        "No coverage_ledger on this snapshot. Fail-closed: empty is not success until /desk-run writes the ledger.",
      primaryCta: { label: "Open Today", view: "dashboard" },
      secondaryCta: { label: "Open Odds", view: "odds" },
    };
  }

  if (unfinished(input)) {
    const n =
      input.n_unfinished != null && Number.isFinite(input.n_unfinished)
        ? ` n_unfinished=${input.n_unfinished}.`
        : "";
    return {
      kind: "process_miss",
      isSuccess: false,
      title: "Coverage unfinished",
      detail: `Desk-run file is not finished.${n} Empty slip is not success.`,
      primaryCta: { label: "Open Today", view: "dashboard" },
      secondaryCta: { label: "Open Odds", view: "odds" },
    };
  }

  if (input.waveL_empty === true && (input.n_logged_u ?? 0) > 0) {
    return {
      kind: "waveL_empty",
      isSuccess: false,
      title: "L empty after a real pass",
      detail:
        "Wave L completed empty after U logged. Neutral — not a failed night.",
      primaryCta: { label: "Open Today", view: "dashboard" },
      secondaryCta: { label: "Next odds", view: "odds" },
    };
  }

  const finishedEmpty =
    input.coverage_complete === true &&
    (input.full_coverage_empty === true ||
      (input.n_survivors != null && input.n_survivors === 0));

  if (finishedEmpty) {
    return {
      kind: "honest_empty",
      isSuccess: true,
      title: "File finished, 0 survivors",
      detail:
        "Coverage complete and the pipeline is honestly empty. Not a failed night.",
      primaryCta: { label: "Next odds", view: "odds" },
      secondaryCta: { label: "Open Today", view: "dashboard" },
    };
  }

  return {
    kind: "process_miss",
    isSuccess: false,
    title: "Coverage unfinished",
    detail:
      "Empty slip without a finished honest-empty ledger. Do not treat as discipline.",
    primaryCta: { label: "Open Today", view: "dashboard" },
    secondaryCta: { label: "Open Odds", view: "odds" },
  };
}

/** On Today, "Open Today" is a no-op — use Odds (secondary) instead. */
export function emptySlipTodayCta(result: EmptySlipResult): EmptySlipCta {
  if (result.primaryCta.view === "dashboard" && result.secondaryCta) {
    return result.secondaryCta;
  }
  return result.primaryCta;
}

/** True when payload carries a real Coverage Health signal (optional chip). */
export function isCoverageHealthLoaded(
  coverage: CoverageHealth | Record<string, unknown> | null | undefined
): boolean {
  if (coverage == null || typeof coverage !== "object") return false;
  const c = coverage as Record<string, unknown>;
  return (
    c.level != null ||
    c.shortlist_with_deep_n != null ||
    c.empty_slip_risk != null ||
    c.updated_at != null ||
    c.source != null ||
    c.shortlist_n != null
  );
}

/** Build empty-slip input from PLACE_THESE emptiness + coverage ledger. */
export function emptySlipInputFromLedger(
  placeEmpty: boolean,
  ledger: CoverageLedger | Record<string, unknown> | null | undefined
): EmptySlipInput {
  const loaded = isCoverageLedgerLoaded(ledger);
  const parsed = parseCoverageLedger(ledger);
  return {
    placeEmpty,
    coverageLoaded: loaded,
    coverage_complete: parsed.coverage_complete,
    n_unfinished: parsed.n_unfinished,
    full_coverage_empty: parsed.full_coverage_empty,
    n_survivors: parsed.n_survivors,
    waveL_empty: parsed.waveL_empty,
    wave2_should_run: parsed.wave2_should_run,
    wave2_ran: parsed.wave2_ran,
    rescan_should_run: parsed.rescan_should_run,
    rescan_ran: parsed.rescan_ran,
    n_logged_u: parsed.n_logged_u,
  };
}


