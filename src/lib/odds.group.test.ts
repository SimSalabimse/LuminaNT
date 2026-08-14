/**
 * Unit tests for groupOddsByMatch (match-grouped board mode).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  PRIMARY_MARKET_RE,
  collectionStaleReason,
  extract1x2,
  formatOsloKickoff,
  groupOddsByMatch,
  liveOddsFeedRows,
  matchKey,
  upcomingMatchRows,
} from "./odds";
import type { OddsLine } from "@/types";

const here = dirname(fileURLToPath(import.meta.url));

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

describe("PRIMARY_MARKET_RE + extract1x2", () => {
  it("exports the winner-style regex used by groupOddsByMatch", () => {
    expect(PRIMARY_MARKET_RE.test("Vinner")).toBe(true);
    expect(PRIMARY_MARKET_RE.test("1X2")).toBe(true);
    expect(PRIMARY_MARKET_RE.test("Match Winner")).toBe(true);
    expect(PRIMARY_MARKET_RE.test("Match Result")).toBe(true);
    expect(PRIMARY_MARKET_RE.test("Handikap 3-veis 0:1")).toBe(false);
  });

  it("maps 1 / X / 2 tokens on a 1X2 market", () => {
    const x12 = extract1x2([
      makeLine({ event_id: "e1", market: "1X2", selection: "1", decimal_odds: 1.9 }),
      makeLine({ event_id: "e1", market: "1X2", selection: "X", decimal_odds: 3.4 }),
      makeLine({ event_id: "e1", market: "1X2", selection: "2", decimal_odds: 4.1 }),
    ]);
    expect(x12.one?.decimal_odds).toBe(1.9);
    expect(x12.draw?.decimal_odds).toBe(3.4);
    expect(x12.two?.decimal_odds).toBe(4.1);
  });

  it("maps Hjemme / Uavgjort / Borte and Hjemmeseier / Borteseier", () => {
    const nb = extract1x2([
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Hjemme",
        home: "A",
        away: "B",
      }),
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Uavgjort",
        home: "A",
        away: "B",
      }),
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Borte",
        home: "A",
        away: "B",
      }),
    ]);
    expect(nb.one?.selection).toBe("Hjemme");
    expect(nb.draw?.selection).toBe("Uavgjort");
    expect(nb.two?.selection).toBe("Borte");

    const long = extract1x2([
      makeLine({ event_id: "e2", market: "Vinner", selection: "Hjemmeseier" }),
      makeLine({ event_id: "e2", market: "Vinner", selection: "Borteseier" }),
    ]);
    expect(long.one?.selection).toBe("Hjemmeseier");
    expect(long.two?.selection).toBe("Borteseier");
    expect(long.draw).toBeUndefined();
  });

  it("maps home / Draw / away tokens and team names", () => {
    const tokens = extract1x2([
      makeLine({ event_id: "e1", market: "Match Winner", selection: "home" }),
      makeLine({ event_id: "e1", market: "Match Winner", selection: "Draw" }),
      makeLine({ event_id: "e1", market: "Match Winner", selection: "away" }),
    ]);
    expect(tokens.one?.selection).toBe("home");
    expect(tokens.draw?.selection).toBe("Draw");
    expect(tokens.two?.selection).toBe("away");

    const names = extract1x2([
      makeLine({
        event_id: "e2",
        market: "Vinner",
        selection: "Viking",
        home: "Viking",
        away: "Sandefjord",
      }),
      makeLine({
        event_id: "e2",
        market: "Vinner",
        selection: "Sandefjord",
        home: "Viking",
        away: "Sandefjord",
      }),
    ]);
    expect(names.one?.selection).toBe("Viking");
    expect(names.two?.selection).toBe("Sandefjord");
  });

  it("ignores non-primary markets and omits missing legs", () => {
    const x12 = extract1x2([
      makeLine({
        event_id: "e1",
        market: "Handikap 3-veis 0:1",
        selection: "Uavgjort -1",
      }),
      makeLine({
        event_id: "e1",
        market: "Totalt antall mål",
        selection: "1",
      }),
      makeLine({
        event_id: "e1",
        market: "Vinner",
        selection: "Viking",
        home: "Viking",
        away: "Sandefjord",
      }),
    ]);
    expect(x12.one?.selection).toBe("Viking");
    expect(x12.draw).toBeUndefined();
    expect(x12.two).toBeUndefined();
  });

  it("does not map O/U or BTTS — callers use a display-only fallback", () => {
    expect(PRIMARY_MARKET_RE.test("Totalt antall mål - Over/Under 2.5")).toBe(
      false
    );
    expect(PRIMARY_MARKET_RE.test("Both teams to score")).toBe(false);
    expect(PRIMARY_MARKET_RE.test("Begge lag scorer")).toBe(false);

    const ou = extract1x2([
      makeLine({
        event_id: "e1",
        market: "Totalt antall mål - Over/Under 2.5",
        selection: "Over 2.5",
        decimal_odds: 1.85,
      }),
      makeLine({
        event_id: "e1",
        market: "Totalt antall mål - Over/Under 2.5",
        selection: "Under 2.5",
        decimal_odds: 1.95,
      }),
    ]);
    expect(ou).toEqual({});

    const btts = extract1x2([
      makeLine({
        event_id: "e2",
        market: "Both teams to score",
        selection: "Yes",
        decimal_odds: 1.9,
      }),
      makeLine({
        event_id: "e2",
        market: "Begge lag scorer",
        selection: "No",
        decimal_odds: 1.85,
      }),
    ]);
    expect(btts).toEqual({});
  });

  it("maps two-way Vinner via home/away names (real 1/2, not fallback)", () => {
    const x12 = extract1x2([
      makeLine({
        event_id: "e6",
        market: "Vinner",
        selection: "Sinner",
        home: "Sinner",
        away: "Alcaraz",
        sport: "Tennis",
        decimal_odds: 1.58,
      }),
      makeLine({
        event_id: "e6",
        market: "Vinner",
        selection: "Alcaraz",
        home: "Sinner",
        away: "Alcaraz",
        sport: "Tennis",
        decimal_odds: 2.38,
      }),
    ]);
    expect(x12.one?.selection).toBe("Sinner");
    expect(x12.two?.selection).toBe("Alcaraz");
    expect(x12.draw).toBeUndefined();
  });
});

describe("collectionStaleReason", () => {
  const now = new Date("2026-08-13T15:00:00+02:00");

  it("returns null without a snapshot", () => {
    expect(collectionStaleReason(null, now)).toBeNull();
  });

  it("flags a collection day before Oslo today", () => {
    expect(
      collectionStaleReason({ odds_window: { day: "2026-08-12" } }, now)
    ).toBe("Stale collection");
  });

  it("flags an ended same-day window", () => {
    expect(
      collectionStaleReason(
        { odds_window: { day: "2026-08-13", to: "14:00" } },
        now
      )
    ).toBe("Window ended");
  });

  it("flags collected_at older than the last desk-run collect", () => {
    expect(
      collectionStaleReason(
        {
          odds_window: { day: "2026-08-13", to: "22:00" },
          odds_collected_at: "2026-08-13T10:00:00+02:00",
          desk_run_events: [
            { stage: "collect", ts: "2026-08-13T12:00:00+02:00" },
          ],
        },
        now
      )
    ).toBe("Stale vs desk-run");
  });

  it("is fresh when day is today and collect is not newer", () => {
    expect(
      collectionStaleReason(
        {
          odds_window: { day: "2026-08-13", to: "22:00" },
          odds_collected_at: "2026-08-13T14:00:00+02:00",
          desk_run_events: [
            { stage: "collect", ts: "2026-08-13T14:00:00+02:00" },
          ],
        },
        now
      )
    ).toBeNull();
  });
});

describe("formatOsloKickoff", () => {
  it("formats parseable ISO in Europe/Oslo (not local labeled Oslo)", () => {
    const line = makeLine({
      event_id: "e1",
      market: "Vinner",
      selection: "A",
      kickoff_iso: "2026-07-18T18:00:00+02:00",
    });
    const today = formatOsloKickoff(line, new Date("2026-07-18T12:00:00+02:00"));
    expect(today.primary.replace(".", ":")).toBe("18:00");
    expect(today.secondary).toBe("Today");

    const later = formatOsloKickoff(line, new Date("2026-07-19T12:00:00+02:00"));
    expect(later.primary.replace(".", ":")).toBe("18:00");
    expect(later.secondary).not.toBe("Today");
    expect(later.secondary).toMatch(/18/);
  });

  it("falls back to raw kickoff when unparseable", () => {
    const line = makeLine({
      event_id: "e1",
      market: "Vinner",
      selection: "A",
      kickoff: "TBD",
      kickoff_iso: "",
    });
    expect(formatOsloKickoff(line).primary).toBe("TBD");
  });
});

describe("upcomingMatchRows", () => {
  const now = new Date("2026-07-18T16:00:00+02:00");

  it("returns next 6 parseable kickoffs and skips >5 min past", () => {
    const lines = [
      makeLine({
        event_id: "past",
        match: "Old vs Gone",
        market: "Vinner",
        selection: "Old",
        kickoff_iso: "2026-07-18T15:50:00+02:00",
      }),
      makeLine({
        event_id: "grace",
        match: "Grace vs In",
        market: "Vinner",
        selection: "Grace",
        kickoff_iso: "2026-07-18T15:56:00+02:00",
      }),
      ...[1, 2, 3, 4, 5, 6, 7].map((n) =>
        makeLine({
          event_id: `f${n}`,
          match: `F${n} vs X`,
          market: "Vinner",
          selection: `F${n}`,
          kickoff_iso: `2026-07-18T${String(16 + n).padStart(2, "0")}:00:00+02:00`,
        })
      ),
    ];
    const rows = upcomingMatchRows(lines, 6, now);
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.event_id)).toEqual([
      "grace",
      "f1",
      "f2",
      "f3",
      "f4",
      "f5",
    ]);
  });

  it("omits events without a parseable kickoff", () => {
    const rows = upcomingMatchRows(
      [
        makeLine({
          event_id: "no-ko",
          market: "Vinner",
          selection: "A",
          kickoff: "",
          kickoff_iso: "",
        }),
      ],
      6,
      now
    );
    expect(rows).toEqual([]);
  });
});

describe("liveOddsFeedRows", () => {
  const now = new Date("2026-07-18T16:00:00+02:00");

  it("puts considered matches first, then upcoming", () => {
    const lines = [
      makeLine({
        event_id: "late",
        match: "Late vs Side",
        market: "Vinner",
        selection: "Late",
        kickoff_iso: "2026-07-18T20:00:00+02:00",
      }),
      makeLine({
        event_id: "soon",
        match: "Soon vs Next",
        market: "Vinner",
        selection: "Soon",
        kickoff_iso: "2026-07-18T17:00:00+02:00",
      }),
    ];
    const rows = liveOddsFeedRows(lines, ["Late vs Side"], 8, now);
    expect(rows.map((r) => r.event_id)).toEqual(["late", "soon"]);
    expect(matchKey("Late – Side")).toBe("late vs side");
  });
});

describe("Home feed mark + KO law", () => {
  const board = readFileSync(
    join(here, "../components/gold/CommandHomeBoard.tsx"),
    "utf8"
  );
  const featured = readFileSync(
    join(here, "../components/gold/FeaturedEventCard.tsx"),
    "utf8"
  );
  const chip = readFileSync(
    join(here, "../components/gold/OsloKoChip.tsx"),
    "utf8"
  );

  it("deletes the 58px KO chip and uses OsloKoChip", () => {
    expect(board).not.toMatch(/w-\[58px\]/);
    expect(board).toContain("OsloKoChip");
    expect(board).toContain("row.kickoff_iso || row.kickoff");
    expect(chip).toContain("min-w-[96px]");
  });

  it("does not construct fallbackPlate for team/player names", () => {
    const live = board.slice(
      board.indexOf("export function LiveOddsFeed"),
      board.indexOf("export function MarketWatch")
    );
    expect(live).not.toContain("fallbackPlate");
    expect(live).toContain("size={28}");
    expect(board).toMatch(/kind="league"[\s\S]*?fallbackPlate/);
  });

  it("InertOneXTwo has a display-only fallback when extract1x2 is empty", () => {
    expect(featured).toContain("fallback");
    expect(featured).toContain("fallback.selection || fallback.market");
  });
});
