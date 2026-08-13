import { describe, expect, it } from "vitest";
import {
  ROLLING_MIN_N,
  afterRollingReady,
  joinRoiWrByDate,
  phaseRadarOption,
  roiWrDualOption,
} from "@/lib/charts";

function titleText(opt: { title?: unknown }): string {
  const t = opt.title as { text?: string } | { text?: string }[] | undefined;
  if (Array.isArray(t)) return String(t[0]?.text ?? "");
  return String(t?.text ?? "");
}

describe("afterRollingReady window vs minN", () => {
  it("treats the second argument as the window, not ROLLING_MIN_N", () => {
    const pts = Array.from({ length: 25 }, (_, i) => ({
      n: Math.min(i + 1, 20),
      i,
    }));
    const correct = afterRollingReady(pts, 20, ROLLING_MIN_N);
    const wrongWindow = afterRollingReady(pts, ROLLING_MIN_N);
    expect(correct.every((p) => p.n >= 20)).toBe(true);
    expect(correct.length).toBe(6);
    expect(wrongWindow.some((p) => p.n < 20 && p.n >= ROLLING_MIN_N)).toBe(
      true
    );
    expect(wrongWindow.length).toBeGreaterThan(correct.length);
  });

  it("returns empty when n < 5", () => {
    const pts = Array.from({ length: 4 }, (_, i) => ({
      n: i + 1,
      date: `2026-01-0${i + 1}`,
      winRate: 0.5,
    }));
    expect(afterRollingReady(pts, 20, ROLLING_MIN_N)).toEqual([]);
  });
});

describe("joinRoiWrByDate", () => {
  it("joins on date (last point per day) when WR/ROI lengths differ", () => {
    const wr = [
      { date: "2026-01-01", winRate: 0.4 },
      { date: "2026-01-01", winRate: 0.5 },
      { date: "2026-01-02", winRate: 0.6 },
    ];
    const roi = [
      { date: "2026-01-01", roi: 0.01 },
      { date: "2026-01-01", roi: 0.02 },
      { date: "2026-01-01", roi: 0.03 },
      { date: "2026-01-02", roi: 0.04 },
      { date: "2026-01-03", roi: -0.05 },
    ];
    expect(wr.length).not.toBe(roi.length);
    const joined = joinRoiWrByDate(wr, roi);
    expect(joined).toEqual([
      { date: "2026-01-01", winRate: 0.5, roi: 0.03 },
      { date: "2026-01-02", winRate: 0.6, roi: 0.04 },
      { date: "2026-01-03", winRate: null, roi: -0.05 },
    ]);
  });
});

describe("roiWrDualOption", () => {
  it("empty series → empty title, no series", () => {
    const opt = roiWrDualOption([], []);
    expect(titleText(opt).toLowerCase()).toMatch(/no |empty|yet/);
    expect(opt.series).toBeUndefined();
  });

  it("n<5 after afterRollingReady is empty", () => {
    const raw = Array.from({ length: 4 }, (_, i) => ({
      date: `2026-02-0${i + 1}`,
      winRate: 0.5,
      roi: 0.01,
      n: i + 1,
    }));
    const wr = afterRollingReady(
      raw.map((p) => ({ date: p.date, winRate: p.winRate, n: p.n })),
      20,
      ROLLING_MIN_N
    );
    const roi = afterRollingReady(
      raw.map((p) => ({ date: p.date, roi: p.roi, n: p.n })),
      20,
      ROLLING_MIN_N
    );
    expect(wr).toEqual([]);
    expect(roi).toEqual([]);
    const opt = roiWrDualOption(wr, roi);
    expect(titleText(opt).toLowerCase()).toMatch(/yet/);
  });

  it("mixed lengths stay 0–1 and keep both series", () => {
    const wr = [
      { date: "2026-03-01", winRate: 0.5, n: 20 },
      { date: "2026-03-02", winRate: 0.55, n: 20 },
    ];
    const roi = [
      { date: "2026-03-01", roi: 0.02, n: 22 },
      { date: "2026-03-02", roi: -0.01, n: 22 },
      { date: "2026-03-03", roi: 0.04, n: 22 },
    ];
    expect(wr.length).not.toBe(roi.length);
    const opt = roiWrDualOption(wr, roi);
    const series = (opt.series || []) as Array<{
      name: string;
      type: string;
      data: Array<number | null>;
    }>;
    expect(series.map((s) => s.name).sort()).toEqual(["ROI", "WR"]);
    const wrS = series.find((s) => s.name === "WR")!;
    const roiS = series.find((s) => s.name === "ROI")!;
    expect(wrS.type).toBe("bar");
    expect(roiS.type).toBe("line");
    const wrVals = wrS.data.filter((v): v is number => typeof v === "number");
    const roiVals = roiS.data.filter((v): v is number => typeof v === "number");
    expect(wrVals.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(wrVals.some((v) => v > 1)).toBe(false);
    expect(roiVals).toContain(-0.01);
    expect(roiVals).toContain(0.04);
    expect(wrVals.length).toBeLessThan(roiVals.length);
  });
});

describe("phaseRadarOption", () => {
  it("uses helper labels and 0–100 scores", () => {
    const opt = phaseRadarOption([
      {
        id: "process",
        label: "Process",
        score: 50,
        rawLabel: "Process",
        tone: "neutral",
        tip: "t",
      },
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const radar = opt.radar as any;
    expect(radar.indicator[0]).toMatchObject({ name: "Process", min: 0, max: 100 });
  });
});
