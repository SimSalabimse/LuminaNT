import { describe, expect, it } from "vitest";
import { isStructuredEmptyPlaceThese, parsePlaceTheseMd } from "./capital";

describe("parsePlaceTheseMd bet_id", () => {
  it("extracts bet_id from the template column", () => {
    const md = `
# PLACE_THESE

| # | bet_id | Match | Selection | Odds | Stake NOK | EV | Grade | Kick-off date | Notes tokens |
|---|--------|-------|-----------|------|-----------|----|-------|---------------|--------------|
| 1 | 338fb73d9792 | KF Malisheva vs Vllaznia | KF Malisheva to Win | 1.70 | 10 | 0.058 | B | 2026-07-15 | sources=x |
`;
    const cards = parsePlaceTheseMd(md);
    expect(cards).toHaveLength(1);
    expect(cards[0].betId).toBe("338fb73d9792");
    expect(cards[0].match).toMatch(/Malisheva/);
    expect(cards[0].odds).toBeCloseTo(1.7);
    expect(cards[0].stake).toBe(10);
  });

  it("extracts bet_id from notes when the column is absent", () => {
    const md = `
| # | Match | Selection | Odds | Stake | EV | Grade | Band |
|---|-------|-----------|------|-------|----|-------|------|
| 1 | A vs B | Over 2.5 | 1.90 | 10 | 0.04 | B | 1.8-2.2 |

## Notes

- A vs B / Over 2.5: bet_id=abc123; EV=0.04; p_model=0.55
`;
    const cards = parsePlaceTheseMd(md);
    expect(cards).toHaveLength(1);
    expect(cards[0].betId).toBe("abc123");
    expect(cards[0].pModel).toBeCloseTo(0.55);
  });

  it("treats NO BETS as structured empty, not a parse miss", () => {
    const md = `
| # | Match | Selection | Odds | Stake | EV | Grade | Band |
|---|-------|-----------|------|-------|----|-------|------|
| — | — | NO BETS | — | — | — | — | — |
`;
    expect(parsePlaceTheseMd(md)).toEqual([]);
    expect(isStructuredEmptyPlaceThese(md)).toBe(true);
    expect(isStructuredEmptyPlaceThese("garbage without a table")).toBe(false);
  });

  it("returns empty for NO BETS / missing table", () => {
    expect(parsePlaceTheseMd("")).toEqual([]);
    expect(
      parsePlaceTheseMd(`
| # | Match | Selection | Odds | Stake | EV | Grade | Band |
|---|-------|-----------|------|-------|----|-------|------|
| — | — | NO BETS | — | — | — | — | — |
`)
    ).toEqual([]);
  });

  it("parses a table whose first column is bet_id (no #)", () => {
    const md = `
| bet_id | Match | Selection | Odds | Stake | EV | Grade |
|---|-------|-----------|------|-------|----|-------|
| abc999 | Home vs Away | Over 2.5 | 1.95 | 10 | 0.04 | B |
`;
    const cards = parsePlaceTheseMd(md);
    expect(cards).toHaveLength(1);
    expect(cards[0].betId).toBe("abc999");
    expect(cards[0].match).toBe("Home vs Away");
  });

  it("still parses the legacy 8-column table without bet_id", () => {
    const md = `
| # | Match | Selection | Odds | Stake | EV | Grade | Band |
|---|-------|-----------|------|-------|----|-------|------|
| 1 | Home vs Away | Home to Win | 1.80 | 10 | 0.03 | B | 1.5-1.8 |
`;
    const cards = parsePlaceTheseMd(md);
    expect(cards).toHaveLength(1);
    expect(cards[0].betId).toBeNull();
    expect(cards[0].selection).toBe("Home to Win");
  });
});
