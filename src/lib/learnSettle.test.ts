import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import {
  collectLearnSettleRows,
  parseSettleLearnMarkdown,
} from "./learnSettle";

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "result">
): Bet {
  return {
    date: "2026-08-01",
    match: "A vs B",
    selection: "Over 2.5",
    decimal_odds: 2.0,
    stake_nok: 10,
    p_l_nok: -10,
    payout_nok: 0,
    sport: "Football",
    market_type: "Totals",
    market_family: "Totals",
    odds_band: "1.8-2.2",
    research_grade: "B",
    phase: "2",
    notes: "",
    source: "live",
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T22:00:00Z",
    ...partial,
  };
}

describe("collectLearnSettleRows", () => {
  it("only includes settled with learn= token", () => {
    const rows = collectLearnSettleRows([
      bet({
        bet_id: "1",
        result: "Loss",
        notes: "learn=process_miss result_sources=https://a.example/m",
        updated_at: "2026-08-02T12:00:00Z",
      }),
      bet({
        bet_id: "2",
        result: "Win",
        notes: "cat=HUB EV=0.04",
      }),
      bet({
        bet_id: "3",
        result: "Pending",
        notes: "learn=monitor",
      }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].betId).toBe("1");
    expect(rows[0].learn).toBe("process_miss");
    expect(rows[0].mayUpdateEdges).toBe(true);
    expect(rows[0].resultSources).toEqual(["https://a.example/m"]);
  });

  it("honest empty when none", () => {
    expect(collectLearnSettleRows([])).toEqual([]);
    expect(
      collectLearnSettleRows([
        bet({ bet_id: "x", result: "Win", notes: "no learn token" }),
      ])
    ).toEqual([]);
  });
});

describe("parseSettleLearnMarkdown", () => {
  it("reads field block learn=", () => {
    const md = `
## Start vs Viking | BTTS Ja @1.62 | Loss

| **learn=** | \`unforeseeable\` |
| **result_sources=** | https://example.com/m |

## Summary
`;
    const rows = parseSettleLearnMarkdown(md, "outbox/settle_learn_x.md");
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0].learn).toBe("unforeseeable");
    expect(rows[0].mayUpdateEdges).toBe(false);
  });
});
