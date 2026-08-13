/**
 * Analyze → Families — decision quality by family / sport / explore.
 * Display + forensic drill only; no bankroll mutation.
 */
import { useMemo, useState } from "react";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { EmptyState } from "@/components/layout/EmptyState";
import { MetricLabel } from "@/components/layout/MetricLabel";
import { useScopeBets, useScopeMetrics } from "@/hooks/use-tracker-data";
import {
  aggregateFamilyPerformance,
  familyPerformanceSummary,
  type FamilyDimension,
  type FamilyPerformanceRow,
} from "@/lib/familyPerformance";
import { breakdownBarOption } from "@/lib/charts";
import { cn, formatNokPlain, formatPct, isPending, plColor } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import type { BreakdownRow } from "@/types";
import { Layers } from "lucide-react";

type SortKey = "key" | "n" | "wl" | "stake" | "pl" | "wr" | "roi";

const DIM_LABELS: Record<FamilyDimension, string> = {
  family: "Family",
  sport: "Sport",
  explore: "Explore",
};

function rowToBreakdown(r: FamilyPerformanceRow): BreakdownRow {
  return {
    key: r.key,
    count: r.n,
    wins: r.wins,
    losses: r.losses,
    pl: r.pl,
    staked: r.stake,
    roi: r.roi,
    winRate: r.wr,
  };
}

/** @deprecated Use Analyze workspace — kept for router fallback */
export function Families() {
  return <FamiliesPanel />;
}

export function FamiliesPanel() {
  const bets = useScopeBets();
  const metrics = useScopeMetrics();
  const filterScope = useAppStore((s) => s.filterScope);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const setToast = useAppStore((s) => s.setToast);

  const [dimension, setDimension] = useState<FamilyDimension>("family");
  const [sortKey, setSortKey] = useState<SortKey>("n");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const openN = useMemo(
    () => bets.filter((b) => isPending(b.result)).length,
    [bets]
  );

  const rows = useMemo(
    () => aggregateFamilyPerformance(bets, dimension),
    [bets, dimension]
  );

  const summary = useMemo(() => familyPerformanceSummary(rows), [rows]);

  const sorted = useMemo(() => {
    const copy = [...rows];
    const dir = sortDir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      switch (sortKey) {
        case "key":
          return dir * a.key.localeCompare(b.key);
        case "n":
          return dir * (a.n - b.n);
        case "wl":
          return dir * (a.wins - b.wins || a.losses - b.losses);
        case "stake":
          return dir * (a.stake - b.stake);
        case "pl":
          return dir * (a.pl - b.pl);
        case "wr":
          return dir * (a.wr - b.wr);
        case "roi":
          return dir * (a.roi - b.roi);
        default:
          return 0;
      }
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const chartOpt = useMemo(() => {
    const br = sorted.map(rowToBreakdown);
    return breakdownBarOption(br, "pl");
  }, [sorted]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(k);
      setSortDir(k === "key" ? "asc" : "desc");
    }
  };

  const drillRow = (row: FamilyPerformanceRow) => {
    if (!row.betIds.length) {
      setToast("No tickets to drill for this row");
      return;
    }
    const dimLabel = DIM_LABELS[dimension];
    // Forensic grain is betIds-only: do not AND marketTypes/sports chips that
    // can disagree with resolveFamilyKey or stale prior filters (empty Ledger).
    drillForensic({
      dim: dimension === "family" ? "market_family" : dimension,
      value: row.key,
      label: `${dimLabel}: ${row.key}`,
      betIds: row.betIds,
      filterPatch: {
        marketTypes: [],
        sports: [],
        results: [],
        phases: [],
        grades: [],
        oddsBands: [],
        dateFrom: "",
        dateTo: "",
      },
    });
  };

  const scopeLabel = filterScope === "full" ? "Full book" : "Filtered";
  const sortMark = (k: SortKey) =>
    sortKey === k ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Scope: <strong className="text-foreground/80">{scopeLabel}</strong>
          {" · "}
          {summary.n} settled (Abandoned excluded)
          {" · "}
          {openN} open
          {" · "}
          click row → Ledger forensic
        </p>
        <div className="flex rounded-lg border border-white/15 bg-black/50 p-0.5 text-[11px] shadow-inner">
          {(["family", "sport", "explore"] as FamilyDimension[]).map((d) => (
            <button
              key={d}
              type="button"
              className={cn(
                "px-2.5 py-1 rounded-md font-semibold transition-colors",
                dimension === d
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-foreground/75 hover:text-foreground hover:bg-white/5"
              )}
              onClick={() => setDimension(d)}
            >
              {DIM_LABELS[d]}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          {
            label: (
              <MetricLabel
                label="P/L"
                tooltip="Settled P/L in scope by this dimension (Abandoned excluded)."
              />
            ),
            value: `${summary.pl >= 0 ? "+" : ""}${formatNokPlain(summary.pl)}`,
            tone: summary.pl >= 0 ? "profit" : "loss",
          },
          {
            label: (
              <MetricLabel
                label="ROI"
                tooltip="Settled P/L ÷ stake for the aggregated rows."
              />
            ),
            value: formatPct(summary.roi),
            tone: summary.roi >= 0 ? "profit" : "loss",
          },
          {
            label: (
              <MetricLabel
                label="WR"
                tooltip="Wins ÷ (wins + losses). Voids/refunds do not count in WR denominator."
              />
            ),
            value: `${(summary.wr * 100).toFixed(1)}%`,
            tone: "gold",
          },
          {
            label: (
              <MetricLabel
                label="n"
                tooltip="Settled ticket count (performance sample)."
              />
            ),
            value: String(summary.n),
            tone: "neutral",
          },
        ].map((m, i) => (
          <div
            key={i}
            className="glass rounded-xl px-3 py-2.5 holo-border relative overflow-hidden"
          >
            <div className="absolute top-0 left-[12%] right-[12%] h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />
            <div>{m.label}</div>
            <div
              className={cn(
                "mt-1 text-xl font-bold tabular-nums tracking-tight",
                m.tone === "profit" && "metric-glow-profit",
                m.tone === "loss" && "metric-glow-loss",
                m.tone === "gold" && "metric-glow-profit",
                m.tone === "neutral" && "text-foreground"
              )}
            >
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {summary.n === 0 ? (
        <EmptyState
          tone="neutral"
          icon={Layers}
          title="No settled tickets in scope"
          description="Switch to Full book or clear forensic filters. Abandoned tickets are excluded from family KPIs by default."
        />
      ) : (
        <>
          <div className="glass rounded-xl overflow-hidden holo-border">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-muted-foreground">
                    {(
                      [
                        ["key", "Key"],
                        ["n", "n"],
                        ["wl", "W–L"],
                        ["stake", "Stake"],
                        ["pl", "P/L"],
                        ["wr", "WR%"],
                        ["roi", "ROI%"],
                      ] as [SortKey, string][]
                    ).map(([k, label]) => (
                      <th
                        key={k}
                        className={cn(
                          "px-3 py-2 font-semibold cursor-pointer select-none hover:text-foreground",
                          k === "key" ? "text-left" : "text-right"
                        )}
                        onClick={() => toggleSort(k)}
                      >
                        {label}
                        {sortMark(k)}
                      </th>
                    ))}
                    <th className="px-3 py-2 font-semibold text-left">Tag</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((row) => (
                    <tr
                      key={row.key}
                      className="border-b border-white/[0.04] hover:bg-primary/10 cursor-pointer transition-colors"
                      onClick={() => drillRow(row)}
                      title="Drill to Ledger (forensic)"
                    >
                      <td className="px-3 py-2 font-medium text-foreground">
                        {row.key}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.n}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                        {row.wins}–{row.losses}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNokPlain(row.stake)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right tabular-nums font-semibold",
                          plColor(row.pl)
                        )}
                      >
                        {row.pl >= 0 ? "+" : ""}
                        {formatNokPlain(row.pl)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {(row.wr * 100).toFixed(1)}%
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right tabular-nums",
                          plColor(row.roi)
                        )}
                      >
                        {formatPct(row.roi)}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-muted-foreground">
                        {row.tag === "derived" ? "derived thin" : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ChartPanel
            title={`P/L by ${DIM_LABELS[dimension].toLowerCase()}`}
            subtitle="Click a table row to open forensic Ledger (chart is display-only)"
            option={chartOpt}
            height={Math.min(420, 80 + sorted.length * 28)}
          />
        </>
      )}

      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Family key: notes <span className="font-mono">cat=</span> first, else
        canonical map from market family, else Other. Explore: notes{" "}
        <span className="font-mono">explore=zero|thin</span>, else thin when
        family settled n&lt;3 (derived), else familiar. Scope settled n from
        metrics header: {metrics.settledCount}.
      </p>
    </div>
  );
}
