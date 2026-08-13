/**
 * Table-driven pickFeaturedEvent fixtures from the Gold Desk spec.
 */
import { describe, expect, it } from "vitest";
import type { ShortlistCard } from "@/lib/capital";
import {
  canAbandonFeatured,
  canAckFeatured,
  pickFeaturedEvent,
} from "./featuredEvent";
import { flattenEvents, DEMO_ODDS_STRUCTURED } from "./odds";
import type { Bet, OddsLine } from "@/types";

const NOW = new Date("2026-08-13T12:00:00+02:00");

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "match" | "result">
): Bet {
  return {
    bet_id: partial.bet_id,
    date: partial.date ?? "2026-08-13",
    match: partial.match,
    selection: partial.selection ?? "Viking",
    decimal_odds: partial.decimal_odds ?? 1.28,
    stake_nok: partial.stake_nok ?? 10,
    result: partial.result,
    p_l_nok: partial.p_l_nok ?? 0,
    payout_nok: partial.payout_nok ?? 0,
    sport: partial.sport ?? "Football",
    market_type: partial.market_type ?? "Vinner",
    odds_band: partial.odds_band ?? "",
    research_grade: partial.research_grade ?? "",
    phase: partial.phase ?? "",
    notes: partial.notes ?? "",
    source: partial.source ?? "",
    created_at: partial.created_at ?? "",
    updated_at: partial.updated_at ?? "",
    event_id: partial.event_id,
    kickoff: partial.kickoff,
    kickoff_iso: partial.kickoff_iso,
  };
}

function card(
  partial: Partial<ShortlistCard> & Pick<ShortlistCard, "match" | "selection">
): ShortlistCard {
  return {
    id: partial.id ?? "c1",
    match: partial.match,
    selection: partial.selection,
    odds: partial.odds ?? 1.28,
    stake: partial.stake ?? 10,
    ev: partial.ev ?? 0.04,
    grade: partial.grade ?? "",
    band: partial.band ?? "",
    pModel: partial.pModel ?? 0.62,
    sizeMode: partial.sizeMode ?? null,
    unit: partial.unit ?? null,
    rules: partial.rules ?? null,
    betId: partial.betId ?? null,
    result: partial.result ?? null,
    status: partial.status ?? "open",
    statusReason: partial.statusReason ?? "",
    notes: partial.notes ?? "",
    sport: partial.sport,
  };
}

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

const vikingCollection = flattenEvents(DEMO_ODDS_STRUCTURED).filter(
  (l) => l.event_id === "demo-1"
);

const pendingViking = bet({
  bet_id: "b1",
  match: "Viking vs Sandefjord",
  selection: "Viking",
  result: "Pending",
  event_id: "demo-1",
});

const pendingCard = card({
  match: "Viking vs Sandefjord",
  selection: "Viking",
  betId: "b1",
});

const confirmedOpen = bet({
  bet_id: "open-1",
  match: "AIK vs GAIS",
  selection: "AIK",
  result: "ConfirmedPlaced",
  date: "2026-08-14",
  decimal_odds: 2.0,
});

const futureCollection = [
  makeLine({
    event_id: "soon",
    match: "AIK vs GAIS",
    home: "AIK",
    away: "GAIS",
    market: "Vinner",
    selection: "AIK",
    decimal_odds: 2.1,
    kickoff: "2026-08-13 18:00",
    kickoff_iso: "2026-08-13T18:00:00+02:00",
  }),
  makeLine({
    event_id: "soon",
    match: "AIK vs GAIS",
    home: "AIK",
    away: "GAIS",
    market: "Vinner",
    selection: "Uavgjort",
    decimal_odds: 3.4,
    kickoff: "2026-08-13 18:00",
    kickoff_iso: "2026-08-13T18:00:00+02:00",
  }),
  makeLine({
    event_id: "soon",
    match: "AIK vs GAIS",
    home: "AIK",
    away: "GAIS",
    market: "Vinner",
    selection: "GAIS",
    decimal_odds: 3.6,
    kickoff: "2026-08-13 18:00",
    kickoff_iso: "2026-08-13T18:00:00+02:00",
  }),
];

type Case = {
  name: string;
  placeCards: ShortlistCard[];
  bets: Bet[];
  collection: OddsLine[];
  openBook: Bet[];
  expect: null | {
    source: "place_these" | "collection" | "open_ticket";
    match?: string;
    oneXTwoEmpty?: boolean;
    oneSelection?: string;
    drawSelection?: string;
    twoSelection?: string;
    canAck: boolean;
    canAbandon: boolean;
  };
};

const cases: Case[] = [
  {
    name: "pending + collection hit → place_these, 1X2 from collection",
    placeCards: [pendingCard],
    bets: [pendingViking],
    collection: vikingCollection,
    openBook: [],
    expect: {
      source: "place_these",
      match: "Viking vs Sandefjord",
      oneSelection: "Viking",
      drawSelection: "Uavgjort",
      twoSelection: "Sandefjord",
      canAck: true,
      canAbandon: true,
    },
  },
  {
    name: "pending + no collection → place_these, oneXTwo empty",
    placeCards: [pendingCard],
    bets: [pendingViking],
    collection: [],
    openBook: [],
    expect: {
      source: "place_these",
      oneXTwoEmpty: true,
      canAck: true,
      canAbandon: true,
    },
  },
  {
    name: "collection only → source collection, canAck false",
    placeCards: [],
    bets: [],
    collection: futureCollection,
    openBook: [],
    expect: {
      source: "collection",
      match: "AIK vs GAIS",
      oneSelection: "AIK",
      drawSelection: "Uavgjort",
      twoSelection: "GAIS",
      canAck: false,
      canAbandon: false,
    },
  },
  {
    name: "open ticket only → source open_ticket",
    placeCards: [],
    bets: [confirmedOpen],
    collection: [],
    openBook: [confirmedOpen],
    expect: {
      source: "open_ticket",
      match: "AIK vs GAIS",
      oneXTwoEmpty: true,
      canAck: false,
      canAbandon: true,
    },
  },
  {
    name: "empty → null",
    placeCards: [],
    bets: [],
    collection: [],
    openBook: [],
    expect: null,
  },
];

describe("pickFeaturedEvent", () => {
  it.each(cases)("$name", (row) => {
    const ev = pickFeaturedEvent(
      row.placeCards,
      row.bets,
      row.collection,
      row.openBook,
      NOW
    );
    if (!row.expect) {
      expect(ev).toBeNull();
      return;
    }
    expect(ev).not.toBeNull();
    expect(ev!.source).toBe(row.expect.source);
    if (row.expect.match) expect(ev!.match).toBe(row.expect.match);
    if (row.expect.oneXTwoEmpty) {
      expect(ev!.oneXTwo).toEqual({});
    }
    if (row.expect.oneSelection) {
      expect(ev!.oneXTwo.one?.selection).toBe(row.expect.oneSelection);
    }
    if (row.expect.drawSelection) {
      expect(ev!.oneXTwo.draw?.selection).toBe(row.expect.drawSelection);
    }
    if (row.expect.twoSelection) {
      expect(ev!.oneXTwo.two?.selection).toBe(row.expect.twoSelection);
    }
    expect(canAckFeatured(ev!, row.bets)).toBe(row.expect.canAck);
    expect(canAbandonFeatured(ev!, row.bets)).toBe(row.expect.canAbandon);
  });

  it("skips acked PLACE_THESE and uses the first isPendingResult ledger row", () => {
    const acked = card({
      id: "c0",
      match: "Old vs Done",
      selection: "Old",
      betId: "acked",
    });
    const ev = pickFeaturedEvent(
      [acked, pendingCard],
      [
        bet({
          bet_id: "acked",
          match: "Old vs Done",
          selection: "Old",
          result: "ConfirmedPlaced",
        }),
        pendingViking,
      ],
      [],
      [],
      NOW
    );
    expect(ev?.source).toBe("place_these");
    expect(ev?.betId).toBe("b1");
  });

  it("joins ledger by lowercase match+selection when betId is missing", () => {
    const ev = pickFeaturedEvent(
      [card({ match: "Viking vs Sandefjord", selection: "Viking" })],
      [pendingViking],
      [],
      [],
      NOW
    );
    expect(ev?.source).toBe("place_these");
    expect(ev?.betId).toBe("b1");
  });

  it("joins collection by normalized match when event_id is absent", () => {
    const ledger = bet({
      bet_id: "b9",
      match: "Viking - Sandefjord",
      selection: "Viking",
      result: "Pending",
    });
    const ev = pickFeaturedEvent(
      [card({ match: "Viking - Sandefjord", selection: "Viking", betId: "b9" })],
      [ledger],
      vikingCollection,
      [],
      NOW
    );
    expect(ev?.source).toBe("place_these");
    expect(ev?.oneXTwo.draw?.selection).toBe("Uavgjort");
  });

  it("skips collection kickoffs older than now-5min", () => {
    const stale = [
      makeLine({
        event_id: "past",
        match: "Past vs Gone",
        market: "Vinner",
        selection: "Past",
        home: "Past",
        away: "Gone",
        kickoff_iso: "2026-08-13T11:50:00+02:00",
      }),
    ];
    expect(pickFeaturedEvent([], [], stale, [], NOW)).toBeNull();
    const stillLive = [
      makeLine({
        event_id: "live",
        match: "Live vs Now",
        market: "Vinner",
        selection: "Live",
        home: "Live",
        away: "Now",
        kickoff_iso: "2026-08-13T11:56:00+02:00",
      }),
    ];
    expect(pickFeaturedEvent([], [], stillLive, [], NOW)?.match).toBe(
      "Live vs Now"
    );
  });

  it("canAck is true for an open_ticket that is still Pending", () => {
    const pendingOpen = bet({
      bet_id: "p-open",
      match: "Late vs Ticket",
      selection: "Late",
      result: "Pending",
    });
    const ev = pickFeaturedEvent([], [pendingOpen], [], [pendingOpen], NOW);
    expect(ev?.source).toBe("open_ticket");
    expect(canAckFeatured(ev!, [pendingOpen])).toBe(true);
    expect(canAbandonFeatured(ev!, [pendingOpen])).toBe(true);
  });
});
