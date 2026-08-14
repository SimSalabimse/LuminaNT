import { describe, expect, it } from "vitest";
import { boardHeight, clampOrb, orbEquityPx, orbRange } from "./homeLayout";

describe("boardHeight", () => {
  it("is 700 at 960 with next-action on", () => {
    expect(boardHeight(960, true)).toBe(700);
  });

  it("is 548 at 800 with next-action on", () => {
    expect(boardHeight(800, true)).toBe(548);
  });
});

describe("orbRange", () => {
  it("Wide Featured on", () => {
    expect(orbRange(true, true)).toEqual({
      min: 360,
      max: 520,
      featuredMin: 280,
    });
  });

  it("Wide console on", () => {
    expect(orbRange(true, false)).toEqual({
      min: 420,
      max: 520,
      featuredMin: 0,
    });
  });

  it("Medium Featured on", () => {
    expect(orbRange(false, true)).toEqual({
      min: 180,
      max: 220,
      featuredMin: 260,
    });
  });

  it("Medium console on", () => {
    expect(orbRange(false, false)).toEqual({
      min: 180,
      max: 220,
      featuredMin: 0,
    });
  });
});

describe("clampOrb", () => {
  it("Wide featured-on orb is 376 at slot 700 / reserve 324", () => {
    const range = orbRange(true, true);
    const reserve = 8 + 28 + 8 + range.featuredMin;
    expect(reserve).toBe(324);
    expect(clampOrb(700, reserve, range.min, range.max)).toBe(376);
  });

  it("Medium featured-on orb is 220 leftover 24", () => {
    const range = orbRange(false, true);
    const slot = 548;
    const reserve = 8 + 28 + 8 + range.featuredMin;
    const orb = clampOrb(slot, reserve, range.min, range.max);
    expect(orb).toBe(220);
    expect(slot - orb - reserve).toBe(24);
  });
});

describe("orbEquityPx", () => {
  it("uses L12 sizes only — no 340 breakpoint", () => {
    expect(orbEquityPx(220)).toBe(36);
    expect(orbEquityPx(360)).toBe(42);
    expect(orbEquityPx(420)).toBe(44);
    expect(orbEquityPx(500)).toBe(48);
    expect(orbEquityPx(340)).toBe(36);
  });
});
