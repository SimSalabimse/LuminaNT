import { useMemo, useState } from "react";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { GoldCard } from "@/components/gold/GoldCard";
import { KpiTile } from "@/components/gold/KpiTile";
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
  yesterdaySettledRows,
  type EquityDateMode,
} from "@/lib/analytics";
import {
  equityChartOption,
  breakdownBarOption,
  pieOption,
  histogramOption,
  calendarHeatOption,
  chartColors,
  afterRollingReady,
  ROLLING_MIN_N,
  roiWrDualOption,
  plOverTimeOption,
  phaseRadarOption,
} from "@/lib/charts";
import { hasPhaseState, phaseRadarDims } from "@/lib/phaseRadar";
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
import { colorForSport } from "@/lib/palette";
import { FileDown } from "lucide-react";
import type { Bet, BreakdownRow } from "@/types";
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

function signedNok(n: number): string {
  return `${n > 0 ? "+" : ""}${formatNokPlain(n)}`;
}

function streakLabel(s: { type: "W" | "L" | "—"; count: number }): string {
  if (s.type === "—" || s.count === 0) return "—";
  return `${s.count}${s.type}`;
}

function lessonLine(raw: unknown): string | null {
  if (typeof raw === "string") {
    const t = raw.trim();
    return t || null;
  }
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    for (const k of ["text", "message", "lesson", "title"]) {
      if (typeof o[k] === "string" && String(o[k]).trim()) {
        return String(o[k]).trim();
      }
    }
  }
  return null;
}

function yesterdayBestSportLine(bets: Bet[]): string | null {
  const y = yesterdaySettledRows(bets);
  if (!y.rows.length) return null;
  const rows = breakdownBy(y.rows, "sport").filter(
    (r) => r.key && r.key !== "(empty)"
  );
  const best = [...rows].sort((a, b) => b.pl - a.pl)[0];
  if (!best) return null;
  return `Yesterday · ${best.key} ${signedNok(best.pl)} NOK`;
}

function canDrillKey(value: string): boolean {
  return (
    !!value &&
    value !== "(empty)" &&
    !value.startsWith("Other (+") &&
    !value.startsWith("Rest (+")
  );
}

/** @deprecated Use Analyze workspace — kept for router fallback */
export function Performance() {
  return <PerformancePanel />;
}

/** Performance analytics body (embedded in Analyze workspace) */
export function PerformancePanel() {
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
  const showRadar = hasPhaseState(snapshot?.phase);

  const drill = (dimName: string, value: string, prettyLabel?: string) => {
    if (!canDrillKey(value)) return;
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

  const kpis = useMemo(() => {
    const settled = bets.filter((b) => isSettled(b.result));
    const daily = dailyPl(bets, dateMode);
    const w30 = periodWindows(30);
    const inWin = (b: Bet, from: string, to: string) => {
      const d = betCalendarDay(b, dateMode);
      return !!d && d >= from && d <= to;
    };
    const a30 = bets.filter((b) => inWin(b, w30.aFrom, w30.aTo));
    const b30 = bets.filter((b) => inWin(b, w30.bFrom, w30.bTo));
    const ma30 = computeMetrics(a30, baseline);
    const mb30 = computeMetrics(b30, baseline);
    const showDelta = ma30.settledCount >= 5 && mb30.settledCount >= 5;
    const sports = breakdownBy(settled, "sport");
    const best = sports
      .filter((r) => r.count >= 3 && r.key && r.key !== "(empty)")
      .sort((a, b) => b.pl - a.pl)[0];
    const avgPl =
      metrics.settledCount > 0 ? metrics.totalPl / metrics.settledCount : null;
    const daily30 = dailyPl(a30, dateMode);
    return {
      sparkPl: daily.slice(-14).map((d) => d.pl),
      sparkRoi30: daily30.map((d) => d.pl),
      roi30: ma30.roi,
      roi30N: ma30.settledCount,
      w30,
      deltaRoi: showDelta
        ? {
            text: `${ma30.roi - mb30.roi >= 0 ? "▲" : "▼"} ${formatPct(ma30.roi - mb30.roi)}`,
            tone:
              ma30.roi - mb30.roi > 0
                ? ("profit" as const)
                : ma30.roi - mb30.roi < 0
                  ? ("loss" as const)
                  : ("neutral" as const),
          }
        : null,
      bestSport: best ?? null,
      avgPl,
      sports,
    };
  }, [bets, baseline, dateMode, metrics.settledCount, metrics.totalPl]);

  const footer = useMemo(() => {
    const dims = showRadar ? phaseRadarDims(snapshot?.phase) : [];
    const process = dims.find((d) => d.id === "process");
    const lessons = snapshot?.learning?.lessons;
    const insight =
      (Array.isArray(lessons) ? lessonLine(lessons[0]) : null) ||
      yesterdayBestSportLine(bets);
    return {
      processScore:
        process && Number.isFinite(process.score)
          ? Math.round(process.score)
          : null,
      insight,
    };
  }, [showRadar, snapshot?.phase, snapshot?.learning?.lessons, bets]);

  const charts = useMemo(() => {
    const settled = bets.filter((b) => isSettled(b.result));
    const byDim = breakdownBy(settled, (b) => dimKey(b, dim));
    const byDimLabeled =
      dim === "market_family"
        ? byDim.map((r) => ({ ...r, key: marketFamilyLabel(r.key) }))
        : byDim;

    const eq = equityCurve(bets, baseline, dateMode);
    // Second arg is the 20-bet window — passing ROLLING_MIN_N here would skip warm-up.
    const wrPts = afterRollingReady(
      rollingWinRate(bets, ROLLING_WINDOW, dateMode),
      ROLLING_WINDOW,
      ROLLING_MIN_N
    );
    const roiPts = afterRollingReady(
      rollingRoi(bets, ROLLING_WINDOW, dateMode),
      ROLLING_WINDOW,
      ROLLING_MIN_N
    );
    const calCells = calendarHeatmap(bets, dateMode);
    const daily = dailyPl(bets, dateMode);
    const sportRows = breakdownBy(settled, "sport");

    return {
      equity: equityChartOption(eq, {
        baseline,
        dateModeLabel,
        showDdBand: true,
      }),
      plOverTime: plOverTimeOption(daily),
      roiWr: roiWrDualOption(wrPts, roiPts),
      radar: showRadar ? phaseRadarOption(phaseRadarDims(snapshot?.phase)) : null,
      sportPie: pieOption(sportRows, "", true),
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
      cal: calendarHeatOption(calCells),
      calEmpty: calCells.length === 0,
      sport: breakdownBarOption(sportRows, "pl"),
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
  }, [bets, baseline, dim, dateMode, dateModeLabel, showRadar, snapshot?.phase]);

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

  const scopeNote =
    filterScope === "full" ? "Full book" : "Filtered scope";
  const streak = streakLabel(metrics.currentStreak);
  const showFooter =
    (showRadar && footer.processScore != null) || !!footer.insight;

  return (
    <div className="space-y-4">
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

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-2.5">
        <KpiTile
          label={
            <MetricLabel
              label="Total P/L"
              tooltip="Sum of settled ticket P/L in the current scope (open tickets excluded)."
            />
          }
          value={signedNok(metrics.totalPl)}
          tone={metrics.totalPl > 0 ? "profit" : metrics.totalPl < 0 ? "loss" : "neutral"}
          hint={`${metrics.settledCount} settled`}
          spark={kpis.sparkPl}
        />
        <KpiTile
          label={
            <MetricLabel
              label="Current streak"
              tooltip="Consecutive W or L from the most recent settled tickets. Type is W / L / — — not a packed string."
            />
          }
          value={streak}
          tone={
            metrics.currentStreak.type === "W"
              ? "profit"
              : metrics.currentStreak.type === "L"
                ? "loss"
                : "neutral"
          }
        />
        <KpiTile
          label={
            <MetricLabel
              label="Best sport"
              tooltip="Sport with the highest settled P/L and n ≥ 3. Otherwise —."
            />
          }
          value={kpis.bestSport?.key ?? "—"}
          tone="gold"
          hint={
            kpis.bestSport
              ? `${signedNok(kpis.bestSport.pl)} NOK · n=${kpis.bestSport.count}`
              : "n ≥ 3 required"
          }
        />
        <KpiTile
          label={
            <MetricLabel
              label="ROI 30d"
              tooltip="computeMetrics ROI (0–1) on tickets whose calendar day falls in periodWindows(30). Spark is that window’s daily P/L, not rollingRoi."
            />
          }
          value={formatPct(kpis.roi30)}
          tone={kpis.roi30 > 0 ? "profit" : kpis.roi30 < 0 ? "loss" : "neutral"}
          hint={`${kpis.w30.aFrom} → ${kpis.w30.aTo} · n=${kpis.roi30N}`}
          spark={kpis.sparkRoi30}
          delta={kpis.deltaRoi}
        />
        <KpiTile
          label={
            <MetricLabel
              label="Avg P/L"
              tooltip="totalPl ÷ settledCount in the current scope. Not EV."
            />
          }
          value={kpis.avgPl == null ? "—" : signedNok(kpis.avgPl)}
          tone={
            kpis.avgPl == null
              ? "neutral"
              : kpis.avgPl > 0
                ? "profit"
                : kpis.avgPl < 0
                  ? "loss"
                  : "neutral"
          }
          hint="per settled bet"
        />
      </div>

      {compare && (
        <GoldCard className="px-4 py-3 space-y-3 text-sm">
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
        </GoldCard>
      )}

      <section className="page-section">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="page-section-title !mb-0">Equity &amp; daily flow</div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
              Day axis
            </span>
            <div className="flex rounded-lg border border-[rgba(201,162,39,0.28)] bg-[#0B0E14] p-0.5 text-[11px]">
              <button
                type="button"
                className={cn(
                  "px-2.5 py-1 rounded-md font-semibold transition-colors",
                  dateMode === "settlement"
                    ? "bg-primary text-ink shadow"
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
                    ? "bg-primary text-ink shadow"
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
        <ChartPanel
          title="Cumulative equity"
          subtitle={`HWM · DD% · ${dateMode === "settlement" ? "settlement day" : "match date"} · click legend to toggle`}
          option={charts.equity}
          height={320}
          accent="gold"
        />
      </section>

      <section className="page-section">
        <div className="page-section-title">Form &amp; P/L</div>
        <p className="text-[11px] text-muted-foreground mb-3">
          Rolling series starts after the {ROLLING_WINDOW}-bet window fills (or
          after {ROLLING_MIN_N} when the book is still short). Gold line = ROI;
          gold bars = WR. Both stay 0–1. P/L over time is settled daily P/L —
          not EV.
        </p>
        <div className="chart-grid lg:grid-cols-2">
          <ChartPanel
            title="ROI &amp; win rate"
            subtitle={`Rolling ${ROLLING_WINDOW} · WR voids/pushes dropped (lengths differ)`}
            option={charts.roiWr}
            height={280}
            accent="gold"
          />
          <ChartPanel
            title="P/L over time"
            subtitle={`${dateMode === "settlement" ? "Settlement day" : "Match date"} · click → tickets`}
            option={charts.plOverTime}
            height={280}
            accent="gold"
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

      <section className="page-section">
        <div className="page-section-title">Phase &amp; sports</div>
        {!showRadar && (
          <p className="text-[12px] text-muted-foreground mb-3">
            No phase health scores on this snapshot
          </p>
        )}
        <div className="grid gap-3 lg:grid-cols-2">
          {showRadar && charts.radar ? (
            <ChartPanel
              title="Phase health"
              subtitle="Equity · DD health · Process · Diversify · Calib (0–100)"
              option={charts.radar}
              height={300}
              accent="gold"
            />
          ) : null}
          <div className={cn("grid gap-3", showRadar ? "grid-cols-1" : "contents")}>
            <SportBreakdownTable
              rows={kpis.sports}
              onRow={(key) => drill("sport", key, `Sport: ${key}`)}
            />
            <ChartPanel
              title="Sport share"
              subtitle="Click a slice → forensic"
              option={charts.sportPie}
              height={showRadar ? 220 : 260}
              accent="gold"
              onEvents={{
                click: (params: unknown) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const name = (params as any)?.name as string | undefined;
                  if (name) drill("sport", name, `Sport: ${name}`);
                },
              }}
            />
          </div>
        </div>
      </section>

      {showFooter && (
        <GoldCard className="px-4 py-3 flex flex-wrap items-center gap-4">
          {showRadar && footer.processScore != null && (
            <div className="shrink-0">
              <div className="section-label">Process</div>
              <div className="mt-1 font-[Outfit] text-[22px] font-semibold tabular-nums text-primary leading-none">
                {footer.processScore}
                <span className="text-[13px] text-muted-foreground font-medium">
                  /100
                </span>
              </div>
            </div>
          )}
          {footer.insight && (
            <div className="min-w-0 flex-1">
              <div className="section-label">Insight of the day</div>
              <p className="mt-1 text-[13px] text-foreground/90 leading-snug">
                {footer.insight}
              </p>
            </div>
          )}
        </GoldCard>
      )}

      <GoldCard className="px-3 py-2.5 flex flex-wrap items-center gap-2">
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
      </GoldCard>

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
            accent="gold"
            onEvents={{ click: clickDim }}
          />
          <ChartPanel
            title={`Share by ${DIM_LABELS[dim]}`}
            subtitle="Click a slice → same drill"
            option={charts.dimCount}
            height={320}
            accent="gold"
            onEvents={{ click: clickDim }}
          />
        </div>
      </section>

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
            accent="gold"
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

      <CollapsibleSection
        title="More distributions & segments"
        preview="Histograms · sport · market · phase · grade · high-odds split"
        open={moreOpen}
        onOpenChange={setMoreOpen}
        className="gold-card"
      >
        <div className="space-y-4">
          <div className="chart-grid lg:grid-cols-3">
            <ChartPanel
              title="Odds distribution"
              option={charts.oddsHist}
              height={220}
              accent="gold"
            />
            <ChartPanel
              title="Stake distribution"
              option={charts.stakeHist}
              height={220}
              accent="gold"
            />
            <ChartPanel
              title="P/L distribution"
              option={charts.plHist}
              height={220}
              accent="gold"
            />
          </div>
          <div className="chart-grid lg:grid-cols-2">
            <ChartPanel
              title="P/L by sport"
              subtitle="Click → forensic"
              option={charts.sport}
              height={260}
              accent="gold"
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
              accent="gold"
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
              accent="gold"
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
              accent="gold"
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
              accent="gold"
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

function SportBreakdownTable({
  rows,
  onRow,
}: {
  rows: BreakdownRow[];
  onRow: (key: string) => void;
}) {
  const visible = rows.filter((r) => r.key);
  const maxAbs = Math.max(...visible.map((r) => Math.abs(r.roi)), 0.0001);
  return (
    <GoldCard className="p-4 overflow-x-auto">
      <div className="section-label mb-3">Sport breakdown</div>
      {visible.length === 0 ? (
        <p className="text-[12px] text-muted-foreground">No settled sports yet</p>
      ) : (
        <table className="w-full text-[12px]">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="section-label !normal-case pb-2 font-medium">Sport</th>
              <th className="pb-2 font-medium tabular-nums">n</th>
              <th className="pb-2 font-medium tabular-nums">WR</th>
              <th className="pb-2 font-medium tabular-nums">ROI</th>
              <th className="pb-2 font-medium tabular-nums">P/L</th>
              <th className="pb-2 font-medium tabular-nums">Avg P/L</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => {
              const avg = r.count ? r.pl / r.count : 0;
              const bar = (Math.abs(r.roi) / maxAbs) * 100;
              const clickable = canDrillKey(r.key);
              return (
                <tr
                  key={r.key}
                  className={cn(
                    "border-t border-[rgba(201,162,39,0.12)]",
                    clickable && "cursor-pointer hover:bg-white/[0.03]"
                  )}
                  onClick={() => {
                    if (clickable) onRow(r.key);
                  }}
                >
                  <td className="py-2 pr-2">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ background: colorForSport(r.key, i) }}
                      />
                      <span className="font-medium text-foreground/90">{r.key}</span>
                    </span>
                    <div className="mt-1 h-1 rounded-full bg-white/10 max-w-[140px]">
                      <div
                        className="h-1 rounded-full bg-primary"
                        style={{ width: `${bar}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2 tabular-nums font-mono">{r.count}</td>
                  <td className="py-2 tabular-nums font-mono">
                    {(r.winRate * 100).toFixed(1)}%
                  </td>
                  <td className={cn("py-2 tabular-nums font-mono", plColor(r.roi))}>
                    {formatPct(r.roi)}
                  </td>
                  <td className={cn("py-2 tabular-nums font-mono", plColor(r.pl))}>
                    {signedNok(r.pl)}
                  </td>
                  <td className={cn("py-2 tabular-nums font-mono", plColor(avg))}>
                    {signedNok(avg)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </GoldCard>
  );
}
