import { describe, it, expect } from "vitest";
import {
  equityFanOption,
  histogramOption,
  histogramBinColor,
  nWinsOption,
} from "./portfolioSimCharts";

describe("equityFanOption", () => {
  it("returns null when fan missing or incomplete", () => {
    expect(equityFanOption(null)).toBeNull();
    expect(equityFanOption({})).toBeNull();
    expect(
      equityFanOption({ equity_fan: { p05: 1, p50: 2 } })
    ).toBeNull();
  });

  it("builds custom bands + scatter for complete fan", () => {
    const opt = equityFanOption({
      equity_fan: {
        p05: 600,
        p25: 610,
        p50: 620,
        p75: 630,
        p95: 640,
        mean: 622,
      },
      bankroll_context: { equity_nok: 618 },
    });
    expect(opt).not.toBeNull();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (opt as any).series as Array<{ name: string; type: string }>;
    expect(series.map((s) => s.name)).toEqual([
      "p05–p95",
      "p25–p75",
      "p50",
      "mean",
    ]);
    expect(series[0].type).toBe("custom");
    expect(series[2].type).toBe("scatter");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((opt as any).yAxis.data).toEqual(["Post-settlement equity"]);
  });
});

describe("histogramBinColor", () => {
  it("loss / profit / straddle", () => {
    expect(histogramBinColor(-10, -5)).toBe("#FF6B7A");
    expect(histogramBinColor(1, 5)).toBe("#C9A227");
    expect(histogramBinColor(-2, 2)).toBe("#A8B6CA");
  });
});

describe("histogramOption", () => {
  it("returns null without bins", () => {
    expect(histogramOption(null)).toBeNull();
    expect(histogramOption({ histogram: { bin_edges: [0], counts: [] } })).toBeNull();
  });

  it("uses value x-axis so markLine 0 / VaR are P/L coords", () => {
    const build = histogramOption({
      n_trials: 100,
      sim: { var_5pct: -20 },
      histogram: {
        bin_edges: [-30, -10, 0, 10, 30],
        counts: [10, 0, 20, 5],
      },
    });
    expect(build).not.toBeNull();
    expect(build!.zerosFiltered).toBe(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const opt = build!.option as any;
    expect(opt.xAxis.type).toBe("value");
    const mark = opt.series[0].markLine.data as Array<{ xAxis: number }>;
    expect(mark.some((m) => m.xAxis === 0)).toBe(true);
    expect(mark.some((m) => m.xAxis === -20)).toBe(true);
    // bar data is [mid, count]
    const first = opt.series[0].data[0];
    expect(Array.isArray(first.value)).toBe(true);
    expect(first.value).toHaveLength(2);
  });

  it("colors straddle bin muted", () => {
    const build = histogramOption({
      histogram: {
        bin_edges: [-5, 5],
        counts: [3],
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const color = (build!.option as any).series[0].data[0].itemStyle.color;
    expect(color).toBe("#A8B6CA");
  });
});

describe("nWinsOption", () => {
  it("null without histogram", () => {
    expect(nWinsOption({})).toBeNull();
  });

  it("bars for win counts", () => {
    const opt = nWinsOption({
      n_trials: 100,
      sim: { n_wins_histogram: [10, 40, 50] },
    });
    expect(opt).not.toBeNull();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((opt as any).series[0].data).toEqual([10, 40, 50]);
  });
});
