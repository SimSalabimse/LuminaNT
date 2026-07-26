/**
 * Unit tests for groupOddsByMatch (match-grouped board mode).
 */
import { describe, expect, it } from "vitest";
import { groupOddsByMatch } from "./odds";
import type { OddsLine } from "@/types";

function makeLine(
  partial: Partial<OddsLine> &
    Pick<OddsLine, "event_id" | "market" | "selection">
): OddsLine {
  return {
    id:
      partial.id ??
      `${partial.event_id}|${partial.market}|${partial.selection}|${partial.decimal_odds ?? 2}`,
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
    selection_label:
      partial.selection_label ?? `${partial.market}: ${partial.selection}`,
    decimal_odds: partial.decimal_odds ?? 2.0,
    implied_prob: partial.implied_prob ?? 0.5,
  };
}

describe("groupOddsByMatch", () => {
  it("returns empty for empty input", () => {
    expect(groupOddsByMatch([])).toEqual([]);
  });

  it("groups multi-market event into one match row with +N lineCount", () => {
    const lines = [
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Home",
        decimal_odds: 1.5,
        kickoff_iso: "2026-07-18T18:00:00+02:00",
      }),
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Away",
        decimal_odds: 4.0,
        kickoff_iso: "2026-07-18T18:00:00+02:00",
      }),
      makeLine({
        event_id: "e1",
        market: "Over/Under 2.5",
        selection: "Over",
        decimal_odds: 1.8,
        kickoff_iso: "2026-07-18T18:00:00+02:00",
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_id).toBe("e1");
    expect(rows[0].lineCount).toBe(3);
    expect(rows[0].marketCount).toBe(2);
    expect(rows[0].primary.market).toBe("Vinner");
    expect(rows[0].primary.selection).toBe("Home");
  });

  it("prefers Vinner / 1X2 / match winner markets as primary", () => {
    const lines = [
      makeLine({
        event_id: "e1",
        market: "Totalt antall mål",
        selection: "Over",
        decimal_odds: 1.9,
      }),
      makeLine({
        event_id: "e1",
        market: "1X2",
        selection: "Draw",
        decimal_odds: 3.2,
      }),
      makeLine({
        event_id: "e1",
        market: "Handikap",
        selection: "Home -1",
        decimal_odds: 2.1,
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows[0].primary.market).toBe("1X2");
    expect(rows[0].primary.selection).toBe("Draw");
  });

  it("matches match winner / match result market names", () => {
    const a = groupOddsByMatch([
      makeLine({ event_id: "e1", market: "Totals", selection: "O" }),
      makeLine({ event_id: "e1", market: "Match Winner", selection: "Home" }),
    ]);
    expect(a[0].primary.market).toBe("Match Winner");

    const b = groupOddsByMatch([
      makeLine({ event_id: "e2", market: "Spread", selection: "A" }),
      makeLine({ event_id: "e2", market: "Match Result", selection: "Away" }),
    ]);
    expect(b[0].primary.market).toBe("Match Result");
  });

  it("falls back to first line in group order when no winner market", () => {
    const lines = [
      makeLine({
        event_id: "e1",
        market: "Totalt antall mål",
        selection: "Over",
        id: "first",
      }),
      makeLine({
        event_id: "e1",
        market: "Handikap",
        selection: "Home",
        id: "second",
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows[0].primary.id).toBe("first");
  });

  it("sorts match rows by kickoff then match name", () => {
    const lines = [
      makeLine({
        event_id: "late",
        match: "Z vs Y",
        market: "Vinner",
        selection: "Z",
        kickoff_iso: "2026-07-18T20:00:00+02:00",
      }),
      makeLine({
        event_id: "early",
        match: "A vs B",
        market: "Vinner",
        selection: "A",
        kickoff_iso: "2026-07-18T15:00:00+02:00",
      }),
      makeLine({
        event_id: "mid",
        match: "M vs N",
        market: "Vinner",
        selection: "M",
        kickoff_iso: "2026-07-18T18:00:00+02:00",
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows.map((r) => r.event_id)).toEqual(["early", "mid", "late"]);
  });

  it("produces one row per distinct event_id", () => {
    const lines = [
      makeLine({ event_id: "e1", market: "Vinner", selection: "H" }),
      makeLine({ event_id: "e2", market: "Vinner", selection: "H" }),
      makeLine({ event_id: "e1", market: "OU", selection: "O" }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows).toHaveLength(2);
    const ids = rows.map((r) => r.event_id).sort();
    expect(ids).toEqual(["e1", "e2"]);
  });

  it("sorts lines within row by market then odds", () => {
    const lines = [
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Away",
        decimal_odds: 5.0,
      }),
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Home",
        decimal_odds: 1.4,
      }),
      makeLine({
        event_id: "e1",
        market: "OU",
        selection: "Over",
        decimal_odds: 1.9,
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows[0].lines.map((l) => `${l.market}|${l.selection}`)).toEqual([
      "OU|Over",
      "Vinner|Home",
      "Vinner|Away",
    ]);
  });

  it("falls back group key when event_id empty (slug of match)", () => {
    const lines = [
      makeLine({
        event_id: "",
        match: "Foo vs Bar",
        market: "Vinner",
        selection: "Foo",
      }),
      makeLine({
        event_id: "",
        match: "Foo vs Bar",
        market: "OU",
        selection: "Over",
      }),
    ];
    const rows = groupOddsByMatch(lines);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_id).toBeTruthy();
    expect(rows[0].lineCount).toBe(2);
  });
});
