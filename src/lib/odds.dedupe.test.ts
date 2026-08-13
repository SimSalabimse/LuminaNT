/**
 * Unit tests for odds line dedupe + match/line count recompute.
 */
import { describe, expect, it } from "vitest";
import {
  DEMO_ODDS_STRUCTURED,
  dedupeOddsLines,
  extract1x2,
  flattenEvents,
  parseOddsStructuredJson,
} from "./odds";
import type { OddsEvent, OddsLine } from "@/types";

function makeLine(partial: Partial<OddsLine> & Pick<OddsLine, "event_id" | "market" | "selection">): OddsLine {
  return {
    id: partial.id ?? `${partial.event_id}|${partial.market}|${partial.selection}|${partial.decimal_odds ?? 2}`,
    event_id: partial.event_id,
    match: partial.match ?? "A vs B",
    home: partial.home ?? "A",
    away: partial.away ?? "B",
    sport: partial.sport ?? "Football",
    league: partial.league ?? "Test",
    kickoff: partial.kickoff ?? "",
    kickoff_iso: partial.kickoff_iso ?? "",
    market: partial.market,
    selection: partial.selection,
    selection_label: partial.selection_label ?? `${partial.market}: ${partial.selection}`,
    decimal_odds: partial.decimal_odds ?? 2.0,
    implied_prob: partial.implied_prob ?? 0.5,
  };
}

describe("dedupeOddsLines", () => {
  it("keeps first occurrence by event_id|market|selection (ignores odds)", () => {
    const lines = [
      makeLine({ event_id: "e1", market: "Vinner", selection: "Home", decimal_odds: 1.5 }),
      makeLine({ event_id: "e1", market: "Vinner", selection: "Home", decimal_odds: 1.6 }),
      makeLine({ event_id: "e1", market: "Vinner", selection: "Away", decimal_odds: 3.0 }),
    ];
    const out = dedupeOddsLines(lines);
    expect(out).toHaveLength(2);
    expect(out[0].decimal_odds).toBe(1.5);
    expect(out[1].selection).toBe("Away");
  });

  it("does not collapse different markets or selections", () => {
    const lines = [
      makeLine({ event_id: "e1", market: "Vinner", selection: "Home" }),
      makeLine({ event_id: "e1", market: "Over/Under", selection: "Home" }),
      makeLine({ event_id: "e1", market: "Vinner", selection: "Away" }),
    ];
    expect(dedupeOddsLines(lines)).toHaveLength(3);
  });

  it("does not collapse same market/selection across events", () => {
    const lines = [
      makeLine({ event_id: "e1", market: "Vinner", selection: "Home" }),
      makeLine({ event_id: "e2", market: "Vinner", selection: "Home" }),
    ];
    expect(dedupeOddsLines(lines)).toHaveLength(2);
  });

  it("is stable / source-order: later duplicates dropped", () => {
    const a = makeLine({ event_id: "e1", market: "M", selection: "S", id: "first", decimal_odds: 2.1 });
    const b = makeLine({ event_id: "e1", market: "M", selection: "S", id: "second", decimal_odds: 2.2 });
    const out = dedupeOddsLines([a, b]);
    expect(out).toEqual([a]);
  });

  it("returns empty for empty input", () => {
    expect(dedupeOddsLines([])).toEqual([]);
  });
});

describe("parseOddsStructuredJson dedupe + counts", () => {
  const duplicateEvents: OddsEvent[] = [
    {
      idfoevent: "demo-1",
      event: "Viking - Sandefjord",
      sport: "Football",
      competition: "Norge - Eliteserien",
      kickoff: "2026-07-18 18:00",
      kickoff_iso: "2026-07-18T18:00:00+02:00",
      home: "Viking",
      away: "Sandefjord",
      markets: [
        {
          market: "Vinner",
          outcomes: [
            { outcome: "Viking", odds: 1.28 },
            { outcome: "Viking", odds: 1.30 }, // duplicate selection, different odds
            { outcome: "Uavgjort", odds: 5.7 },
          ],
        },
      ],
    },
    {
      idfoevent: "demo-2",
      event: "AIK - GAIS",
      sport: "Football",
      competition: "Sverige - Allsvenskan",
      kickoff: "2026-07-18 15:00",
      kickoff_iso: "2026-07-18T15:00:00+02:00",
      home: "AIK",
      away: "GAIS",
      markets: [
        {
          market: "Vinner",
          outcomes: [{ outcome: "AIK", odds: 2.0 }],
        },
      ],
    },
  ];

  it("dedupes flattened lines and recomputes n_lines / n_events", () => {
    const raw = JSON.stringify(duplicateEvents);
    const flat = flattenEvents(duplicateEvents);
    expect(flat.length).toBe(4); // 3 + 1 before dedupe

    const col = parseOddsStructuredJson(raw, { source: "test.json" });
    expect(col.n_lines).toBe(3); // Viking, Uavgjort, AIK
    expect(col.n_events).toBe(2);
    expect(col.lines).toHaveLength(3);
    // first odds for Viking kept
    const viking = col.lines.find((l) => l.event_id === "demo-1" && l.selection === "Viking");
    expect(viking?.decimal_odds).toBe(1.28);
  });

  it("n_events is unique event_id count from lines", () => {
    const raw = JSON.stringify(duplicateEvents);
    const col = parseOddsStructuredJson(raw);
    const unique = new Set(col.lines.map((l) => l.event_id)).size;
    expect(col.n_events).toBe(unique);
    expect(col.n_lines).toBe(col.lines.length);
  });

  it("extract1x2 maps Viking / Uavgjort from this fixture (no away leg)", () => {
    const col = parseOddsStructuredJson(JSON.stringify(duplicateEvents));
    const viking = col.lines.filter((l) => l.event_id === "demo-1");
    const x12 = extract1x2(viking);
    expect(x12.one?.selection).toBe("Viking");
    expect(x12.one?.decimal_odds).toBe(1.28);
    expect(x12.draw?.selection).toBe("Uavgjort");
    expect(x12.two).toBeUndefined();
  });
});

describe("extract1x2 Viking / Uavgjort", () => {
  it("maps Vinner Viking / Uavgjort / Sandefjord and ignores handicap Uavgjort", () => {
    const viking = flattenEvents(DEMO_ODDS_STRUCTURED).filter(
      (l) => l.event_id === "demo-1"
    );
    const x12 = extract1x2(viking);
    expect(x12.one?.selection).toBe("Viking");
    expect(x12.one?.decimal_odds).toBe(1.28);
    expect(x12.draw?.selection).toBe("Uavgjort");
    expect(x12.draw?.decimal_odds).toBe(5.7);
    expect(x12.two?.selection).toBe("Sandefjord");
    expect(x12.two?.decimal_odds).toBe(8.8);
    expect(x12.draw?.market).toBe("Vinner");
  });
});
