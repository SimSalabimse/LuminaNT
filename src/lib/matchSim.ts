/**
 * Match simulator SSOT helpers — display only.
 * Never invent λ, markets, corners, cards, or props in TS.
 */
import type { MatchSimMatch, MatchSimV2 } from "@/types";
import type { FileEntryLike } from "@/lib/portfolioSim";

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

/** Coerce snapshot.match_sim into MatchSimV2 or null. */
export function normalizeMatchSim(raw: unknown): MatchSimV2 | null {
  if (raw == null || isEmptyObject(raw)) return null;
  if (typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const matchesRaw = Array.isArray(o.matches) ? o.matches : [];
  const matches = matchesRaw
    .filter((m) => m && typeof m === "object")
    .map((m) => m as MatchSimMatch);

  return {
    ...(o as MatchSimV2),
    schema: o.schema != null ? String(o.schema) : undefined,
    generated_at: o.generated_at != null ? String(o.generated_at) : undefined,
    engine: o.engine != null ? String(o.engine) : undefined,
    n_trials: asNum(o.n_trials) ?? undefined,
    seed: asNum(o.seed) ?? undefined,
    n_matches: asNum(o.n_matches) ?? matches.length,
    n_ok: asNum(o.n_ok) ?? undefined,
    n_prior_only: asNum(o.n_prior_only) ?? undefined,
    summary_text: o.summary_text != null ? String(o.summary_text) : undefined,
    disclaimer: o.disclaimer != null ? String(o.disclaimer) : undefined,
    matches,
    portfolio:
      o.portfolio && typeof o.portfolio === "object"
        ? (o.portfolio as MatchSimV2["portfolio"])
        : null,
    portfolio_layer:
      o.portfolio_layer && typeof o.portfolio_layer === "object"
        ? (o.portfolio_layer as MatchSimV2["portfolio_layer"])
        : null,
  };
}

export function hasUsableMatchSim(ms: MatchSimV2 | null): boolean {
  if (!ms) return false;
  return (ms.matches?.length ?? 0) > 0;
}

export function dataQualityBadge(
  q: string | undefined
): { label: string; tone: "ok" | "warn" | "bad" | "muted" } {
  const v = (q || "").toLowerCase();
  if (v === "full") return { label: "full", tone: "ok" };
  if (v === "partial") return { label: "partial", tone: "warn" };
  if (v === "prior_only") return { label: "prior only", tone: "bad" };
  if (v === "none" || v === "error") return { label: v || "none", tone: "muted" };
  return { label: q || "—", tone: "muted" };
}

export function formatLambda(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toFixed(2);
}

export function formatProb(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

export function topScorelines(
  m: MatchSimMatch,
  k = 6
): Array<{ score: string; p: number }> {
  const tops =
    m.goals?.top_scorelines ?? m.top_scorelines ?? [];
  return tops
    .slice(0, k)
    .map((t) => ({
      score: String(t.score ?? "—"),
      p: Number(t.p ?? 0),
    }))
    .filter((t) => t.score !== "—");
}

/** Sparse matrix dict or grid → list of {hg, ag, p} for heat display. */
export function matrixCells(
  m: MatchSimMatch,
  maxGoals = 5
): Array<{ hg: number; ag: number; p: number }> {
  const goals = m.goals;
  if (!goals) return [];
  const dict = goals.scoreline_matrix;
  if (dict && !Array.isArray(dict) && typeof dict === "object") {
    const cells: Array<{ hg: number; ag: number; p: number }> = [];
    for (const [k, v] of Object.entries(dict)) {
      const [hs, as] = k.split("-");
      const hg = Number(hs);
      const ag = Number(as);
      const p = Number(v);
      if (
        Number.isFinite(hg) &&
        Number.isFinite(ag) &&
        Number.isFinite(p) &&
        hg <= maxGoals &&
        ag <= maxGoals
      ) {
        cells.push({ hg, ag, p });
      }
    }
    return cells;
  }
  const grid =
    goals.scoreline_matrix_grid ??
    (Array.isArray(m.scoreline_matrix) ? (m.scoreline_matrix as number[][]) : null);
  if (!grid) return [];
  const cells: Array<{ hg: number; ag: number; p: number }> = [];
  for (let i = 0; i <= maxGoals && i < grid.length; i++) {
    const row = grid[i];
    if (!Array.isArray(row)) continue;
    for (let j = 0; j <= maxGoals && j < row.length; j++) {
      const p = Number(row[j]);
      if (Number.isFinite(p) && p > 0) cells.push({ hg: i, ag: j, p });
    }
  }
  return cells;
}

export function nestedMarket(
  m: MatchSimMatch,
  group: string,
  key: string
): number | null {
  const g = m.goals?.markets?.[group];
  if (!g || typeof g !== "object") {
    // flat fallback
    const flat = m.markets || {};
    const map: Record<string, string> = {
      "1x2.home": "home_win",
      "1x2.draw": "draw",
      "1x2.away": "away_win",
      "btts.yes": "btts_yes",
      "btts.no": "btts_no",
      "ou_25.over": "over_2.5",
      "ou_25.under": "under_2.5",
    };
    const fk = map[`${group}.${key}`];
    return fk ? asNum(flat[fk]) : null;
  }
  return asNum((g as Record<string, unknown>)[key]);
}

/**
 * Newest outbox/match_sim_input*.json for re-run (prefer over portfolio_proposed).
 */
export function resolveMatchSimInputPath(
  outbox: FileEntryLike[] | null | undefined,
  demoMode: boolean
): { relPath: string; modified?: string | null } | null {
  if (!outbox?.length) return null;
  const candidates = outbox
    .filter((f) => {
      if (f.is_dir) return false;
      const n = (f.name || "").toLowerCase();
      if (demoMode === false && n.includes("demo")) return false;
      return (
        n.startsWith("match_sim_input") && n.endsWith(".json")
      );
    })
    .sort((a, b) => {
      const ta = a.modified ? Date.parse(a.modified) : 0;
      const tb = b.modified ? Date.parse(b.modified) : 0;
      return tb - ta;
    });
  if (!candidates.length) return null;
  const c = candidates[0];
  return { relPath: `outbox/${c.name}`, modified: c.modified };
}

export function secondaryLabel(
  block: unknown,
  kind: "corners" | "cards" | "props"
): string {
  if (block == null) return "not modelled";
  if (kind === "props" && Array.isArray(block) && block.length === 0)
    return "not modelled";
  return "sim";
}
