/**
 * ECharts options for portfolio simulator — locked recipes from design §4.
 * Display only; no Monte Carlo.
 */
import type { EChartsOption } from "echarts";
import type { PortfolioSimV1 } from "@/types";
import { chartText, chartTooltip, fmt2 } from "@/lib/charts";

const GOLD = "#C9A227";
const GOLD_ACCENT = "#E0B83A";
const LOSS = "#FF6B7A";
const MUTED = "#A8B6CA";
const P50 = "#C8D4E6";

/** Locked §4.1 horizontal custom-range equity fan (one category). */
export function equityFanOption(
  sim: PortfolioSimV1 | null | undefined
): EChartsOption | null {
  const f = sim?.equity_fan;
  if (
    !f ||
    f.p05 == null ||
    f.p95 == null ||
    f.p50 == null ||
    f.mean == null
  ) {
    return null;
  }
  const p05 = Number(f.p05);
  const p95 = Number(f.p95);
  const p50 = Number(f.p50);
  const mean = Number(f.mean);
  const p25 = f.p25 != null ? Number(f.p25) : p05;
  const p75 = f.p75 != null ? Number(f.p75) : p95;
  const cur = sim?.bankroll_context?.equity_nok;
  const curN = cur != null && Number.isFinite(Number(cur)) ? Number(cur) : null;

  const catLabel = "Post-settlement equity";

  // custom series: data [catIndex, low, high]
  const outerBand = {
    name: "p05–p95",
    type: "custom" as const,
    renderItem: (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      _params: any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      api: any
    ) => {
      const y = api.coord([0, 0])[1];
      const x0 = api.coord([api.value(1), 0])[0];
      const x1 = api.coord([api.value(2), 0])[0];
      const h = 14;
      return {
        type: "rect",
        shape: {
          x: Math.min(x0, x1),
          y: y - h / 2,
          width: Math.abs(x1 - x0),
          height: h,
        },
        style: {
          fill: "rgba(201,162,39,0.14)",
          stroke: "rgba(201,162,39,0.35)",
          lineWidth: 1,
        },
      };
    },
    data: [[0, p05, p95]],
    z: 1,
    encode: { x: [1, 2], y: 0 },
  };

  const innerBand = {
    name: "p25–p75",
    type: "custom" as const,
    renderItem: (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      _params: any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      api: any
    ) => {
      const y = api.coord([0, 0])[1];
      const x0 = api.coord([api.value(1), 0])[0];
      const x1 = api.coord([api.value(2), 0])[0];
      const h = 22;
      return {
        type: "rect",
        shape: {
          x: Math.min(x0, x1),
          y: y - h / 2,
          width: Math.abs(x1 - x0),
          height: h,
        },
        style: {
          fill: "rgba(201,162,39,0.28)",
          stroke: "rgba(201,162,39,0.45)",
          lineWidth: 1,
        },
      };
    },
    data: [[0, p25, p75]],
    z: 2,
    encode: { x: [1, 2], y: 0 },
  };

  // scatter: [x value, category index]
  const p50Series = {
    name: "p50",
    type: "scatter" as const,
    symbolSize: 12,
    symbol: "diamond",
    itemStyle: { color: P50 },
    data: [[p50, 0]],
    z: 4,
    encode: { x: 0, y: 1 },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const meanSeries: any = {
    name: "mean",
    type: "scatter",
    symbolSize: 14,
    itemStyle: {
      color: GOLD_ACCENT,
      borderColor: GOLD,
      borderWidth: 1,
    },
    data: [[mean, 0]],
    z: 5,
    encode: { x: 0, y: 1 },
  };

  if (curN != null) {
    meanSeries.markLine = {
      symbol: "none",
      label: {
        formatter: "Now",
        color: chartText.muted,
        fontSize: 11,
      },
      lineStyle: {
        color: MUTED,
        type: "dashed",
        width: 1.5,
      },
      data: [{ xAxis: curN }],
    };
  }

  return {
    tooltip: {
      trigger: "item",
      ...chartTooltip(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        const p = Array.isArray(params) ? params[0] : params;
        const name = p?.seriesName || "";
        if (name === "p05–p95") {
          return `p05–p95: ${fmt2(p05)} – ${fmt2(p95)} NOK`;
        }
        if (name === "p25–p75") {
          return `p25–p75: ${fmt2(p25)} – ${fmt2(p75)} NOK`;
        }
        if (name === "p50") return `p50: ${fmt2(p50)} NOK`;
        if (name === "mean") return `mean: ${fmt2(mean)} NOK`;
        return name;
      },
    },
    legend: {
      data: ["p05–p95", "p25–p75", "p50", "mean"],
      textStyle: { color: chartText.muted, fontSize: 11 },
      top: 0,
    },
    grid: {
      left: 24,
      right: 48,
      top: 36,
      bottom: 28,
      containLabel: true,
    },
    xAxis: {
      type: "value",
      name: "NOK",
      nameTextStyle: { color: chartText.muted, fontSize: 11 },
      scale: true,
      axisLabel: {
        color: chartText.label,
        fontSize: 11,
        formatter: (v: number) => fmt2(v),
      },
      splitLine: {
        lineStyle: { color: chartText.grid, type: "dashed" },
      },
    },
    yAxis: {
      type: "category",
      data: [catLabel],
      axisLabel: { color: chartText.label, fontSize: 11 },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    series: [outerBand, innerBand, p50Series, meanSeries],
  };
}

export type HistogramBuild = {
  option: EChartsOption;
  /** True when zero-count bins were filtered */
  zerosFiltered: boolean;
  nTrials?: number;
};

/**
 * Bin color rule §4.2 (straddle-safe) — exported for tests.
 * hi<=0 loss · lo>=0 profit · else muted.
 */
export function histogramBinColor(lo: number, hi: number): string {
  if (hi <= 0) return LOSS;
  if (lo >= 0) return GOLD;
  return MUTED;
}

/** §4.2 P/L histogram with zero-line coloring; filter empty bins.
 * Value x-axis so markLine at 0 / var_5pct lands on true P/L coords (not category index).
 */
export function histogramOption(
  sim: PortfolioSimV1 | null | undefined
): HistogramBuild | null {
  const edges = sim?.histogram?.bin_edges;
  const counts = sim?.histogram?.counts;
  if (!edges?.length || !counts?.length || edges.length < 2) return null;

  const mids: number[] = [];
  const vals: number[] = [];
  const colors: string[] = [];
  let zerosFiltered = false;

  for (let i = 0; i < counts.length && i < edges.length - 1; i++) {
    const lo = Number(edges[i]);
    const hi = Number(edges[i + 1]);
    const c = Number(counts[i]) || 0;
    if (c <= 0) {
      zerosFiltered = true;
      continue;
    }
    mids.push((lo + hi) / 2);
    vals.push(c);
    colors.push(histogramBinColor(lo, hi));
  }

  if (!mids.length) return null;

  // Approximate bar width from median bin spacing (value axis)
  let barWidth = 8;
  if (mids.length >= 2) {
    const gaps: number[] = [];
    for (let i = 1; i < mids.length; i++) {
      gaps.push(Math.abs(mids[i] - mids[i - 1]));
    }
    gaps.sort((a, b) => a - b);
    const med = gaps[Math.floor(gaps.length / 2)] || 8;
    barWidth = Math.max(4, Math.min(28, med * 0.7));
  }

  const var5 = sim?.sim?.var_5pct;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markLineData: any[] = [
    {
      xAxis: 0,
      lineStyle: { color: MUTED, type: "solid", width: 1 },
      label: { formatter: "0", color: chartText.muted, fontSize: 10 },
    },
  ];
  if (var5 != null && Number.isFinite(var5)) {
    markLineData.push({
      xAxis: Number(var5),
      lineStyle: { color: LOSS, type: "dashed", width: 1.5 },
      label: {
        formatter: "VaR5%",
        color: LOSS,
        fontSize: 10,
      },
    });
  }

  // [x=P/L mid, y=count] — value axis so markLine xAxis is true NOK
  const barData = mids.map((mid, i) => ({
    value: [mid, vals[i]] as [number, number],
    itemStyle: { color: colors[i], borderRadius: [3, 3, 0, 0] },
  }));

  const option: EChartsOption = {
    tooltip: {
      trigger: "item",
      ...chartTooltip(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        const p = Array.isArray(params) ? params[0] : params;
        const v = p?.value;
        const mid = Array.isArray(v) ? v[0] : mids[p.dataIndex];
        const count = Array.isArray(v) ? v[1] : p?.value;
        return `P/L ~ ${fmt2(mid)} NOK<br/>count: ${count}`;
      },
    },
    grid: {
      left: 16,
      right: 16,
      top: 24,
      bottom: 28,
      containLabel: true,
    },
    xAxis: {
      type: "value",
      name: "P/L NOK",
      nameTextStyle: { color: chartText.muted, fontSize: 11 },
      scale: true,
      axisLabel: {
        color: chartText.label,
        fontSize: 10,
        formatter: (v: number) => fmt2(v),
      },
      splitLine: {
        lineStyle: { color: chartText.grid, type: "dashed" },
      },
    },
    yAxis: {
      type: "value",
      name: "trials",
      nameTextStyle: { color: chartText.muted, fontSize: 11 },
      axisLabel: { color: chartText.label, fontSize: 11 },
      splitLine: {
        lineStyle: { color: chartText.grid, type: "dashed" },
      },
    },
    series: [
      {
        type: "bar",
        data: barData,
        barWidth,
        markLine: {
          symbol: "none",
          data: markLineData,
        },
      },
    ],
  };

  return {
    option,
    zerosFiltered,
    nTrials: sim?.n_trials,
  };
}

/** Small n_wins histogram bar. */
export function nWinsOption(
  sim: PortfolioSimV1 | null | undefined
): EChartsOption | null {
  const hist = sim?.sim?.n_wins_histogram;
  if (!hist?.length) return null;
  const nTrials = sim?.n_trials ?? hist.reduce((a, b) => a + b, 0);
  const cats = hist.map((_, k) => String(k));
  return {
    tooltip: {
      trigger: "axis",
      ...chartTooltip(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        const p = Array.isArray(params) ? params[0] : params;
        const k = p.dataIndex;
        const c = hist[k] ?? 0;
        const pct =
          nTrials > 0 ? ((c / nTrials) * 100).toFixed(1) : "—";
        return `${k} wins: ${c} (${pct}% of trials)`;
      },
    },
    grid: {
      left: 12,
      right: 12,
      top: 16,
      bottom: 24,
      containLabel: true,
    },
    xAxis: {
      type: "category",
      data: cats,
      name: "wins",
      nameTextStyle: { color: chartText.muted, fontSize: 11 },
      axisLabel: { color: chartText.label, fontSize: 11 },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: chartText.label, fontSize: 11 },
      splitLine: {
        lineStyle: { color: chartText.grid, type: "dashed" },
      },
    },
    series: [
      {
        type: "bar",
        data: hist,
        itemStyle: { color: "rgba(139,149,255,0.75)", borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 36,
      },
    ],
  };
}
