/**
 * Portfolio Monte Carlo SSOT helpers — display only.
 * Never invent EV, stakes, VaR, or equity; never re-run MC in TS.
 */
import type { PortfolioSimV1 } from "@/types";
import { formatNokPlain } from "@/lib/utils";

export type FileEntryLike = {
  name: string;
  is_dir?: boolean;
  modified?: string | null;
  path?: string;
  size?: number;
};

function asNum(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isEmptyObject(raw: unknown): boolean {
  if (raw == null) return true;
  if (typeof raw !== "object") return true;
  return Object.keys(raw as object).length === 0;
}

/** Coerce snapshot.simulator JSON into PortfolioSimV1 or null if unusable. */
export function normalizePortfolioSim(
  raw: unknown
): PortfolioSimV1 | null {
  if (raw == null || isEmptyObject(raw)) return null;
  if (typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;

  // Accept any schema string; warn UI if not portfolio_sim_v1
  const ticketsRaw = Array.isArray(o.tickets) ? o.tickets : [];
  const tickets = ticketsRaw
    .filter((t) => t && typeof t === "object")
    .map((t) => {
      const r = t as Record<string, unknown>;
      return {
        match: r.match != null ? String(r.match) : "",
        selection: r.selection != null ? String(r.selection) : "",
        odds: asNum(r.odds) ?? undefined,
        stake: asNum(r.stake) ?? undefined,
        p_model: asNum(r.p_model) ?? undefined,
        cat: r.cat != null ? String(r.cat) : undefined,
        structure: r.structure != null ? String(r.structure) : undefined,
        expected_pl: asNum(r.expected_pl) ?? undefined,
        fair_odds: asNum(r.fair_odds),
      };
    });

  const bc =
    o.bankroll_context && typeof o.bankroll_context === "object"
      ? (o.bankroll_context as Record<string, unknown>)
      : {};
  const model =
    o.model && typeof o.model === "object"
      ? (o.model as Record<string, unknown>)
      : {};
  const simRaw =
    o.sim && typeof o.sim === "object" ? (o.sim as Record<string, unknown>) : null;
  const fanRaw =
    o.equity_fan && typeof o.equity_fan === "object"
      ? (o.equity_fan as Record<string, unknown>)
      : null;
  const histRaw =
    o.histogram && typeof o.histogram === "object"
      ? (o.histogram as Record<string, unknown>)
      : null;
  const corrRaw =
    o.correlation && typeof o.correlation === "object"
      ? (o.correlation as Record<string, unknown>)
      : null;

  const sim = simRaw
    ? {
        mean_pl: asNum(simRaw.mean_pl) ?? undefined,
        median_pl: asNum(simRaw.median_pl) ?? undefined,
        var_5pct: asNum(simRaw.var_5pct) ?? undefined,
        cvar_5pct: asNum(simRaw.cvar_5pct) ?? undefined,
        p_loss: asNum(simRaw.p_loss) ?? undefined,
        p_lose_all_stake: asNum(simRaw.p_lose_all_stake) ?? undefined,
        p_loss_gt_25pct_liquid: asNum(simRaw.p_loss_gt_25pct_liquid),
        p05_pl: asNum(simRaw.p05_pl) ?? undefined,
        p25_pl: asNum(simRaw.p25_pl) ?? undefined,
        p75_pl: asNum(simRaw.p75_pl) ?? undefined,
        p95_pl: asNum(simRaw.p95_pl) ?? undefined,
        min_pl: asNum(simRaw.min_pl) ?? undefined,
        max_pl: asNum(simRaw.max_pl) ?? undefined,
        n_wins_histogram: Array.isArray(simRaw.n_wins_histogram)
          ? (simRaw.n_wins_histogram as unknown[])
              .map((x) => asNum(x))
              .filter((x): x is number => x != null)
          : undefined,
      }
    : null;

  const equity_fan = fanRaw
    ? {
        p05: asNum(fanRaw.p05) ?? undefined,
        p25: asNum(fanRaw.p25) ?? undefined,
        p50: asNum(fanRaw.p50) ?? undefined,
        p75: asNum(fanRaw.p75) ?? undefined,
        p95: asNum(fanRaw.p95) ?? undefined,
        mean: asNum(fanRaw.mean) ?? undefined,
      }
    : null;

  // Unusable if no schema-ish content and no tickets/sim/summary
  const hasContent =
    Boolean(o.schema) ||
    tickets.length > 0 ||
    sim != null ||
    Boolean(o.summary_text) ||
    equity_fan != null;
  if (!hasContent) return null;

  return {
    schema: o.schema != null ? String(o.schema) : undefined,
    generated_at: o.generated_at != null ? String(o.generated_at) : undefined,
    advisory: o.advisory === false ? false : true,
    engine: o.engine != null ? String(o.engine) : undefined,
    n_trials: asNum(o.n_trials) ?? undefined,
    seed: asNum(o.seed) ?? undefined,
    bankroll_context: {
      equity_nok: asNum(bc.equity_nok),
      liquid_nok: asNum(bc.liquid_nok),
      open_pending_nok: asNum(bc.open_pending_nok),
      proposed_stake_sum: asNum(bc.proposed_stake_sum),
    },
    tickets,
    model: {
      sum_expected_pl: asNum(model.sum_expected_pl) ?? undefined,
      sum_stake: asNum(model.sum_stake) ?? undefined,
      portfolio_ev_on_stake: asNum(model.portfolio_ev_on_stake) ?? undefined,
    },
    sim,
    equity_fan,
    histogram: histRaw
      ? {
          bin_edges: Array.isArray(histRaw.bin_edges)
            ? (histRaw.bin_edges as unknown[])
                .map((x) => asNum(x))
                .filter((x): x is number => x != null)
            : undefined,
          counts: Array.isArray(histRaw.counts)
            ? (histRaw.counts as unknown[])
                .map((x) => asNum(x))
                .filter((x): x is number => x != null)
            : undefined,
        }
      : undefined,
    correlation: corrRaw
      ? {
          mode: corrRaw.mode != null ? String(corrRaw.mode) : undefined,
          same_match_multi:
            corrRaw.same_match_multi &&
            typeof corrRaw.same_match_multi === "object"
              ? (corrRaw.same_match_multi as Record<string, string[]>)
              : {},
          note: corrRaw.note != null ? String(corrRaw.note) : undefined,
        }
      : undefined,
    summary_text:
      o.summary_text != null ? String(o.summary_text) : undefined,
    summary_md: o.summary_md != null ? String(o.summary_md) : undefined,
  };
}

/** Signed NOK 2 dp for VaR / CVaR / P/L. */
export function formatVar(n: number | null | undefined): string {
  if (n == null || Number.isNaN(Number(n))) return "—";
  const v = Number(n);
  const sign = v > 0 ? "+" : "";
  return `${sign}${formatNokPlain(v)}`;
}

/** Fraction of stake → percent string (0.056 → "5.6%"). */
export function formatEvOnStake(frac: number | null | undefined): string {
  if (frac == null || Number.isNaN(Number(frac))) return "—";
  return `${(Number(frac) * 100).toFixed(1)}%`;
}

/**
 * E[eq] display from equity_fan.mean only — never invent equity + mean_pl.
 * Returns formatted NOK or null (caller shows "—").
 */
export function expectedEquityDisplay(
  sim: PortfolioSimV1 | null | undefined
): string | null {
  const mean = sim?.equity_fan?.mean;
  if (mean == null || Number.isNaN(Number(mean))) return null;
  return formatNokPlain(Number(mean));
}

export function formatPLoss(p: number | null | undefined): string {
  if (p == null || Number.isNaN(Number(p))) return "—";
  return `${(Number(p) * 100).toFixed(1)}%`;
}

export type SoftWarnFlag = {
  id: string;
  label: string;
  detail?: string;
};

/** Display-only soft warns — never block place-ack. */
export function softWarnFlags(
  sim: PortfolioSimV1 | null | undefined
): SoftWarnFlag[] {
  if (!sim?.sim) return [];
  const flags: SoftWarnFlag[] = [];
  const pLoss = sim.sim.p_loss;
  if (pLoss != null && pLoss >= 0.5) {
    flags.push({
      id: "high_p_loss",
      label: `P(loss) ${(pLoss * 100).toFixed(1)}%`,
      detail: "≥ 50% joint loss probability (advisory)",
    });
  }
  const stakeSum =
    sim.bankroll_context?.proposed_stake_sum ?? sim.model?.sum_stake ?? null;
  const var5 = sim.sim.var_5pct;
  if (
    var5 != null &&
    stakeSum != null &&
    stakeSum > 0 &&
    var5 <= -stakeSum
  ) {
    flags.push({
      id: "var_full_stake",
      label: "VaR ≈ full stake",
      detail: `VaR 5% ${formatVar(var5)} vs stake ${formatNokPlain(stakeSum)}`,
    });
  }
  const tail = sim.sim.p_loss_gt_25pct_liquid;
  if (tail != null && tail > 0) {
    flags.push({
      id: "tail_liquid",
      label: "Tail vs liquid",
      detail: `P(loss > 25% liquid) ${(tail * 100).toFixed(1)}%`,
    });
  }
  const multi = sim.correlation?.same_match_multi;
  if (multi && Object.keys(multi).length > 0) {
    flags.push({
      id: "same_match",
      label: "Same-match multi",
      detail: "Independent MC — correlation not modeled",
    });
  }
  return flags;
}

/** Stale when sim generated_at is older than proposed mtime by >1h. */
export function isStale(
  sim: PortfolioSimV1 | null | undefined,
  proposedMtime: string | null | undefined
): boolean {
  if (!sim?.generated_at || !proposedMtime) return false;
  const gen = Date.parse(sim.generated_at);
  const prop = Date.parse(proposedMtime);
  if (!Number.isFinite(gen) || !Number.isFinite(prop)) return false;
  // Stale if proposed seats are newer than sim by more than 1 hour
  return prop - gen > 60 * 60 * 1000;
}

/**
 * Newest mtime among outbox/portfolio_proposed*.json.
 * Excludes *demo* unless demoMode. Unstamped is peer only.
 */
export function resolveProposedTicketsPath(
  outbox: FileEntryLike[] | null | undefined,
  demoMode: boolean
): { relPath: string; modified: string | null; name: string } | null {
  if (!outbox?.length) return null;
  const candidates = outbox.filter((f) => {
    if (f.is_dir) return false;
    const n = (f.name || "").toLowerCase();
    if (!n.startsWith("portfolio_proposed") || !n.endsWith(".json")) {
      return false;
    }
    if (!demoMode && /demo/i.test(n)) return false;
    return true;
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const am = a.modified || "";
    const bm = b.modified || "";
    if (am !== bm) return bm.localeCompare(am);
    return (b.name || "").localeCompare(a.name || "");
  });
  const best = candidates[0];
  return {
    relPath: `outbox/${best.name}`,
    modified: best.modified ?? null,
    name: best.name,
  };
}

/** List candidates for optional dropdown (newest first). */
export function listProposedTicketsCandidates(
  outbox: FileEntryLike[] | null | undefined,
  demoMode: boolean
): Array<{ relPath: string; modified: string | null; name: string }> {
  if (!outbox?.length) return [];
  const candidates = outbox.filter((f) => {
    if (f.is_dir) return false;
    const n = (f.name || "").toLowerCase();
    if (!n.startsWith("portfolio_proposed") || !n.endsWith(".json")) {
      return false;
    }
    if (!demoMode && /demo/i.test(n)) return false;
    return true;
  });
  candidates.sort((a, b) => {
    const am = a.modified || "";
    const bm = b.modified || "";
    if (am !== bm) return bm.localeCompare(am);
    return (b.name || "").localeCompare(a.name || "");
  });
  return candidates.map((f) => ({
    relPath: `outbox/${f.name}`,
    modified: f.modified ?? null,
    name: f.name,
  }));
}

export function hasUsableSim(sim: PortfolioSimV1 | null | undefined): boolean {
  if (!sim) return false;
  if (sim.sim != null) return true;
  if ((sim.tickets?.length ?? 0) > 0) return true;
  if (sim.summary_text) return true;
  return false;
}
