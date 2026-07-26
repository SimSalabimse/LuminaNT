import { describe, expect, it } from "vitest";
import {
  openRiskBySportOption,
  preferOpenRiskBars,
  riskHeatmapOption,
} from "./charts";
import { colorForSport } from "./palette";

describe("preferOpenRiskBars", () => {
  it("forces bars when sports ≤ 3", () => {
    expect(preferOpenRiskBars(2, 2)).toBe(true);
    expect(preferOpenRiskBars(3, 4)).toBe(true);
    expect(preferOpenRiskBars(4, 2)).toBe(false);
  });

  it("forces bars when statuses ≤ 1 (single-status open risk)", () => {
    expect(preferOpenRiskBars(10, 1)).toBe(true);
    expect(preferOpenRiskBars(2, 1)).toBe(true);
    expect(preferOpenRiskBars(5, 0)).toBe(true);
  });
});

describe("openRiskBySportOption smoke", () => {
  it("builds bars for 2 sports · 1 status shape with outside labels", () => {
    const opt = openRiskBySportOption([
      { sport: "snooker", stake: 16, n: 1 },
      { sport: "esports", stake: 16, n: 1 },
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (opt as any).series?.[0];
    expect(series?.type).toBe("bar");
    expect(series?.barMaxWidth).toBeLessThanOrEqual(28);
    expect(series?.label?.position).toBe("right");
    expect(series?.label?.show).toBe(true);
    // No Pending visualMap on bars
    expect((opt as { visualMap?: unknown }).visualMap).toBeUndefined();
    // Distinct sport colors (snooker teal vs esports indigo)
    expect(colorForSport("snooker")).not.toBe(colorForSport("esports"));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const colors = (series?.data as any[]).map((d) => d.itemStyle?.color);
    expect(new Set(colors).size).toBe(2);
  });
});

const sparseSingleStatus = {
  sports: ["snooker", "esports"],
  statuses: ["Pending"],
  cells: [
    { sport: "snooker", status: "Pending", stake: 16, n: 1 },
    { sport: "esports", status: "Pending", stake: 16, n: 1 },
  ],
};

/** sports ≤ 3 with multi-status — preferOpenRiskBars via sports count, not status */
const sparseFewSportsMultiStatus = {
  sports: ["snooker", "esports"],
  statuses: ["Pending", "ConfirmedPlaced"],
  cells: [
    { sport: "snooker", status: "Pending", stake: 16, n: 1 },
    { sport: "esports", status: "ConfirmedPlaced", stake: 12, n: 1 },
  ],
};

describe("riskHeatmapOption force-bars for single status", () => {
  it("returns bar series when only 1 status column (default)", () => {
    const opt = riskHeatmapOption(sparseSingleStatus);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (opt as any).series?.[0];
    expect(series?.type).toBe("bar");
    expect(series?.barMaxWidth).toBeLessThanOrEqual(28);
  });

  it("returns heatmap series when forceHeatmap: true", () => {
    const opt = riskHeatmapOption(sparseSingleStatus, { forceHeatmap: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (opt as any).series?.[0];
    expect(series?.type).toBe("heatmap");
    expect((opt as { visualMap?: unknown }).visualMap).toBeDefined();
  });
});

describe("riskHeatmapOption sports-sparse multi-status", () => {
  it("returns bar series by default when sports ≤ 3 and statuses > 1", () => {
    expect(
      preferOpenRiskBars(
        sparseFewSportsMultiStatus.sports.length,
        sparseFewSportsMultiStatus.statuses.length
      )
    ).toBe(true);
    const opt = riskHeatmapOption(sparseFewSportsMultiStatus);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((opt as any).series?.[0]?.type).toBe("bar");
  });

  it("returns heatmap series when forceHeatmap: true", () => {
    const opt = riskHeatmapOption(sparseFewSportsMultiStatus, {
      forceHeatmap: true,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (opt as any).series?.[0];
    expect(series?.type).toBe("heatmap");
    expect((opt as { visualMap?: unknown }).visualMap).toBeDefined();
  });
});

describe("riskHeatmapOption dense matrix", () => {
  it("returns heatmap without forceHeatmap when sports > 3 and statuses > 1", () => {
    const opt = riskHeatmapOption({
      sports: ["a", "b", "c", "d"],
      statuses: ["Pending", "ConfirmedPlaced"],
      cells: [
        { sport: "a", status: "Pending", stake: 10, n: 1 },
        { sport: "b", status: "ConfirmedPlaced", stake: 20, n: 2 },
        { sport: "c", status: "Pending", stake: 5, n: 1 },
        { sport: "d", status: "ConfirmedPlaced", stake: 8, n: 1 },
      ],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((opt as any).series?.[0]?.type).toBe("heatmap");
  });
});
