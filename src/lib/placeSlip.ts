/**
 * PLACE_THESE vs open-book join — display only, no invented remaining-risk.
 */
import type { ShortlistCard } from "@/lib/capital";
import type { Bet } from "@/types";

/** Same join Dashboard / featuredEvent already used: betId, else lowercase match+selection. */
export function resolveLedger(
  card: ShortlistCard,
  bets: Bet[]
): Bet | undefined {
  return (
    (card.betId && bets.find((b) => b.bet_id === card.betId)) ||
    bets.find(
      (b) =>
        (b.match || "").toLowerCase() === card.match.toLowerCase() &&
        (b.selection || "").toLowerCase() === card.selection.toLowerCase()
    )
  );
}

export function isPendingResult(result: string | null | undefined): boolean {
  const r = String(result || "").toLowerCase().replace(/\s|_/g, "");
  return r === "pending";
}

export function isConfirmedPlacedResult(
  result: string | null | undefined
): boolean {
  const r = String(result || "").toLowerCase().replace(/\s|_/g, "");
  return r === "confirmedplaced";
}

function betById(bets: Bet[], id: string): Bet | undefined {
  return bets.find((b) => String(b.bet_id) === String(id));
}

/** Markdown ids that are missing from the book or no longer open (not Pending/ConfirmedPlaced). */
export function stalePlaceIds(placeIds: string[], bets: Bet[]): string[] {
  return placeIds.filter((id) => {
    const bet = betById(bets, id);
    if (!bet) return true;
    return (
      !isPendingResult(bet.result) && !isConfirmedPlacedResult(bet.result)
    );
  });
}

/** True only when every slip row has a ledger ticket that is not still Pending. */
export function allPlaceRowsAcked(
  cards: Array<{ betId: string | null }>,
  bets: Bet[]
): boolean {
  if (!cards.length) return false;
  return cards.every((c) => {
    if (!c.betId) return false;
    const bet = betById(bets, c.betId);
    if (!bet) return false;
    return !isPendingResult(bet.result);
  });
}

/** Kickoff only when a real KO field/token exists — ledger `date` is not KO. */
export function kickoffLabel(b: Bet): string | null {
  const extra = b.kickoff ?? b.kickoff_iso ?? b.ko ?? b["kick-off"];
  if (typeof extra === "string" && extra.trim()) return extra.trim();
  const m = String(b.notes || "").match(/kick[-_]?off\s*[:=]\s*([^\s;]+)/i);
  if (m) return m[1];
  return null;
}
