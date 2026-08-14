import { describe, expect, it } from "vitest";
import {
  GAUGE_R,
  GAUGE_SIZE,
  goldRiskGaugeArc,
  riskShare,
} from "./goldRiskGauge";

const cx = GAUGE_SIZE / 2;
const cy = GAUGE_SIZE / 2;

describe("riskShare", () => {
  it("is 0 at zero open risk", () => {
    expect(riskShare(0, 100)).toBe(0);
  });

  it("is 0.25 at a quarter of cap", () => {
    expect(riskShare(25, 100)).toBe(0.25);
  });

  it("is 0.5 at half cap", () => {
    expect(riskShare(50, 100)).toBe(0.5);
  });

  it("clamps 1.0 when open risk meets or exceeds cap", () => {
    expect(riskShare(100, 100)).toBe(1);
    expect(riskShare(140, 100)).toBe(1);
  });

  it("is null when cap is missing or not finite > 0", () => {
    expect(riskShare(40, null)).toBeNull();
    expect(riskShare(40, undefined)).toBeNull();
    expect(riskShare(40, 0)).toBeNull();
    expect(riskShare(40, -10)).toBeNull();
    expect(riskShare(40, Number.NaN)).toBeNull();
  });
});

describe("goldRiskGaugeArc", () => {
  it("share 0 is a zero sweep at 9 o'clock", () => {
    const arc = goldRiskGaugeArc(0);
    expect(arc.sweepDegrees).toBe(0);
    expect(arc.large).toBe(false);
    expect(arc.endX).toBeCloseTo(cx - GAUGE_R);
    expect(arc.endY).toBeCloseTo(cy);
  });

  it("share 0.25 sweeps 90 degrees", () => {
    const arc = goldRiskGaugeArc(0.25);
    expect(arc.sweepDegrees).toBe(90);
    expect(arc.large).toBe(false);
  });

  it("50% ends at 3 o'clock", () => {
    const arc = goldRiskGaugeArc(0.5);
    expect(arc.sweepDegrees).toBe(180);
    expect(arc.endX).toBeCloseTo(cx + GAUGE_R);
    expect(arc.endY).toBeCloseTo(cy);
  });

  it("50% is a small arc", () => {
    expect(goldRiskGaugeArc(0.5).large).toBe(false);
  });

  it("100% sweep is 359.999", () => {
    const arc = goldRiskGaugeArc(1);
    expect(arc.sweepDegrees).toBe(359.999);
    expect(arc.large).toBe(true);
  });
});
