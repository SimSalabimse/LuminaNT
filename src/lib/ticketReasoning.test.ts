import { describe, expect, it } from "vitest";
import type { ShortlistCard } from "@/lib/capital";
import type { Bet, ReasoningChain } from "@/types";
import {
  buildTicketReasoning,
  isTodayOslo,
  ticketReasoningHeader,
  TICKET_REASONING_CAP,
  TICKET_REASONING_EMPTY,
  TICKET_REASONING_NO_WHY,
} from "./ticketReasoning";

const NOW = new Date("2026-08-15T12:00:00+02:00");

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "match" | "result">
): Bet {
  return {
    bet_id: partial.bet_id,
    date: partial.date ?? "2026-08-15",
    match: partial.match,
    selection: partial.selection ?? "Home",
    decimal_odds: partial.decimal_odds ?? 1.8,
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
  };
}

function card(
  partial: Partial<ShortlistCard> & Pick<ShortlistCard, "match" | "selection">
): ShortlistCard {
  return {
    id: partial.id ?? partial.betId ?? "c1",
    match: partial.match,
    selection: partial.selection,
    odds: partial.odds ?? 1.8,
    stake: partial.stake ?? 10,
    ev: partial.ev ?? null,
    grade: partial.grade ?? "",
    band: partial.band ?? "",
    pModel: partial.pModel ?? null,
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

describe("ticketReasoningHeader", () => {
  it("is n of cap with cap always 4", () => {
    expect(ticketReasoningHeader(4)).toBe("4 of 4");
    expect(ticketReasoningHeader(1)).toBe("1 of 4");
    expect(ticketReasoningHeader(1, TICKET_REASONING_CAP)).toBe("1 of 4");
    expect(ticketReasoningHeader(0)).toBeNull();
    expect(ticketReasoningHeader(4)).not.toBe("3 of 4");
    expect(ticketReasoningHeader(1)).not.toBe("1 of 1");
  });
});

describe("buildTicketReasoning", () => {
  it("orders PLACE_THESE then Pending then today's ConfirmedPlaced", () => {
    const place = [
      card({
        id: "p1",
        betId: "p1",
        match: "Place vs A",
        selection: "Place",
        notes: "Skills like the home side.",
      }),
    ];
    const bets = [
      bet({
        bet_id: "old",
        match: "Old vs Y",
        selection: "Old",
        result: "ConfirmedPlaced",
        date: "2026-08-14",
        updated_at: "2026-08-14T18:00:00+02:00",
      }),
      bet({
        bet_id: "today",
        match: "Today vs Z",
        selection: "Today",
        result: "ConfirmedPlaced",
        date: "2026-08-15",
        updated_at: "2026-08-15T10:00:00+02:00",
        notes: "Confirmed today.",
      }),
      bet({
        bet_id: "pend",
        match: "Pend vs B",
        selection: "Pend",
        result: "Pending",
        notes: "Open pending ticket.",
      }),
      bet({
        bet_id: "p1",
        match: "Place vs A",
        selection: "Place",
        result: "Pending",
        notes: "Ledger note for place.",
      }),
      bet({
        bet_id: "win",
        match: "Won vs W",
        selection: "Won",
        result: "Win",
      }),
    ];
    const rows = buildTicketReasoning(place, bets, null, NOW);
    expect(rows.map((r) => r.betId)).toEqual(["p1", "pend", "today"]);
  });

  it("caps at 4 in cascade order", () => {
    const place = [
      card({ betId: "a", match: "A vs 1", selection: "A" }),
      card({ betId: "b", match: "B vs 2", selection: "B" }),
    ];
    const bets = [
      bet({ bet_id: "a", match: "A vs 1", selection: "A", result: "Pending" }),
      bet({ bet_id: "b", match: "B vs 2", selection: "B", result: "Pending" }),
      bet({ bet_id: "c", match: "C vs 3", selection: "C", result: "Pending" }),
      bet({ bet_id: "d", match: "D vs 4", selection: "D", result: "Pending" }),
      bet({ bet_id: "e", match: "E vs 5", selection: "E", result: "Pending" }),
      bet({
        bet_id: "f",
        match: "F vs 6",
        selection: "F",
        result: "ConfirmedPlaced",
        date: "2026-08-15",
        updated_at: "2026-08-15T09:00:00+02:00",
      }),
    ];
    const rows = buildTicketReasoning(place, bets, null, NOW);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.betId)).toEqual(["a", "b", "c", "d"]);
    expect(ticketReasoningHeader(rows.length)).toBe("4 of 4");
  });

  it("includes PLACE_THESE with a null ledger", () => {
    const place = [
      card({
        id: "orphan",
        betId: null,
        match: "Orphan vs X",
        selection: "Orphan",
        notes: "Card-only skills note.",
      }),
    ];
    const rows = buildTicketReasoning(place, [], null, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].match).toBe("Orphan vs X");
    expect(rows[0].why).toBe("Card-only skills note.");
    expect(ticketReasoningHeader(rows.length)).toBe("1 of 4");
  });

  it("skips PLACE_THESE whose ledger is settled, abandoned, or older Confirmed", () => {
    const place = [
      card({ betId: "w", match: "W vs 1", selection: "W" }),
      card({ betId: "ab", match: "Ab vs 2", selection: "Ab" }),
      card({ betId: "oldc", match: "OldC vs 3", selection: "OldC" }),
    ];
    const bets = [
      bet({ bet_id: "w", match: "W vs 1", selection: "W", result: "Win" }),
      bet({
        bet_id: "ab",
        match: "Ab vs 2",
        selection: "Ab",
        result: "Abandoned",
      }),
      bet({
        bet_id: "oldc",
        match: "OldC vs 3",
        selection: "OldC",
        result: "ConfirmedPlaced",
        date: "2026-08-10",
        updated_at: "2026-08-10T12:00:00+02:00",
      }),
    ];
    expect(buildTicketReasoning(place, bets, null, NOW)).toEqual([]);
  });

  it("keeps PLACE_THESE ConfirmedPlaced when isTodayOslo", () => {
    const place = [
      card({ betId: "c1", match: "C vs D", selection: "C" }),
    ];
    const bets = [
      bet({
        bet_id: "c1",
        match: "C vs D",
        selection: "C",
        result: "ConfirmedPlaced",
        date: "2026-08-15",
        updated_at: "2026-08-15T08:00:00+02:00",
        notes: "Placed this morning.",
      }),
    ];
    const rows = buildTicketReasoning(place, bets, null, NOW);
    expect(rows.map((r) => r.betId)).toEqual(["c1"]);
    expect(isTodayOslo(bets[0], NOW)).toBe(true);
  });

  it("does not duplicate a Pending already listed from PLACE_THESE", () => {
    const place = [card({ betId: "p1", match: "A vs B", selection: "A" })];
    const bets = [
      bet({ bet_id: "p1", match: "A vs B", selection: "A", result: "Pending" }),
    ];
    const rows = buildTicketReasoning(place, bets, null, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].betId).toBe("p1");
  });

  it("uses ticketInsight then card notes then fallback; never invents p_model prose", () => {
    const chains: ReasoningChain[] = [
      {
        reasoning_chain_id: "rc1",
        bet_id: "with-chain",
        match: "Chain vs X",
        selection: "Chain",
        kind: "pick",
        summary: "Clear mid-odds totals edge.",
      },
    ];
    const place = [
      card({
        betId: "with-chain",
        match: "Chain vs X",
        selection: "Chain",
        notes: "Card notes should lose to the chain.",
      }),
      card({
        betId: "card-only",
        match: "Card vs Y",
        selection: "Card",
        notes: "First card sentence. Second is ignored.",
        pModel: 0.71,
      }),
      card({
        betId: "bare",
        match: "Bare vs Z",
        selection: "Bare",
        pModel: 0.62,
      }),
    ];
    const bets = [
      bet({
        bet_id: "with-chain",
        match: "Chain vs X",
        selection: "Chain",
        result: "Pending",
      }),
    ];
    const rows = buildTicketReasoning(place, bets, chains, NOW);
    expect(rows[0].why).toBe("Clear mid-odds totals edge.");
    expect(rows[1].why).toBe("First card sentence.");
    expect(rows[2].why).toBe(TICKET_REASONING_NO_WHY);
    expect(rows[2].pModel).toBe(0.62);
    expect(rows[2].why).not.toMatch(/p_model|implied|likes the/i);
    expect(TICKET_REASONING_EMPTY).not.toMatch(/\brecommend/i);
    expect(TICKET_REASONING_NO_WHY).not.toMatch(/\brecommend/i);
  });

  it("empty set has no header count", () => {
    const rows = buildTicketReasoning([], [], null, NOW);
    expect(rows).toHaveLength(0);
    expect(ticketReasoningHeader(rows.length)).toBeNull();
    expect(TICKET_REASONING_EMPTY).toContain("PLACE_THESE");
    expect(TICKET_REASONING_EMPTY).not.toMatch(/\brecommend/i);
  });
});
