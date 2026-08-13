import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/stores/data-store";
import { useScopeBets, useScopeMetrics } from "@/hooks/use-tracker-data";
import {
  equityCurve,
  dailyPl,
  breakdownBy,
  histogram,
  calendarHeatmap,
  rollingWinRate,
  rollingRoi,
  betIdsForDim,
  betCalendarDay,
  periodWindows,
  computeMetrics,
  missingSettlementTimestamp,
  type EquityDateMode,
} from "@/lib/analytics";
import {
  equityChartOption,
  dailyPlChartOption,
  breakdownBarOption,
  pieOption,
  histogramOption,
  trendLineOption,
  calendarHeatOption,
  chartColors,
  afterRollingReady,
  ROLLING_MIN_N,
} from "@/lib/charts";
import { marketFamilyLabel } from "@/lib/markets";
import { resolveFamilyKey } from "@/lib/familyPerformance";
import {
  downloadJson,
  downloadText,
  formatNokPlain,
  formatPct,
  plColor,
  cn,
  isSettled,
} from "@/lib/utils";
import { FileDown } from "lucide-react";
import type { Bet } from "@/types";
import { MetricLabel } from "@/components/layout/MetricLabel";
import { CollapsibleSection } from "@/components/layout/CollapsibleSection";
import { EmptyState } from "@/components/layout/EmptyState";
import { useAppStore } from "@/stores/app-store";

type BreakdownKey =
  | "phase"
  | "sport"
  | "market_family"
  | "odds_band"
  | "research_grade"
  | "result"
  | "source";

function dimKey(b: Bet, dim: BreakdownKey): string {
  if (dim === "market_family") {
    // Prefer notes cat= / selection inference (ExactSets, HUB, …) — not raw Other
    return resolveFamilyKey(b);
  }
  const v = b[dim as keyof Bet];
  return String(v ?? "").trim() || "(empty)";
}

const DIM_LABELS: Record<BreakdownKey, string> = {
  phase: "Phase",
  sport: "Sport",
  market_family: "Market family",
  odds_band: "Odds band",
  research_grade: "Research grade",
  result: "Result",
  source: "Source",
};

const ROLLING_WINDOW = 20;

/** @deprecated Use Analyze workspace — kept for router fallback */
export function Performance() {
  return <PerformancePanel />;
}

/** Performance analytics body (embedded in Analyze workspace) */
export function PerformancePanel() {
  /** Full book / Filtered toggle — same source of truth as Desk */
  const bets = useScopeBets();
  const allBets = useDataStore((s) => s.bets);
  const snapshot = useDataStore((s) => s.snapshot);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const metrics = useScopeMetrics();
  const filterScope = useAppStore((s) => s.filterScope);
  const [dim, setDim] = useState<BreakdownKey>("sport");
  const [showCompare, setShowCompare] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [dateMode, setDateMode] = useState<EquityDateMode>("settlement");

  const baseline = Number(snapshot?.bankroll?.baseline_nok) || 500;
  const dateModeLabel =
    dateMode === "settlement"
      ? "settlement day (Europe/Oslo) — kill-switch coherent"
      : "match kickoff date on ticket";

  const drill = (dimName: string, value: string, prettyLabel?: string) => {
    if (
      !value ||
      value === "(empty)" ||
      value.startsWith("Other (+") ||
      value.startsWith("Rest (+")
    ) {
      return;
    }
    // Grain from full ledger so drill is complete even when viewing a slice.
    // Date dim respects day-axis mode (settlement vs match) so bar/calendar
    // clicks match the chart bucket that was clicked.
    const ids = betIdsForDim(allBets, dimName, value, { dateMode });
    const label = prettyLabel || `${dimName}: ${value}`;
    const filterPatch: Record<string, string[]> = {};
    if (dimName === "sport") filterPatch.sports = [value];
    if (dimName === "phase") filterPatch.phases = [value];
    if (dimName === "odds_band") filterPatch.oddsBands = [value];
    if (dimName === "research_grade") filterPatch.grades = [value];
    if (dimName === "market_family") filterPatch.marketTypes = [value];
    if (dimName === "result") filterPatch.results = [value];
    if (dimName === "date") {
      const settlement = dateMode === "settlement";
      drillForensic({
        dim: dimName,
        value,
        label: settlement
          ? `Settlement day ${value}`
          : `Match date ${value}`,
        betIds: ids,
        // dateFrom/dateTo filter match kickoff `b.date` only — do not apply
        // them for settlement-day grain (betIds are the source of truth).
        // Clear any prior match-date range so it cannot exclude settlement grain.
        filterPatch: settlement
          ? { dateFrom: "", dateTo: "" }
          : { dateFrom: value, dateTo: value },
      });
      return;
    }
    drillForensic({
      dim: dimName,
      value,
      label,
      betIds: ids,
      filterPatch,
    });
  };

  const clickDim = (params: unknown) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = params as any;
    const name = p?.name as string | undefined;
    if (!name) return;
    drill(dim, name, `${DIM_LABELS[dim]}: ${name}`);
  };

  const charts = useMemo(() => {
    const settled = bets.filter((b) => isSettled(b.result));
    const byDim = breakdownBy(settled, (b) => dimKey(b, dim));
    const byDimLabeled =
      dim === "market_family"
        ? byDim.map((r) => ({ ...r, key: marketFamilyLabel(r.key) }))
        : byDim;

    const eq = equityCurve(bets, baseline, dateMode);
    const wrPts = afterRollingReady(
      rollingWinRate(bets, ROLLING_WINDOW, dateMode),
      ROLLING_WINDOW
    );
    const roiPts = afterRollingReady(
      rollingRoi(bets, ROLLING_WINDOW, dateMode),
      ROLLING_WINDOW
    );
    const calCells = calendarHeatmap(bets, dateMode);

    return {
      equity: equityChartOption(eq, {
        baseline,
        dateModeLabel,
        showDdBand: true,
      }),
      daily: dailyPlChartOption(dailyPl(bets, dateMode)),
      dimPl: breakdownBarOption(byDimLabeled, "pl"),
      dimCount: pieOption(byDimLabeled, "", true),
      oddsHist: histogramOption(
        histogram(
          settled.map((b) => b.decimal_odds),
          10
        ),
        chartColors.violet
      ),
      stakeHist: histogramOption(
        histogram(
          settled.map((b) => b.stake_nok),
          8
        ),
        chartColors.cyan
      ),
      plHist: histogramOption(
        histogram(
          settled.map((b) => b.p_l_nok),
          12
        ),
        chartColors.accent
      ),
      // WR: solid gold; ROI: dashed indigo — visually distinct side-by-side
      wr: trendLineOption(
        wrPts.map((p) => ({
          date: p.date,
          value: p.winRate,
        })),
        `Win rate (${ROLLING_WINDOW})`,
        true,
        {
          color: chartColors.profit,
          lineType: "solid",
          areaColor: "rgba(201,162,39,0.22)",
        }
      ),
      roi: trendLineOption(
        roiPts.map((p) => ({
          date: p.date,
          value: p.roi,
        })),
        `ROI (${ROLLING_WINDOW})`,
        true,
        {
          color: chartColors.violet,
          lineType: "dashed",
          area: true,
          areaColor: "rgba(139,149,255,0.20)",
        }
      ),
      cal: calendarHeatOption(calCells),
      calEmpty: calCells.length === 0,
      sport: breakdownBarOption(breakdownBy(settled, "sport"), "pl"),
      phase: breakdownBarOption(breakdownBy(settled, "phase"), "roi"),
      grade: breakdownBarOption(breakdownBy(settled, "research_grade"), "pl"),
      market: breakdownBarOption(
        breakdownBy(settled, (b) => resolveFamilyKey(b)).map((r) => ({
          ...r,
          key: marketFamilyLabel(r.key),
        })),
        "pl"
      ),
      highOdds: breakdownBarOption(
        breakdownBy(settled, (b) =>
          b.decimal_odds > 2.5 ? "odds > 2.5" : "odds ≤ 2.5"
        ),
        "pl"
      ),
    };
  }, [bets, baseline, dim, dateMode, dateModeLabel]);

  /**
   * Period compare — same scoped set + day axis as equity/daily charts.
   * Windows use Europe/Oslo calendar “today” (see periodWindows).
   * N = settled tickets in window (Pending/ConfirmedPlaced not wins).
   */
  const compare = useMemo(() => {
    if (!showCompare) return null;
    const w = periodWindows(14);
    const inWin = (b: Bet, from: string, to: string) => {
      const d = betCalendarDay(b, dateMode);
      return !!d && d >= from && d <= to;
    };
    const a = bets.filter((b) => inWin(b, w.aFrom, w.aTo));
    const b = bets.filter((b) => inWin(b, w.bFrom, w.bTo));
    const ma = computeMetrics(a, baseline);
    const mb = computeMetrics(b, baseline);
    const aSettled = a.filter((x) => isSettled(x.result));
    const bSettled = b.filter((x) => isSettled(x.result));
    const usedMatchFallback = [...aSettled, ...bSettled].some((x) =>
      missingSettlementTimestamp(x)
    );
    return {
      w,
      ma,
      mb,
      aN: aSettled.length,
      bN: bSettled.length,
      usedMatchFallback,
      dateMode,
    };
  }, [showCompare, bets, baseline, dateMode]);

  const exportReport = () => {
    const report = {
      generated_at: new Date().toISOString(),
      metrics,
      bankroll: snapshot?.bankroll,
      phase: snapshot?.phase,
      risk: snapshot?.risk,
      filters_active: allBets.length !== bets.length,
      scope_bet_count: bets.length,
      bet_count: bets.length,
      breakdowns: {
        phase: breakdownBy(bets, "phase"),
        sport: breakdownBy(bets, "sport"),
        market_family: breakdownBy(bets, (b) => resolveFamilyKey(b)),
        odds_band: breakdownBy(bets, "odds_band"),
        research_grade: breakdownBy(bets, "research_grade"),
      },
    };
    downloadJson(
      `luminant_report_${new Date().toISOString().slice(0, 10)}.json`,
      report
    );
    downloadText(
      `luminant_summary_${new Date().toISOString().slice(0, 10)}.md`,
      `# LuminaNT Performance Report\n\n` +
        `- Equity: ${metrics.equity.toFixed(2)} NOK\n` +
        `- P/L: ${metrics.totalPl.toFixed(2)} NOK\n` +
        `- Win rate (settled, all finished): ${(metrics.winRate * 100).toFixed(1)}%\n` +
        `- ROI: ${(metrics.roi * 100).toFixed(1)}%\n` +
        `- Settled: ${metrics.settledCount} · Pending: ${metrics.pendingCount}\n`
    );
  };

  const dims: BreakdownKey[] = [
    "phase",
    "sport",
    "odds_band",
    "research_grade",
    "market_family",
    "result",
    "source",
  ];

  const wrDisplay = `${(metrics.winRate * 100).toFixed(1)}%`;
  const scopeNote =
    filterScope === "full" ? "Full book" : "Filtered scope";

  return (
    <div className="space-y-4">
      {/* Actions + period compare control */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          KPIs from <strong className="text-foreground/80">{scopeNote}</strong>
          {" · "}
          {metrics.settledCount} settled · {metrics.pendingCount} open
          {" · "}
          click bars, slices, or calendar days → forensic Ledger
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={showCompare ? "default" : "outline"}
            onClick={() => setShowCompare((v) => !v)}
          >
            Period compare (14d)
          </Button>
          <Button size="sm" variant="outline" onClick={exportReport}>
            <FileDown className="h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* KPI strip — same useScopeMetrics as Analyze header */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          {
            label: (
              <MetricLabel
                label="Total P/L"
                tooltip="Sum of settled ticket P/L in the current scope (open tickets excluded)."
              />
            ),
            value: `${metrics.totalPl >= 0 ? "+" : ""}${formatNokPlain(metrics.totalPl)}`,
            tone: metrics.totalPl >= 0 ? "profit" : "loss",
            hint: `${metrics.settledCount} settled`,
          },
          {
            label: (
              <MetricLabel
                label="ROI"
                tooltip="Settled P/L ÷ settled stake. Open risk is not included."
              />
            ),
            value: `${metrics.roi >= 0 ? "+" : ""}${(metrics.roi * 100).toFixed(1)}%`,
            tone: metrics.roi >= 0 ? "profit" : "loss",
            hint: `Stake ${formatNokPlain(metrics.totalStaked)}`,
          },
          {
            label: (
              <MetricLabel
                label="Win rate (settled)"
                tooltip="Wins ÷ all finished tickets in scope (same as computeMetrics: win/loss/void/refund/push). Open risk excluded. Note: rolling WR uses W/L only."
              />
            ),
            value: wrDisplay,
            tone: "gold",
            hint: `${metrics.wins}W · ${metrics.losses}L of ${metrics.settledCount} settled · ${metrics.pendingCount} open`,
          },
          {
            label: (
              <MetricLabel
                label="Settled"
                tooltip="Finished tickets in scope. Header ticket count includes open risk; this card is settled only."
              />
            ),
            value: String(metrics.settledCount),
            tone: "neutral",
            hint: `${metrics.pendingCount} still open`,
          },
        ].map((m, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            className="glass rounded-xl px-3 py-2.5 holo-border relative overflow-hidden"
          >
            <div className="absolute top-0 left-[12%] right-[12%] h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />
            {/* MetricLabel already applies section-label — no outer double class */}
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
            {"hint" in m && m.hint && (
              <div className="mt-1 text-[10px] text-muted-foreground">{m.hint}</div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Period compare — clearly visible when enabled */}
      {compare && (
        <div className="panel-tight holo-border space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span>
              Day axis:{" "}
              <strong className="text-foreground/80">
                {compare.dateMode === "settlement"
                  ? "settlement (Europe/Oslo)"
                  : "match kickoff"}
              </strong>
            </span>
            {compare.usedMatchFallback && compare.dateMode === "settlement" && (
              <span className="text-pending">
                · settlement time missing on some tickets — using match date
              </span>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <div className="section-label mb-1.5">
              Last 14d ({compare.w.aFrom} → {compare.w.aTo}) · settled n=
              {compare.aN}
            </div>
            <div className="flex flex-wrap gap-4 text-[13px]">
              <span className={cn("font-semibold tabular-nums", plColor(compare.ma.totalPl))}>
                P/L {formatNokPlain(compare.ma.totalPl)}
              </span>
              <span className="tabular-nums text-foreground/90">
                ROI {formatPct(compare.ma.roi)}
              </span>
              <span className="tabular-nums text-foreground/90">
                WR {(compare.ma.winRate * 100).toFixed(1)}%
              </span>
            </div>
          </div>
          <div>
            <div className="section-label mb-1.5">
              Prior 14d ({compare.w.bFrom} → {compare.w.bTo}) · settled n=
              {compare.bN}
            </div>
            <div className="flex flex-wrap gap-4 text-[13px]">
              <span className={cn("font-semibold tabular-nums", plColor(compare.mb.totalPl))}>
                P/L {formatNokPlain(compare.mb.totalPl)}
              </span>
              <span className="tabular-nums text-foreground/90">
                ROI {formatPct(compare.mb.roi)}
              </span>
              <span className="tabular-nums text-foreground/90">
                WR {(compare.mb.winRate * 100).toFixed(1)}%
              </span>
            </div>
            <div className="text-[12px] text-muted-foreground mt-2">
              Δ P/L {formatNokPlain(compare.ma.totalPl - compare.mb.totalPl)} · Δ ROI{" "}
              {formatPct(compare.ma.roi - compare.mb.roi)}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* Primary: Equity + Daily P/L */}
      <section className="page-section">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="page-section-title !mb-0">Equity &amp; daily flow</div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
              Day axis
            </span>
            <div className="flex rounded-lg border border-white/15 bg-black/50 p-0.5 text-[11px] shadow-inner">
              <button
                type="button"
                className={cn(
                  "px-2.5 py-1 rounded-md font-semibold transition-colors",
                  dateMode === "settlement"
                    ? "bg-primary text-primary-foreground shadow"
                    : "text-foreground/75 hover:text-foreground hover:bg-white/5"
                )}
                onClick={() => setDateMode("settlement")}
                title="Default — same “today” as risk kill-switch (Europe/Oslo)"
              >
                Settlement (Oslo)
              </button>
              <button
                type="button"
                className={cn(
                  "px-2.5 py-1 rounded-md font-semibold transition-colors",
                  dateMode === "match"
                    ? "bg-primary text-primary-foreground shadow"
                    : "text-foreground/75 hover:text-foreground hover:bg-white/5"
                )}
                onClick={() => setDateMode("match")}
                title="Kickoff calendar date on the bet ticket"
              >
                Match date
              </button>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mb-3">
          Default <strong className="text-foreground/80">settlement day</strong>{" "}
          uses <code className="text-[10px]">updated_at → Europe/Oslo</code> so
          chart “today” matches risk.today_realized_pl. Match date is optional.
          Equity legend: click series to hide/show when lines overlap.
        </p>
        <div className="chart-grid lg:grid-cols-2">
          <ChartPanel
            title="Cumulative equity"
            subtitle={`HWM · DD% · ${dateMode === "settlement" ? "settlement day" : "match date"} · click legend to toggle`}
            option={charts.equity}
            height={320}
            accent="teal"
          />
          <ChartPanel
            title="Daily P/L"
            subtitle={`${dateMode === "settlement" ? "Settlement day" : "Match date"} · click bar → tickets`}
            option={charts.daily}
            height={320}
            accent="cyan"
            onEvents={{
              click: (params: unknown) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const p = params as any;
                const name = (p?.name || p?.data?.date) as string | undefined;
                if (name && /^\d{4}-\d{2}-\d{2}/.test(name)) {
                  drill("date", name.slice(0, 10));
                }
              },
            }}
          />
        </div>
      </section>

      {/* Rolling form */}
      <section className="page-section">
        <div className="page-section-title">Rolling form</div>
        <p className="text-[11px] text-muted-foreground mb-3">
          Series starts after the {ROLLING_WINDOW}-bet window fills (or after{" "}
          {ROLLING_MIN_N} when the book is still short). Win rate is solid gold;
          ROI is dashed indigo.
        </p>
        <div className="chart-grid lg:grid-cols-2">
          <ChartPanel
            title={`Rolling win rate (${ROLLING_WINDOW} bets)`}
            option={charts.wr}
            height={240}
            accent="teal"
          />
          <ChartPanel
            title={`Rolling ROI (${ROLLING_WINDOW} bets)`}
            option={charts.roi}
            height={240}
            accent="violet"
          />
        </div>
      </section>

      {/* Dimension dock */}
      <div className="panel-tight holo-border flex flex-wrap items-center gap-2">
        <span className="section-label mr-1">Breakdown by</span>
        {dims.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDim(d)}
            className={
              dim === d
                ? "chip chip-active"
                : "chip hover:text-foreground hover:border-border"
            }
          >
            {DIM_LABELS[d]}
          </button>
        ))}
      </div>

      <section className="page-section">
        <div className="page-section-title">
          Active dimension · {DIM_LABELS[dim]}
        </div>
        <div className="chart-grid lg:grid-cols-2">
          <ChartPanel
            title={`P/L by ${DIM_LABELS[dim]}`}
            subtitle="Click a bar → forensic Ledger"
            option={charts.dimPl}
            height={320}
            accent="teal"
            onEvents={{ click: clickDim }}
          />
          <ChartPanel
            title={`Share by ${DIM_LABELS[dim]}`}
            subtitle="Click a slice → same drill"
            option={charts.dimCount}
            height={320}
            accent="violet"
            onEvents={{ click: clickDim }}
          />
        </div>
      </section>

      {/* Calendar — always visible */}
      <section className="page-section">
        <div className="page-section-title">Calendar</div>
        {charts.calEmpty ? (
          <EmptyState
            title="No settled days yet"
            description="Settle tickets to populate the performance calendar. Colour scale runs coral (loss) → slate (flat) → teal (profit)."
            tone="neutral"
            compact
          />
        ) : (
          <ChartPanel
            title="Performance calendar"
            subtitle={`Click a day → tickets (${dateMode === "settlement" ? "settlement day" : "match date"}) · coral loss / teal profit`}
            option={charts.cal}
            height={260}
            accent="cyan"
            onEvents={{
              click: (params: unknown) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const p = params as any;
                const raw = (p?.data?.[0] || p?.value?.[0] || p?.name) as
                  | string
                  | undefined;
                if (raw && /^\d{4}-\d{2}-\d{2}/.test(String(raw))) {
                  drill("date", String(raw).slice(0, 10));
                }
              },
            }}
          />
        )}
      </section>

      {/* More distributions — CollapsibleSection with preview when collapsed */}
      <CollapsibleSection
        title="More distributions & segments"
        preview="Histograms · sport · market · phase · grade · high-odds split"
        open={moreOpen}
        onOpenChange={setMoreOpen}
        className="glass holo-border !bg-transparent"
      >
        <div className="space-y-4">
          <div className="chart-grid lg:grid-cols-3">
            <ChartPanel
              title="Odds distribution"
              option={charts.oddsHist}
              height={220}
              accent="violet"
            />
            <ChartPanel
              title="Stake distribution"
              option={charts.stakeHist}
              height={220}
              accent="cyan"
            />
            <ChartPanel
              title="P/L distribution"
              option={charts.plHist}
              height={220}
              accent="teal"
            />
          </div>
          <div className="chart-grid lg:grid-cols-2">
            <ChartPanel
              title="P/L by sport"
              subtitle="Click → forensic"
              option={charts.sport}
              height={260}
              accent="cyan"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("sport", name, `Sport: ${name}`);
                },
              }}
            />
            <ChartPanel
              title="P/L by market family"
              subtitle="Click → forensic"
              option={charts.market}
              height={260}
              accent="teal"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("market_family", name, `Market: ${name}`);
                },
              }}
            />
            <ChartPanel
              title="ROI by phase"
              option={charts.phase}
              height={240}
              accent="violet"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("phase", name, `Phase: ${name}`);
                },
              }}
            />
            <ChartPanel
              title="P/L by research grade"
              option={charts.grade}
              height={240}
              accent="cyan"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("research_grade", name, `Grade: ${name}`);
                },
              }}
            />
            <ChartPanel
              title="High-odds vs normal"
              option={charts.highOdds}
              height={240}
              accent="teal"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("high_odds", name, name);
                },
              }}
            />
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}
