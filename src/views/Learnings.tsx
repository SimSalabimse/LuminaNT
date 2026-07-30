import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Info,
  Lightbulb,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { ControlSignalsPanel } from "@/components/learning/ControlSignalsPanel";
import { EmptyState } from "@/components/layout/EmptyState";
import { CollapsibleSection } from "@/components/layout/CollapsibleSection";
import { SmallNBadge } from "@/components/layout/SmallNBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import { betIdsForDim } from "@/lib/analytics";
import { multiplierTimelineOption } from "@/lib/charts";
import { scrubDebugText, humanizeTag } from "@/lib/presentation";
import { learningMarketDisplayLabel } from "@/lib/markets";
import type {
  Bet,
  LearningBucket,
  LearningHistoryPoint,
  LearningProposal,
} from "@/types";
import {
  cn,
  formatNokPlain,
  formatPct,
  plColor,
  resultBadgeClass,
  truncate,
} from "@/lib/utils";

const SMALL_N = 10;

/** Shared column widths so Sport / Market / Odds-band tables line up. */
const MULT_COLGROUP = (
  <colgroup>
    <col style={{ width: "34%" }} />
    <col style={{ width: "8%" }} />
    <col style={{ width: "12%" }} />
    <col style={{ width: "12%" }} />
    <col style={{ width: "12%" }} />
    <col style={{ width: "12%" }} />
    <col style={{ width: "10%" }} />
  </colgroup>
);

function statusClass(status?: string): string {
  const s = (status || "").toLowerCase();
  if (s === "strong" || s === "good")
    return "bg-profit/15 text-profit border-profit/30";
  if (s === "poor" || s === "blocked" || s === "weak")
    return "bg-loss/15 text-loss border-loss/30";
  if (s === "thin") return "bg-muted text-muted-foreground border-border";
  return "bg-pending/15 text-pending border-pending/30";
}

function statusLabel(status?: string, blocked?: boolean): {
  label: string;
  title?: string;
} {
  if (blocked) {
    return { label: "blocked", title: "Bucket blocked by learn rules" };
  }
  const raw = String(status || "—");
  const h = humanizeTag(raw);
  return { label: h.label, title: h.detail };
}

/** Thin-status legend for multiplier tables. */
function ThinLegend() {
  const thin = humanizeTag("thin");
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      <span className="uppercase tracking-wider text-[10px] font-medium">
        Status
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "text-[10px] border rounded px-1.5 py-0.5 cursor-help",
              statusClass("thin")
            )}
          >
            {thin.label}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs">
          {thin.detail || "Low sample — treat stake × / EV boost with caution"}
        </TooltipContent>
      </Tooltip>
      <span className="text-muted-foreground/80">
        · n &lt; {SMALL_N} shows low-sample chip; extreme ROI muted until n grows
      </span>
    </div>
  );
}

/** Flatten sports[s].markets → "sport|market_key" for charts / legacy paths. */
function flattenSportMarkets(
  sports: Record<string, LearningBucket> | undefined
): Record<string, LearningBucket> {
  const out: Record<string, LearningBucket> = {};
  if (!sports) return out;
  for (const [sport, sb] of Object.entries(sports)) {
    const mkts = sb?.markets;
    if (!mkts || typeof mkts !== "object") continue;
    for (const [mk, mb] of Object.entries(mkts)) {
      out[`${sport}|${mk}`] = mb as LearningBucket;
    }
  }
  return out;
}

/**
 * Per-sport accordion: sport-level mult header + nested market table.
 * Replaces the global "Market multipliers" mash.
 */
function SportMarketTree({
  sports,
  bets,
  onDrillSport,
  onDrillMarket,
}: {
  sports: Record<string, LearningBucket> | undefined;
  bets?: Bet[];
  onDrillSport?: (sport: string) => void;
  /** sport + market outcome key */
  onDrillMarket?: (sport: string, marketKey: string) => void;
}) {
  const sportEntries = useMemo(() => {
    if (!sports) return [];
    return Object.entries(sports)
      .map(([key, b]) => ({
        key,
        n: Number(b.n) || 0,
        roi: Number(b.roi_blended ?? b.roi) || 0,
        stake_mult: Number(b.stake_mult) || 1,
        ev_boost: Number(b.ev_boost) || 0,
        status: String(b.status || "—"),
        pl: Number(b.pl) || 0,
        markets: (b.markets || {}) as Record<string, LearningBucket>,
        blocked: Boolean(b.blocked),
      }))
      .sort((a, b) => b.n - a.n);
  }, [sports]);

  if (!sportEntries.length) {
    return (
      <div className="glass rounded-xl overflow-hidden holo-border">
        <div className="px-4 py-3 border-b border-border/60">
          <h3 className="text-sm font-semibold">By sport (markets nested)</h3>
        </div>
        <EmptyState
          compact
          title="No sports yet"
          description={
            <>
              Run learn / refresh after settlements to build per-sport market
              multipliers.
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="px-1">
        <h3 className="text-sm font-semibold text-slate-100">
          By sport — market multipliers
        </h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Market multipliers are <strong className="text-slate-300">per sport</strong>.
          A leaf stays ×1.00 until n ≥ {SMALL_N} for that sport + market type
          (no global Match result mash).
        </p>
      </div>
      {sportEntries.map((sp) => {
        const st = statusLabel(sp.status, sp.blocked);
        const marketRows = Object.entries(sp.markets)
          .map(([mk, b]) => ({
            key: mk,
            displayKey: learningMarketDisplayLabel(mk, bets),
            n: Number(b.n) || 0,
            roi: Number(b.roi_blended ?? b.roi) || 0,
            stake_mult: Number(b.stake_mult) || 1,
            ev_boost: Number(b.ev_boost) || 0,
            status: String(b.status || "—"),
            pl: Number(b.pl) || 0,
            blocked: Boolean(b.blocked),
          }))
          .sort((a, b) => b.n - a.n);
        return (
          <CollapsibleSection
            key={sp.key}
            title={sp.key}
            defaultOpen={sp.n >= SMALL_N || marketRows.length > 0}
            preview={
              <span className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-mono text-slate-400">n={sp.n}</span>
                <span className="font-mono text-slate-200">
                  ×{sp.stake_mult.toFixed(2)}
                </span>
                <span
                  className={cn(
                    "text-[10px] border rounded px-1.5 py-0.5",
                    statusClass(sp.status)
                  )}
                  title={st.title}
                >
                  {st.label}
                </span>
                {sp.n < SMALL_N && <SmallNBadge n={sp.n} threshold={SMALL_N} />}
                <span className="text-muted-foreground">
                  {marketRows.length} market type
                  {marketRows.length === 1 ? "" : "s"}
                </span>
              </span>
            }
            actions={
              onDrillSport ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => onDrillSport(sp.key)}
                >
                  Ledger
                </Button>
              ) : undefined
            }
          >
            {!marketRows.length ? (
              <EmptyState
                compact
                title="No market samples"
                description="No settled market types under this sport yet."
                className="py-4 border-0 bg-transparent"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  {MULT_COLGROUP}
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-200 border-b border-border/40">
                      <th className="text-left px-3 py-2">Market type</th>
                      <th className="text-right px-2 py-2">n</th>
                      <th className="text-right px-2 py-2">ROI</th>
                      <th className="text-right px-2 py-2">P/L</th>
                      <th className="text-right px-2 py-2">Stake ×</th>
                      <th className="text-right px-2 py-2">EV boost</th>
                      <th className="text-left px-2 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marketRows.map((r) => {
                      const ms = statusLabel(r.status, r.blocked);
                      return (
                        <tr
                          key={r.key}
                          className={cn(
                            "border-b border-border/30 hover:bg-primary/5",
                            onDrillMarket && "cursor-pointer"
                          )}
                          onClick={() => onDrillMarket?.(sp.key, r.key)}
                        >
                          <td className="px-3 py-2 font-medium text-slate-100">
                            {r.displayKey}
                            {r.n < SMALL_N && (
                              <span className="ml-1.5 inline-block align-middle">
                                <SmallNBadge n={r.n} threshold={SMALL_N} />
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-xs">
                            {r.n}
                          </td>
                          <td
                            className={cn(
                              "px-2 py-2 text-right font-mono text-xs",
                              r.roi >= 0 ? "text-profit" : "text-loss"
                            )}
                          >
                            {formatPct(r.roi)}
                          </td>
                          <td
                            className={cn(
                              "px-2 py-2 text-right font-mono text-xs",
                              plColor(r.pl)
                            )}
                          >
                            {formatNokPlain(r.pl)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-xs">
                            ×{r.stake_mult.toFixed(3)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-xs">
                            +{(r.ev_boost * 100).toFixed(1)}pp
                          </td>
                          <td className="px-2 py-2">
                            <span
                              className={cn(
                                "text-[10px] border rounded px-1.5 py-0.5",
                                statusClass(r.status)
                              )}
                              title={ms.title}
                            >
                              {ms.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        );
      })}
    </div>
  );
}

function MultTable({
  title,
  data,
  dim = "sport",
  bets,
  onDrill,
}: {
  title: string;
  data: Record<string, LearningBucket> | undefined;
  /** Which multiplier dimension — markets get human labels (no "(empty)"). */
  dim?: "sport" | "market" | "band";
  /** Ledger rows used to resolve blank market_type keys. */
  bets?: Bet[];
  /** Open ledger for this bucket (sport / market_family / odds_band) */
  onDrill?: (key: string) => void;
}) {
  const rows = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([key, b]) => {
        const displayKey =
          dim === "market"
            ? learningMarketDisplayLabel(key, bets)
            : key && key !== "(empty)"
              ? key
              : dim === "sport"
                ? "Unspecified sport"
                : dim === "band"
                  ? "Unspecified band"
                  : learningMarketDisplayLabel(key, bets);
        return {
          key,
          displayKey,
          n: Number(b.n) || 0,
          roi: Number(b.roi_blended ?? b.roi) || 0,
          stake_mult: Number(b.stake_mult) || 1,
          ev_boost: Number(b.ev_boost) || 0,
          status: String(b.status || "—"),
          pl: Number(b.pl) || 0,
          winrate: Number(b.winrate) || 0,
          blocked: Boolean(b.blocked),
        };
      })
      .sort((a, b) => b.n - a.n);
  }, [data, dim, bets]);

  if (!rows.length) {
    return (
      <div className="glass rounded-xl overflow-hidden holo-border">
        <div className="px-4 py-3 border-b border-border/60">
          <h3 className="text-sm font-semibold">{title}</h3>
        </div>
        <EmptyState
          compact
          title={`No ${title.toLowerCase()} yet`}
          description={
            <>
              Run learn after settlements, or settle more bets in this bucket.
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="glass rounded-xl overflow-hidden holo-border">
      <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <div className="flex items-center gap-2">
          {onDrill && (
            <span className="text-[10px] text-muted-foreground">
              click row → Ledger
            </span>
          )}
          <Badge variant="secondary">{rows.length}</Badge>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed text-sm">
          {MULT_COLGROUP}
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/40">
              <th className="text-left px-3 py-2 font-medium">Name</th>
              <th className="text-right px-2 py-2 font-medium">n</th>
              <th className="text-right px-2 py-2 font-medium">ROI</th>
              <th className="text-right px-2 py-2 font-medium">P/L</th>
              <th className="text-right px-2 py-2 font-medium">Stake ×</th>
              <th className="text-right px-2 py-2 font-medium">EV boost</th>
              <th className="text-left px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const small = r.n < SMALL_N;
              const st = statusLabel(r.status, r.blocked);
              return (
                <tr
                  key={r.key}
                  className={cn(
                    "border-b border-border/30 hover:bg-primary/5",
                    onDrill && "cursor-pointer"
                  )}
                  onClick={() => onDrill?.(r.key)}
                >
                  <td className="px-3 py-2 font-medium min-w-0">
                    <span className="inline-flex items-center gap-1.5 flex-wrap min-w-0 max-w-full">
                      <span className="truncate" title={r.displayKey !== r.key ? `${r.displayKey} (${r.key})` : r.displayKey}>
                        {r.displayKey}
                      </span>
                      <SmallNBadge n={r.n} threshold={SMALL_N} />
                    </span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums font-mono text-xs">
                    {r.n}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right tabular-nums font-mono text-xs",
                      small
                        ? "text-muted-foreground/70"
                        : plColor(r.roi)
                    )}
                    title={
                      small
                        ? `n=${r.n} · ROI not decision-grade until n ≥ ${SMALL_N}`
                        : undefined
                    }
                  >
                    {formatPct(r.roi)}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right tabular-nums font-mono text-xs",
                      small
                        ? "text-muted-foreground/70"
                        : plColor(r.pl)
                    )}
                  >
                    {r.pl >= 0 ? "+" : ""}
                    {formatNokPlain(r.pl)}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right tabular-nums font-mono text-xs font-semibold",
                      small
                        ? "text-muted-foreground"
                        : r.stake_mult >= 1
                          ? "text-profit"
                          : "text-loss"
                    )}
                  >
                    ×{r.stake_mult.toFixed(3)}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right tabular-nums font-mono text-xs",
                      small
                        ? "text-muted-foreground/70"
                        : plColor(r.ev_boost)
                    )}
                  >
                    {(r.ev_boost * 100).toFixed(1)}pp
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "text-[10px] border rounded px-1.5 py-0.5",
                        statusClass(r.blocked ? "blocked" : r.status)
                      )}
                      title={st.title}
                    >
                      {st.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Learning summary best/worst entries may be strings or { name, n, roi_blended, ... } */
function sportLabel(entry: unknown): string {
  if (entry == null) return "—";
  if (typeof entry === "string" || typeof entry === "number") {
    return scrubDebugText(String(entry));
  }
  if (typeof entry === "object") {
    const o = entry as Record<string, unknown>;
    const name =
      o.name != null
        ? String(o.name)
        : o.sport != null
          ? String(o.sport)
          : "";
    if (!name) return "—";
    const roi =
      typeof o.roi_blended === "number"
        ? o.roi_blended
        : Number(o.roi_blended);
    if (Number.isFinite(roi)) {
      const pct = `${roi >= 0 ? "+" : ""}${(roi * 100).toFixed(0)}%`;
      const n = o.n != null ? ` n=${o.n}` : "";
      return scrubDebugText(`${name} ${pct}${n}`);
    }
    return scrubDebugText(name);
  }
  return "—";
}

function lessonText(lesson: unknown): { level: string; text: string } {
  if (typeof lesson === "string") {
    const m =
      lesson.match(/^\*\*\[(\w+)\]\*\*\s*(.*)$/i) ||
      lesson.match(/^\[(\w+)\]\s*(.*)$/i);
    if (m) {
      return {
        level: m[1].toLowerCase(),
        text: scrubDebugText(m[2] || ""),
      };
    }
    return { level: "info", text: scrubDebugText(lesson) };
  }
  if (lesson && typeof lesson === "object") {
    const o = lesson as Record<string, unknown>;
    const level = String(o.level || o.severity || "info").toLowerCase();
    const title = o.title != null ? String(o.title) : "";
    const detail = o.detail != null ? String(o.detail) : "";
    const text =
      title && detail
        ? `${title}: ${detail}`
        : title ||
          detail ||
          (o.text != null ? String(o.text) : "") ||
          (o.message != null ? String(o.message) : "") ||
          (o.lesson != null ? String(o.lesson) : "") ||
          "";
    return {
      level,
      text: scrubDebugText(text || "—"),
    };
  }
  return { level: "info", text: scrubDebugText(String(lesson ?? "")) };
}

function formatMoveLine(m: unknown): string {
  if (typeof m === "string") return scrubDebugText(m);
  if (m && typeof m === "object") {
    const o = m as Record<string, unknown>;
    const kind = o.kind != null ? String(o.kind) : "";
    const name = o.name != null ? String(o.name) : "";
    const summary =
      o.summary != null
        ? String(o.summary)
        : o.detail != null
          ? String(o.detail)
          : "";
    if (summary) return scrubDebugText(summary);
    const from = o.stake_from ?? o.from;
    const to = o.stake_to ?? o.to;
    const bits = [kind, name].filter(Boolean);
    if (from != null && to != null) {
      bits.push(`×${Number(from).toFixed(3)}→×${Number(to).toFixed(3)}`);
    }
    if (bits.length) return scrubDebugText(bits.join(" · "));
  }
  return "—";
}

/**
 * Build chart series from learning_history snapshots.
 * Forward-fills stake_mult so lines stay continuous when a bucket is missing
 * from intermediate snapshots (common after thin settles / era gaps).
 */
function buildMultHistory(
  history: LearningHistoryPoint[],
  dim: "sports" | "markets" | "bands" | "sport_markets",
  topKeys: string[]
) {
  const last: Record<string, number> = {};
  for (const k of topKeys) last[k] = 1; // default neutral mult until first observation
  return history.map((h) => {
    // v2: sport_markets path keys; legacy: markets
    const bag = (
      dim === "markets"
        ? h.sport_markets || h.markets
        : dim === "sport_markets"
          ? h.sport_markets || h.markets
          : h[dim as "sports" | "bands"]
    ) as Record<string, LearningBucket> | undefined;
    const values: Record<string, number> = {};
    for (const k of topKeys) {
      const m = bag?.[k]?.stake_mult;
      if (m != null && Number.isFinite(Number(m))) {
        last[k] = Number(m);
      }
      values[k] = last[k];
    }
    return { ts: String(h.ts || ""), values };
  });
}

/** True when all series sit at ~1.00 (baseline / no learning applied). */
function isFlatBaseline(
  series: { values: Record<string, number> }[],
  keys: string[]
): boolean {
  if (!series.length || !keys.length) return false;
  for (const h of series) {
    for (const k of keys) {
      const v = h.values[k];
      if (v == null || !Number.isFinite(v)) continue;
      if (Math.abs(v - 1) >= 0.005) return false;
    }
  }
  return true;
}

type MultDelta = {
  dim: "sport" | "market" | "band";
  key: string;
  from: number;
  to: number;
  delta: number;
  evFrom: number;
  evTo: number;
  deltaEv: number;
  nFrom?: number;
  nTo?: number;
  summary?: string;
  statusFrom?: string;
  statusTo?: string;
  source: "engine" | "history";
};

const DIM_META: Record<
  MultDelta["dim"],
  {
    title: string;
    empty: string;
    historyKey: "sports" | "markets" | "bands" | "sport_markets";
  }
> = {
  sport: {
    title: "Sport changes",
    empty: "No sport multiplier moves — held steady.",
    historyKey: "sports",
  },
  market: {
    title: "Sport × market changes",
    empty: "No sport×market multiplier moves — held steady.",
    historyKey: "sport_markets",
  },
  band: {
    title: "Odds band changes",
    empty: "No odds-band multiplier moves — held steady.",
    historyKey: "bands",
  },
};

function normalizeMoveKind(kind: unknown): MultDelta["dim"] | null {
  const k = String(kind || "").toLowerCase();
  if (k === "sport" || k === "sports") return "sport";
  if (
    k === "market" ||
    k === "markets" ||
    k === "sport_market" ||
    k === "sport_markets"
  )
    return "market";
  if (
    k === "band" ||
    k === "bands" ||
    k === "odds_band" ||
    k === "odds band"
  )
    return "band";
  return null;
}

/** Engine multiplier_moves from learning.json (sport / market / band). */
function movesFromEngine(moves: Array<Record<string, unknown>>): MultDelta[] {
  const out: MultDelta[] = [];
  for (const m of moves) {
    const dim = normalizeMoveKind(m.kind ?? m.dim);
    if (!dim) continue;
    const name =
      m.name != null
        ? String(m.name)
        : m.key != null
          ? String(m.key)
          : "";
    if (!name) continue;
    const from = Number(m.stake_from ?? 1);
    const to = Number(m.stake_to ?? 1);
    const evFrom = Number(m.ev_from ?? 0);
    const evTo = Number(m.ev_to ?? 0);
    out.push({
      dim,
      key: name,
      from: Number.isFinite(from) ? from : 1,
      to: Number.isFinite(to) ? to : 1,
      delta: Number(m.delta_stake ?? to - from) || 0,
      evFrom: Number.isFinite(evFrom) ? evFrom : 0,
      evTo: Number.isFinite(evTo) ? evTo : 0,
      deltaEv: Number(m.delta_ev ?? evTo - evFrom) || 0,
      nFrom: m.n_from != null ? Number(m.n_from) : undefined,
      nTo: m.n_to != null ? Number(m.n_to) : undefined,
      summary:
        m.summary != null ? scrubDebugText(String(m.summary)) : undefined,
      statusFrom: m.status_from != null ? String(m.status_from) : undefined,
      statusTo: m.status_to != null ? String(m.status_to) : undefined,
      source: "engine",
    });
  }
  return out;
}

/** Diff stake_mult / EV between last two learning_history snapshots (fallback). */
function computeMultDeltas(history: LearningHistoryPoint[]): MultDelta[] {
  if (history.length < 2) return [];
  const prev = history[history.length - 2];
  const curr = history[history.length - 1];
  const out: MultDelta[] = [];
  const map: Array<
    [
      "sport" | "market" | "band",
      "sports" | "markets" | "bands" | "sport_markets",
    ]
  > = [
    ["sport", "sports"],
    ["market", "sport_markets"],
    ["band", "bands"],
  ];
  for (const [dim, histKey] of map) {
    const a = (
      histKey === "sport_markets"
        ? prev.sport_markets || prev.markets
        : prev[histKey as "sports" | "bands"]
    ) as Record<string, LearningBucket>;
    const b = (
      histKey === "sport_markets"
        ? curr.sport_markets || curr.markets
        : curr[histKey as "sports" | "bands"]
    ) as Record<string, LearningBucket>;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      const from = Number(a[key]?.stake_mult ?? 1);
      const to = Number(b[key]?.stake_mult ?? 1);
      const evFrom = Number(a[key]?.ev_boost ?? 0);
      const evTo = Number(b[key]?.ev_boost ?? 0);
      const nFrom = Number(a[key]?.n ?? 0);
      const nTo = Number(b[key]?.n ?? 0);
      const stFrom = String(a[key]?.status || "");
      const stTo = String(b[key]?.status || "");
      const stakeChanged = Math.abs(to - from) >= 0.0005;
      const evChanged = Math.abs(evTo - evFrom) >= 0.0005;
      const nChanged = nFrom !== nTo;
      const stChanged = stFrom !== stTo && (stFrom || stTo);
      if (!stakeChanged && !evChanged && !nChanged && !stChanged) continue;
      const bits: string[] = [];
      if (nChanged) bits.push(`n ${nFrom}→${nTo}`);
      if (stakeChanged)
        bits.push(`stake ×${from.toFixed(3)}→×${to.toFixed(3)}`);
      if (evChanged)
        bits.push(
          `EV ${(evFrom * 100).toFixed(1)}→${(evTo * 100).toFixed(1)}pp`
        );
      if (stChanged)
        bits.push(`status ${stFrom || "—"}→${stTo || "—"}`);
      out.push({
        dim,
        key,
        from,
        to,
        delta: to - from,
        evFrom,
        evTo,
        deltaEv: evTo - evFrom,
        nFrom,
        nTo,
        summary: bits.join(" · "),
        statusFrom: stFrom || undefined,
        statusTo: stTo || undefined,
        source: "history",
      });
    }
  }
  return out.sort(
    (x, y) =>
      Math.abs(y.delta) +
      Math.abs(y.deltaEv) * 10 -
      (Math.abs(x.delta) + Math.abs(x.deltaEv) * 10)
  );
}

function ChangeSection({
  title,
  empty,
  rows,
  onDrill,
}: {
  title: string;
  empty: string;
  rows: MultDelta[];
  onDrill?: (dim: MultDelta["dim"], key: string) => void;
}) {
  return (
    <div className="glass rounded-xl overflow-hidden holo-border">
      <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Stake × · EV boost · sample n — click row → Ledger
          </p>
        </div>
        <Badge variant="secondary">{rows.length}</Badge>
      </div>
      {!rows.length ? (
        <EmptyState
          compact
          tone="ok"
          icon={CheckCircle2}
          title="Held steady"
          description={empty}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wide text-slate-200 border-b border-border/40">
                <th className="text-left px-3 py-2 font-semibold">Bucket</th>
                <th className="text-right px-2 py-2 font-semibold">n</th>
                <th className="text-right px-2 py-2 font-semibold">Stake ×</th>
                <th className="text-right px-2 py-2 font-semibold">Δ ×</th>
                <th className="text-right px-2 py-2 font-semibold">EV boost</th>
                <th className="text-right px-2 py-2 font-semibold">Δ EV</th>
                <th className="text-left px-3 py-2 font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr
                  key={`${d.dim}-${d.key}-${d.source}`}
                  className={cn(
                    "border-b border-border/30 hover:bg-primary/5",
                    onDrill && "cursor-pointer"
                  )}
                  onClick={() => onDrill?.(d.dim, d.key)}
                >
                  <td className="px-3 py-2 font-medium text-slate-100">
                    {d.key}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-xs text-slate-300">
                    {d.nFrom != null || d.nTo != null
                      ? `${d.nFrom ?? "—"}→${d.nTo ?? "—"}`
                      : "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-xs text-slate-100">
                    ×{d.from.toFixed(3)}→×{d.to.toFixed(3)}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right font-mono text-xs font-semibold",
                      d.delta >= 0 ? "text-profit" : "text-loss"
                    )}
                  >
                    {d.delta >= 0 ? "+" : ""}
                    {d.delta.toFixed(3)}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-xs text-slate-100">
                    {(d.evFrom * 100).toFixed(1)}→{(d.evTo * 100).toFixed(1)}pp
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right font-mono text-xs font-semibold",
                      d.deltaEv >= 0 ? "text-profit" : "text-loss"
                    )}
                  >
                    {d.deltaEv >= 0 ? "+" : ""}
                    {(d.deltaEv * 100).toFixed(1)}pp
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground max-w-[280px]">
                    {d.summary ? scrubDebugText(d.summary) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MultChanges({
  history,
  moves,
  onDrill,
}: {
  history: LearningHistoryPoint[];
  moves: Array<Record<string, unknown>>;
  onDrill?: (dim: MultDelta["dim"], key: string) => void;
}) {
  const grouped = useMemo(() => {
    const engine = movesFromEngine(moves);
    // Prefer engine moves (includes n/status); fill gaps from history per dim
    const byDim: Record<MultDelta["dim"], MultDelta[]> = {
      sport: [],
      market: [],
      band: [],
    };
    for (const d of engine) byDim[d.dim].push(d);

    const hist = computeMultDeltas(history);
    for (const d of hist) {
      const existing = new Set(byDim[d.dim].map((x) => x.key));
      if (!existing.has(d.key)) byDim[d.dim].push(d);
    }

    for (const dim of Object.keys(byDim) as MultDelta["dim"][]) {
      byDim[dim].sort(
        (a, b) =>
          Math.abs(b.delta) +
          Math.abs(b.deltaEv) * 10 +
          Math.abs((b.nTo ?? 0) - (b.nFrom ?? 0)) * 0.01 -
          (Math.abs(a.delta) +
            Math.abs(a.deltaEv) * 10 +
            Math.abs((a.nTo ?? 0) - (a.nFrom ?? 0)) * 0.01)
      );
    }
    return byDim;
  }, [history, moves]);

  const total =
    grouped.sport.length + grouped.market.length + grouped.band.length;

  // When nothing moved, show one global empty only (no wall of per-dim empties).
  if (total === 0) {
    if (history.length < 2) {
      return (
        <EmptyState
          compact
          icon={Info}
          title="Need a learn pass"
          description={
            <>
              Run <code className="text-primary">python run_nt.py learn</code>{" "}
              after settlements to compare multiplier changes.
            </>
          }
        />
      );
    }
    return (
      <EmptyState
        compact
        tone="ok"
        icon={CheckCircle2}
        title="Multipliers held steady"
        description={
          <>
            No stake × / EV / sample changes between the last two snapshots (
            {String(history[history.length - 2]?.ts || "").slice(0, 19)} →{" "}
            {String(history[history.length - 1]?.ts || "").slice(0, 19)}).
            Stability is expected when results confirm prior weights.
          </>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {(["sport", "market", "band"] as const)
        .filter((dim) => grouped[dim].length > 0)
        .map((dim) => (
          <ChangeSection
            key={dim}
            title={DIM_META[dim].title}
            empty={DIM_META[dim].empty}
            rows={grouped[dim]}
            onDrill={onDrill}
          />
        ))}
    </div>
  );
}

export function Learnings() {
  return <LearningsPanel />;
}

/** Learnings body — also embedded in Research workspace */
function LearningProposalsPanel({
  proposals,
  narrative,
  onAct,
  busy,
}: {
  proposals: LearningProposal[];
  narrative?: string[];
  onAct: (id: string, action: "accept" | "reject") => void;
  busy?: boolean;
}) {
  const pending = proposals.filter((p) => p.status === "pending");
  if (!pending.length && !(narrative && narrative.length)) return null;
  return (
    <div className="glass rounded-xl p-4 holo-border border-cyan-500/20 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-cyan-100">
            Learning proposals
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            From post-settlement analysis · short / medium / long layers ·
            accept or reject
          </p>
        </div>
        <Badge variant="outline" className="border-cyan-500/40 text-cyan-200">
          {pending.length} pending
        </Badge>
      </div>
      {narrative && narrative.length > 0 && (
        <ul className="text-[11px] text-muted-foreground space-y-1">
          {narrative.slice(0, 4).map((n, i) => (
            <li key={i}>· {scrubDebugText(n)}</li>
          ))}
        </ul>
      )}
      <div className="space-y-2">
        {pending.map((p) => (
          <div
            key={p.id}
            className="rounded-lg border border-white/[0.06] bg-black/25 p-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium">
                <span className="text-muted-foreground uppercase text-[10px] mr-2">
                  {p.kind}
                </span>
                {scrubDebugText(p.name)}
              </div>
              <div className="text-xs font-mono text-muted-foreground mt-0.5">
                stake ×{Number(p.current?.stake_mult ?? 1).toFixed(3)} → ×
                {Number(p.proposed?.stake_mult ?? 1).toFixed(3)}
                {" · "}
                EV {(Number(p.current?.ev_boost ?? 0) * 100).toFixed(1)}→
                {(Number(p.proposed?.ev_boost ?? 0) * 100).toFixed(1)}pp
              </div>
              {p.layers && (
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  layers S/M/L{" "}
                  {(Number(p.layers.short_roi) * 100).toFixed(0)}/
                  {(Number(p.layers.medium_roi) * 100).toFixed(0)}/
                  {(Number(p.layers.long_roi) * 100).toFixed(0)}% · conf{" "}
                  {Number(p.layers.confidence ?? 0).toFixed(2)}
                </div>
              )}
              {p.reason && (
                <div className="text-[11px] text-muted-foreground mt-1">
                  {scrubDebugText(p.reason)}
                </div>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                size="sm"
                className="h-7"
                disabled={busy}
                onClick={() => onAct(p.id, "accept")}
              >
                Accept
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7"
                disabled={busy}
                onClick={() => onAct(p.id, "reject")}
              >
                Reject
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BestWorstCard({
  title,
  entries,
  variant,
  blockedCount,
}: {
  title: string;
  entries: Array<string | Record<string, unknown>> | undefined;
  variant: "best" | "worst";
  blockedCount?: number;
}) {
  const list = entries || [];
  const nBlocked = Number(blockedCount) || 0;
  /** Engine can report n_blocked_sports without naming them in worst_sports. */
  const blockedOnlyEmpty =
    variant === "worst" && list.length === 0 && nBlocked > 0;

  return (
    <div className="metric-card">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      {list.length === 0 ? (
        <div className="mt-2">
          {blockedOnlyEmpty ? (
            <div className="space-y-2">
              <EmptyState
                compact
                tone="warn"
                icon={TrendingDown}
                title={`${nBlocked} sport${nBlocked === 1 ? "" : "s"} blocked`}
                description="Blocked count from learn rules — no named worst sports on this snapshot."
                className="py-4 px-2 border-0 bg-transparent"
              />
              <Badge className="bg-loss/15 text-loss border-0">
                {nBlocked} blocked
              </Badge>
            </div>
          ) : (
            <EmptyState
              compact
              tone={variant === "best" ? "neutral" : "ok"}
              icon={variant === "best" ? TrendingUp : CheckCircle2}
              title={
                variant === "best"
                  ? "No standout sports yet"
                  : "Nothing blocked"
              }
              description={
                variant === "best"
                  ? "Best sports appear once learn has enough settled sample."
                  : "No worst / blocked sports on this era — process clean."
              }
              className="py-4 px-2 border-0 bg-transparent"
            />
          )}
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1">
          {list.map((s, i) => {
            const label = sportLabel(s);
            return (
              <Badge
                key={`${variant}-${label}-${i}`}
                className={
                  variant === "best"
                    ? "bg-profit/15 text-profit border-0"
                    : "bg-loss/15 text-loss border-0"
                }
              >
                {variant === "best" ? (
                  <TrendingUp className="h-3 w-3 mr-0.5" />
                ) : (
                  <TrendingDown className="h-3 w-3 mr-0.5" />
                )}
                {label}
              </Badge>
            );
          })}
          {nBlocked > 0 ? (
            <span className="text-xs text-muted-foreground ml-1">
              ({nBlocked} blocked)
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

function configPreview(snap: Record<string, unknown> | undefined): string {
  if (!snap || !Object.keys(snap).length) return "";
  const keys = Object.keys(snap).slice(0, 6);
  const bits = keys.map((k) => {
    const v = snap[k];
    if (v == null) return k;
    if (typeof v === "object") return k;
    return `${k}=${String(v)}`;
  });
  const more = Object.keys(snap).length > keys.length ? "…" : "";
  return scrubDebugText(bits.join(" · ") + more);
}

function buildLessonDraft(
  lessons: Array<{ level: string; text: string }>
): string {
  const lines = [
    "# Learning proposal draft",
    "",
    "Generated from current lessons (clipboard only — not emitted to engine).",
    "",
  ];
  for (const l of lessons) {
    lines.push(`- [${l.level.toUpperCase()}] ${l.text}`);
  }
  lines.push("");
  lines.push("Review, edit, then apply via learn accept/reject if appropriate.");
  return lines.join("\n");
}

export function LearningsPanel() {
  const snapshot = useDataStore((s) => s.snapshot);
  const bets = useDataStore((s) => s.bets);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const runNt = useDataStore((s) => s.runNt);
  const refresh = useDataStore((s) => s.refresh);
  const demo = useAppStore((s) => s.settings.demoMode);
  const setToast = useAppStore((s) => s.setToast);
  const [histDim, setHistDim] = useState<"sports" | "markets" | "bands">(
    "sports"
  );
  const [propBusy, setPropBusy] = useState(false);

  const learning = snapshot?.learning;
  const history = snapshot?.learning_history || [];
  const edges = snapshot?.edges || [];
  const summary = learning?.summary;
  const propPayload = snapshot?.learning_proposals;
  const proposals = (propPayload?.proposals || []) as LearningProposal[];
  const lastNarrative = (propPayload?.last_narrative || []) as string[];

  const drillDim = (
    dim: "sport" | "market" | "band" | "market_family" | "odds_band",
    key: string
  ) => {
    // sport_market paths: "football|Match result (HUB)"
    if (dim === "market" && key.includes("|")) {
      const [sport, ...rest] = key.split("|");
      const mkey = rest.join("|");
      drillSportMarket(sport, mkey);
      return;
    }
    const analyticsDim =
      dim === "market" || dim === "market_family"
        ? "market_family"
        : dim === "band" || dim === "odds_band"
          ? "odds_band"
          : "sport";
    const ids = betIdsForDim(bets, analyticsDim, key);
    const filterPatch: Record<string, string[]> = {};
    if (analyticsDim === "sport") filterPatch.sports = [key];
    if (analyticsDim === "odds_band") filterPatch.oddsBands = [key];
    if (analyticsDim === "market_family") filterPatch.marketTypes = [key];
    const pretty =
      analyticsDim === "market_family"
        ? learningMarketDisplayLabel(key, bets)
        : key && key !== "(empty)"
          ? key
          : analyticsDim === "sport"
            ? "Unspecified sport"
            : "Unspecified band";
    drillForensic({
      dim: analyticsDim,
      value: key,
      label: `${analyticsDim === "sport" ? "Sport" : analyticsDim === "odds_band" ? "Band" : "Market"}: ${pretty}`,
      betIds: ids,
      filterPatch,
    });
  };

  const drillSportMarket = (sport: string, marketKey: string) => {
    const ids = bets
      .filter((b) => {
        const sp = (b.sport || "").toLowerCase();
        if (sp !== sport.toLowerCase()) return false;
        const mt = (b.market_type || "").trim();
        return mt === marketKey || mt.includes(marketKey);
      })
      .map((b) => String(b.bet_id || b.id || ""))
      .filter(Boolean);
    drillForensic({
      dim: "market_family",
      value: marketKey,
      label: `${sport} · ${learningMarketDisplayLabel(marketKey, bets)}`,
      betIds: ids,
      filterPatch: {
        sports: [sport],
        marketTypes: [marketKey],
      },
    });
  };

  const drillBetId = (betId: string | undefined | null, label?: string) => {
    if (!betId) return;
    drillForensic({
      dim: "bet",
      value: String(betId),
      label: label || `Bet ${betId}`,
      betIds: [String(betId)],
    });
  };

  const topKeys = useMemo(() => {
    if (histDim === "markets") {
      const bag = flattenSportMarkets(learning?.sports);
      // Prefer latest history sport_markets if present
      const histBag = history.length
        ? ((history[history.length - 1].sport_markets ||
            history[history.length - 1].markets) as
            | Record<string, LearningBucket>
            | undefined)
        : undefined;
      const use = histBag && Object.keys(histBag).length ? histBag : bag;
      return Object.entries(use)
        .map(([k, v]) => ({ k, n: Number(v.n) || 0 }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 8)
        .map((x) => x.k);
    }
    const bag =
      histDim === "sports" ? learning?.sports : learning?.bands;
    if (!bag) return [] as string[];
    return Object.entries(bag)
      .map(([k, v]) => ({ k, n: Number(v.n) || 0 }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .map((x) => x.k);
  }, [learning, histDim, history]);

  const multSeries = useMemo(
    () => buildMultHistory(history, histDim, topKeys),
    [history, histDim, topKeys]
  );

  const flatBaseline = useMemo(
    () => isFlatBaseline(multSeries, topKeys),
    [multSeries, topKeys]
  );

  const timeline = useMemo(
    () => multiplierTimelineOption(multSeries, topKeys),
    [multSeries, topKeys]
  );

  const moves = Array.isArray(learning?.multiplier_moves)
    ? learning!.multiplier_moves!
    : [];
  const lessons = Array.isArray(learning?.lessons) ? learning!.lessons! : [];
  const recent = Array.isArray(learning?.recent_settlements)
    ? learning!.recent_settlements!
    : [];

  const parsedLessons = useMemo(
    () => lessons.map((l) => lessonText(l)),
    [lessons]
  );

  const lessonCounts = useMemo(() => {
    let warn = 0;
    let info = 0;
    let good = 0;
    let bad = 0;
    for (const l of parsedLessons) {
      if (l.level === "warn" || l.level === "warning") warn += 1;
      else if (l.level === "good") good += 1;
      else if (l.level === "bad" || l.level === "error") bad += 1;
      else info += 1;
    }
    return { warn, info, good, bad, total: parsedLessons.length };
  }, [parsedLessons]);

  const recentSummary = useMemo(() => {
    let net = 0;
    let withPl = 0;
    for (const r of recent) {
      const row = r as Record<string, unknown>;
      if (row.pl != null && Number.isFinite(Number(row.pl))) {
        net += Number(row.pl);
        withPl += 1;
      }
    }
    return { count: recent.length, net, withPl };
  }, [recent]);

  const edgeTotals = useMemo(() => {
    let net = 0;
    let withPl = 0;
    for (const e of edges) {
      if (e.p_l != null && Number.isFinite(Number(e.p_l))) {
        net += Number(e.p_l);
        withPl += 1;
      }
    }
    return { count: edges.length, net, withPl };
  }, [edges]);

  const scrubbedSummaryMd = useMemo(() => {
    const raw = snapshot?.edges_summary_md || "";
    if (!raw.trim()) return "";
    return scrubDebugText(raw);
  }, [snapshot?.edges_summary_md]);

  const cfgSnap = learning?.config_snapshot as
    | Record<string, unknown>
    | undefined;
  const cfgPreview = configPreview(cfgSnap);
  const cfgHasKeys = !!(cfgSnap && Object.keys(cfgSnap).length > 0);

  const eraRoi = Number(summary?.era_roi);
  const eraPl = Number(summary?.era_pl);

  const onProposal = async (id: string, action: "accept" | "reject") => {
    if (demo) return;
    setPropBusy(true);
    try {
      await runNt(["learn", action === "accept" ? "--accept" : "--reject", id]);
      setToast(action === "accept" ? "Proposal applied" : "Proposal rejected");
      await refresh({ runNtRefresh: false });
    } finally {
      setPropBusy(false);
    }
  };

  const copyLessonDraft = async () => {
    const draft = buildLessonDraft(parsedLessons);
    try {
      await navigator.clipboard.writeText(draft);
      setToast("Draft proposal copied to clipboard");
    } catch {
      setToast("Could not copy — select and copy manually");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            Sport / market / band multipliers · layered ROIs · click rows for
            forensic Ledger
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={demo}
            onClick={() => runNt(["learn"])}
            title="python run_nt.py learn"
          >
            Recompute learn
          </Button>
        </div>
      </div>

      <ControlSignalsPanel />

      <LearningProposalsPanel
        proposals={proposals}
        narrative={lastNarrative}
        onAct={onProposal}
        busy={propBusy || demo}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="metric-card">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Settled sample
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {summary?.n_settled ?? "—"}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Updated{" "}
            {learning?.updated_at?.slice(0, 19).replace("T", " ") || "—"}
          </div>
        </div>
        <div className="metric-card">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Era ROI
          </div>
          <div
            className={cn(
              "mt-1 text-2xl font-semibold tabular-nums",
              plColor(eraRoi || 0)
            )}
          >
            {Number.isFinite(eraRoi) ? formatPct(eraRoi) : "—"}
          </div>
          <div className={cn("text-xs mt-1", plColor(eraPl || 0))}>
            P/L{" "}
            {Number.isFinite(eraPl)
              ? `${eraPl >= 0 ? "+" : ""}${formatNokPlain(eraPl)}`
              : "—"}{" "}
            NOK
          </div>
        </div>
        <BestWorstCard
          title="Best sports"
          entries={summary?.best_sports}
          variant="best"
        />
        <BestWorstCard
          title="Worst / blocked"
          entries={summary?.worst_sports}
          variant="worst"
          blockedCount={
            summary?.n_blocked_sports
              ? Number(summary.n_blocked_sports)
              : undefined
          }
        />
      </div>

      <Tabs defaultValue="multipliers" className="space-y-3">
        <TabsList>
          <TabsTrigger value="multipliers">Multipliers</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="lessons">Lessons</TabsTrigger>
          <TabsTrigger value="outcomes">Outcomes feed</TabsTrigger>
          <TabsTrigger value="summary">Summary MD</TabsTrigger>
        </TabsList>

        <TabsContent value="multipliers" className="space-y-3">
          <ThinLegend />
          {moves.length > 0 && (
            <div className="glass rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-2">
                Recent multiplier moves
              </h3>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {moves.map((m, i) => (
                  <li key={i} className="text-xs">
                    {formatMoveLine(m)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <SportMarketTree
            sports={learning?.sports}
            bets={bets}
            onDrillSport={(key) => drillDim("sport", key)}
            onDrillMarket={(sport, mkey) => drillSportMarket(sport, mkey)}
          />
          <MultTable
            title="Odds band multipliers (global)"
            dim="band"
            data={learning?.bands}
            onDrill={(key) => drillDim("band", key)}
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["sports", "Sports"],
                ["markets", "Sport × market"],
                ["bands", "Bands"],
              ] as const
            ).map(([d, label]) => (
              <Button
                key={d}
                size="sm"
                variant={histDim === d ? "default" : "outline"}
                onClick={() => setHistDim(d)}
              >
                {label}
              </Button>
            ))}
            <span className="text-xs text-muted-foreground self-center ml-2">
              {history.length} snapshots
            </span>
          </div>
          <ChartPanel
            title={`Stake × over time (${histDim === "markets" ? "sport × market" : histDim})`}
            subtitle={
              flatBaseline
                ? "All series at ×1.00 baseline — no stake scaling applied yet (intentional until learn moves weights)"
                : "Top buckets by sample size · scroll/pinch to zoom dates"
            }
            option={timeline}
            height={360}
            empty={!history.length || !topKeys.length}
            emptyTitle="No multiplier history yet"
            emptyDescription="Run learn after settlements to build stake × timelines."
          />
          {flatBaseline && history.length > 0 && topKeys.length > 0 && (
            <p className="text-[11px] text-muted-foreground px-1">
              Flat at ×1.00 is the neutral baseline — not a chart error. Moves
              appear after learn adjusts sport / sport×market / band weights.
            </p>
          )}
          {recent.length > 0 && (
            <div className="glass rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-semibold">
                  Recent settlements feeding the loop
                </h3>
                <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                  <span>
                    {recentSummary.count} settlement
                    {recentSummary.count === 1 ? "" : "s"}
                  </span>
                  {recentSummary.withPl > 0 && (
                    <span className={cn("tabular-nums", plColor(recentSummary.net))}>
                      net P/L {recentSummary.net >= 0 ? "+" : ""}
                      {formatNokPlain(recentSummary.net)} NOK
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {recent.map((r, i) => {
                  const row = r as Record<string, unknown>;
                  const bid = row.bet_id != null ? String(row.bet_id) : "";
                  const noteRaw = String(row.note ?? row.detail ?? "");
                  const note = noteRaw ? scrubDebugText(noteRaw) : "";
                  return (
                    <button
                      key={i}
                      type="button"
                      className={cn(
                        "w-full text-left text-xs border border-border/50 rounded-lg px-3 py-2 bg-muted/20",
                        bid && "hover:bg-primary/10 cursor-pointer"
                      )}
                      onClick={() =>
                        bid && drillBetId(bid, String(row.match || bid))
                      }
                      disabled={!bid}
                    >
                      <span className="font-mono text-muted-foreground">
                        {String(row.date || row.ts || "")}
                      </span>{" "}
                      <span
                        className={cn(
                          "border rounded px-1 text-[10px]",
                          resultBadgeClass(String(row.result || ""))
                        )}
                      >
                        {String(row.result || "")}
                      </span>{" "}
                      {String(row.match || "")} / {String(row.selection || "")}
                      {row.pl != null && (
                        <span
                          className={cn(
                            "ml-1 tabular-nums",
                            plColor(Number(row.pl))
                          )}
                        >
                          P/L {Number(row.pl) >= 0 ? "+" : ""}
                          {formatNokPlain(Number(row.pl))}
                        </span>
                      )}
                      {note && (
                        <div className="text-muted-foreground mt-0.5">
                          {truncate(note, 160)}
                        </div>
                      )}
                      {bid && (
                        <div className="text-[10px] text-primary/80 mt-0.5">
                          Open Case File
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="lessons" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <Badge variant="secondary">{lessonCounts.total} lessons</Badge>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <span className="text-[10px] border rounded px-1.5 py-0.5 bg-pending/15 text-pending border-pending/30">
                  WARN
                </span>
                {lessonCounts.warn}
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <span className="text-[10px] border rounded px-1.5 py-0.5 bg-primary/10 text-primary border-primary/30">
                  INFO
                </span>
                {lessonCounts.info}
              </span>
              {lessonCounts.good > 0 && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <span className="text-[10px] border rounded px-1.5 py-0.5 bg-profit/15 text-profit border-profit/30">
                    GOOD
                  </span>
                  {lessonCounts.good}
                </span>
              )}
              {lessonCounts.bad > 0 && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <span className="text-[10px] border rounded px-1.5 py-0.5 bg-loss/15 text-loss border-loss/30">
                    BAD
                  </span>
                  {lessonCounts.bad}
                </span>
              )}
            </div>
            {parsedLessons.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => void copyLessonDraft()}
                title="Copy a draft proposal to clipboard (does not emit to engine)"
              >
                <Copy className="h-3.5 w-3.5 mr-1" />
                Copy draft proposal
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            WARN = review weights / process · INFO = context. Clipboard draft
            only — no engine emit.
          </p>
          {parsedLessons.length === 0 && (
            <EmptyState
              compact
              icon={Lightbulb}
              title="No lessons yet"
              description="Lessons appear after learn runs with enough settled sample."
            />
          )}
          {parsedLessons.map((l, i) => (
            <div
              key={i}
              className={cn(
                "glass rounded-xl px-4 py-3 text-sm flex gap-3",
                l.level === "good" && "border-profit/20",
                (l.level === "warn" || l.level === "warning") &&
                  "border-pending/30",
                (l.level === "bad" || l.level === "error") && "border-loss/30"
              )}
            >
              <Lightbulb
                className={cn(
                  "h-4 w-4 shrink-0 mt-0.5",
                  l.level === "good" && "text-profit",
                  (l.level === "warn" || l.level === "warning") &&
                    "text-pending",
                  (l.level === "bad" || l.level === "error") && "text-loss",
                  l.level === "info" && "text-primary"
                )}
              />
              <div>
                <Badge
                  variant="secondary"
                  className="text-[10px] mb-1 uppercase"
                >
                  {l.level === "warning" ? "warn" : l.level}
                </Badge>
                <p className="leading-relaxed">{l.text}</p>
              </div>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="changes" className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Sport, market, and odds-band multiplier moves from the last learn
            pass (engine moves), with history-snapshot diffs as fallback. Steady
            / no moves is intentional when weights hold.
          </p>
          <MultChanges
            history={history}
            moves={moves.filter(
              (m): m is Record<string, unknown> => !!m && typeof m === "object"
            )}
            onDrill={(dim, key) => drillDim(dim, key)}
          />
        </TabsContent>

        <TabsContent value="outcomes" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Settlement feed · click a row → forensic Ledger
            </p>
            <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
              <span>
                {edgeTotals.count} row{edgeTotals.count === 1 ? "" : "s"}
              </span>
              {edgeTotals.withPl > 0 && (
                <span className={cn("tabular-nums", plColor(edgeTotals.net))}>
                  net P/L {edgeTotals.net >= 0 ? "+" : ""}
                  {formatNokPlain(edgeTotals.net)} NOK
                </span>
              )}
            </div>
          </div>
          <div className="glass rounded-xl overflow-hidden max-h-[520px] overflow-y-auto divide-y divide-border/40">
            {edges.length === 0 && (
              <EmptyState
                compact
                title="No outcomes yet"
                description="This feed fills as settlements run through the learning loop."
              />
            )}
            {[...edges].reverse().map((e, i) => (
              <button
                key={i}
                type="button"
                className="w-full text-left px-4 py-3 text-sm hover:bg-primary/5 transition-colors"
                onClick={() =>
                  drillBetId(
                    e.bet_id != null ? String(e.bet_id) : null,
                    e.match || String(e.bet_id || "edge")
                  )
                }
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{e.match || "—"}</span>
                  <div className="flex items-center gap-2">
                    {e.result && (
                      <span
                        className={cn(
                          "text-[10px] border rounded px-1.5",
                          resultBadgeClass(String(e.result))
                        )}
                      >
                        {String(e.result)}
                      </span>
                    )}
                    {e.p_l != null && (
                      <span
                        className={cn(
                          "tabular-nums text-xs font-medium",
                          plColor(Number(e.p_l))
                        )}
                      >
                        {Number(e.p_l) >= 0 ? "+" : ""}
                        {formatNokPlain(Number(e.p_l))}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {e.selection} · @{e.odds} · {e.odds_band || "—"} · grade{" "}
                  {e.grade || "—"} · phase {e.phase || "—"}
                </div>
                {e.note && (
                  <p className="text-xs mt-1">
                    {truncate(scrubDebugText(String(e.note)), 220)}
                  </p>
                )}
                <div className="text-[10px] text-primary/80 mt-1">
                  {e.ts ? String(e.ts).slice(0, 19) : ""}
                  {e.bet_id ? " · open Ledger" : ""}
                </div>
              </button>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="summary">
          <div className="glass rounded-xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Edges summary</h3>
              {edgeTotals.count > 0 && (
                <span className="text-xs text-muted-foreground">
                  {edgeTotals.count} lessons
                  {edgeTotals.withPl > 0 && (
                    <>
                      {" · "}
                      <span className={cn("tabular-nums", plColor(edgeTotals.net))}>
                        net {edgeTotals.net >= 0 ? "+" : ""}
                        {formatNokPlain(edgeTotals.net)} NOK
                      </span>
                    </>
                  )}
                </span>
              )}
            </div>
            {!scrubbedSummaryMd ? (
              <EmptyState
                compact
                title="Summary not generated yet"
                description="Appears after learn / refresh when edges_summary is written."
              />
            ) : (
              <pre className="text-xs whitespace-pre-wrap text-muted-foreground max-h-[520px] overflow-y-auto font-sans leading-relaxed">
                {scrubbedSummaryMd}
              </pre>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {cfgHasKeys && (
        <CollapsibleSection
          title="Learning config snapshot"
          preview={cfgPreview || `${Object.keys(cfgSnap!).length} keys`}
          defaultOpen={false}
        >
          <pre className="text-xs font-mono whitespace-pre-wrap text-muted-foreground max-h-64 overflow-y-auto">
            {JSON.stringify(cfgSnap, null, 2)}
          </pre>
        </CollapsibleSection>
      )}
    </div>
  );
}
