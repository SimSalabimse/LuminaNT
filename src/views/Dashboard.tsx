import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import {
  cn,
  formatNokPlain,
  isOpenRisk,
  plColor,
  resultDisplayLabel,
} from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import {
  classifyEmptySlip,
  emptySlipInputFromLedger,
} from "@/lib/emptySlip";
import {
  parsePlaceTheseMd,
  type ShortlistCard,
} from "@/lib/capital";
import { isPendingResult, stalePlaceIds } from "@/lib/placeSlip";
import { deriveRiskStatus } from "@/lib/riskStatus";
import {
  betIdsForDim,
  equityCurve,
  yesterdaySettledRows,
} from "@/lib/analytics";
import { HomeEquityChart } from "@/components/charts/HomeEquityChart";
import type { Bet } from "@/types";

function signedNok(n: number): string {
  const body = formatNokPlain(n);
  if (n > 0.005) return `+${body}`;
  return body;
}

function marketLabel(b: Bet): string {
  const sel = (b.selection || "").trim();
  if (sel) return sel;
  return (b.market_family || b.market_type || "").trim() || "—";
}

export function Dashboard() {
  const snapshot = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const runNt = useDataStore((s) => s.runNt);
  const refreshing = useDataStore((s) => s.refreshing);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const demo = useAppStore((s) => s.settings.demoMode);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const setSelectedBetId = useDataStore((s) => s.setSelectedBetId);
  const [busyId, setBusyId] = useState<string | null>(null);

  const status = useMemo(
    () => deriveRiskStatus(snapshot?.risk, snapshot?.bankroll, snapshot?.phase),
    [snapshot]
  );

  const baseline = Number(snapshot?.bankroll?.baseline_nok) || 500;

  const curve = useMemo(
    () => equityCurve(allBets, baseline, "settlement"),
    [allBets, baseline]
  );

  const yesterday = useMemo(
    () => yesterdaySettledRows(allBets),
    [allBets]
  );

  const placeCards = useMemo(() => {
    const parsed = parsePlaceTheseMd(snapshot?.place_these || "");
    return parsed.map((c) => {
      const bet =
        (c.betId && allBets.find((b) => b.bet_id === c.betId)) ||
        allBets.find(
          (b) =>
            (b.match || "").toLowerCase() === c.match.toLowerCase() &&
            (b.selection || "").toLowerCase() === c.selection.toLowerCase()
        );
      if (!bet) return c;
      return {
        ...c,
        betId: c.betId || bet.bet_id,
        result: bet.result,
        stake: bet.stake_nok || c.stake,
        status: isPendingResult(bet.result) ? "open" : c.status,
      } as ShortlistCard;
    });
  }, [snapshot?.place_these, allBets]);

  const openBook = useMemo(
    () =>
      allBets
        .filter((b) => isOpenRisk(b.result))
        .sort((a, b) => {
          const d = (a.date || "").localeCompare(b.date || "");
          if (d) return d;
          return (a.match || "").localeCompare(b.match || "");
        }),
    [allBets]
  );

  const maxOpenStake = useMemo(
    () => Math.max(0, ...openBook.map((b) => Number(b.stake_nok) || 0)),
    [openBook]
  );

  const placeIds = placeCards.map((c) => c.betId).filter(Boolean) as string[];
  const staleIds = stalePlaceIds(placeIds, allBets);

  const emptySlip = useMemo(
    () =>
      classifyEmptySlip(
        emptySlipInputFromLedger(placeCards.length === 0, snapshot?.coverage_ledger)
      ),
    [placeCards.length, snapshot?.coverage_ledger]
  );

  if (!snapshot) return null;

  const mutatorsOff = demo || !isTauri();

  const openTicket = (b: Bet) => {
    setSelectedBetId(b.bet_id);
    drillForensic({
      dim: "bet_id",
      value: b.bet_id,
      label: b.match,
      betIds: [b.bet_id],
      filterPatch: { dateFrom: "", dateTo: "" },
      targetView: "bets",
    });
  };

  const openDay = (day: string, ids: string[], label: string) => {
    if (!ids.length) return;
    drillForensic({
      dim: "date",
      value: day,
      label,
      betIds: ids,
      filterPatch: { dateFrom: "", dateTo: "" },
      targetView: "bets",
    });
  };

  const onPlaceAck = async (c: ShortlistCard) => {
    const id = c.betId;
    if (!id) {
      setError("place-ack id missing — id is not open");
      return;
    }
    const book = allBets.find((b) => String(b.bet_id) === String(id));
    if (!book) {
      setError(`${id} is not in the open book`);
      return;
    }
    if (!isPendingResult(book.result)) {
      setError("place-ack only applies to ledger Pending tickets");
      return;
    }
    if (mutatorsOff) {
      setError("CLI commands require a live tracker folder in the desktop app.");
      return;
    }
    const ok = window.confirm(
      `I placed this on NT.\n\nPlace-ack ${id}?\n${c.match} · ${c.selection}`
    );
    if (!ok) {
      setToast("Place-ack cancelled");
      return;
    }
    setBusyId(id);
    try {
      await runNt(["place-ack", "--ids", id], { skipConfirm: true });
    } finally {
      setBusyId(null);
    }
  };

  const onAbandon = async (c: ShortlistCard) => {
    const id = c.betId;
    if (!id || !isOpenRisk(c.result || "")) {
      setError("abandon only applies to Pending or ConfirmedPlaced tickets");
      return;
    }
    if (mutatorsOff) {
      setError("CLI commands require a live tracker folder in the desktop app.");
      return;
    }
    const reason = window.prompt(
      `Abandon ${id}?\n${c.match} · ${c.selection}\n\nReason required:`,
      "not_placed"
    );
    if (reason == null) {
      setToast("Abandon cancelled");
      return;
    }
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Abandon reason required");
      return;
    }
    const ok = window.confirm(
      `Abandon ${id} with reason “${trimmed}”?\nFrees open risk · P/L 0.`
    );
    if (!ok) {
      setToast("Abandon cancelled");
      return;
    }
    setBusyId(id);
    try {
      await runNt(["abandon", "--ids", id, "--reason", trimmed], {
        skipConfirm: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const yEmpty = yesterday.rows.length === 0;

  return (
    <div className="h-full min-h-0 flex gap-2 bg-[#07090e]">
      <section className="min-h-0 min-w-0 flex flex-col overflow-hidden rounded-md border border-[#1c2230] bg-[#0c1018] [flex:1.62_1_0%]">
        <div className="shrink-0 px-3 pt-2.5 pb-1">
          <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Equity
          </div>
          <div className="mt-1 font-mono text-[28px] font-medium tabular-nums leading-none tracking-tight">
            {formatNokPlain(status.equity)}
          </div>
        </div>
        <div className="min-h-0 flex-1 px-1 pb-1">
          <HomeEquityChart
            points={curve}
            baseline={baseline}
            onDayClick={(day) =>
              openDay(
                day,
                betIdsForDim(allBets, "date", day, { dateMode: "settlement" }),
                `Settlement day ${day}`
              )
            }
          />
        </div>
        <div className="shrink-0 border-t border-[#1c2230]">
          <button
            type="button"
            className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.03]"
            onClick={() =>
              openDay(
                yesterday.day,
                yesterday.rows.map((b) => b.bet_id),
                `Settlement day ${yesterday.day}`
              )
            }
          >
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              {yEmpty ? "Yesterday · no settles" : "Yesterday"}
            </span>
            <span className="flex items-baseline gap-2">
              {!yEmpty && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {yesterday.wins}–{yesterday.losses}
                </span>
              )}
              <span
                className={cn(
                  "font-mono text-[28px] font-medium tabular-nums leading-none",
                  yEmpty ? "text-muted-foreground" : plColor(yesterday.pl)
                )}
              >
                {signedNok(yesterday.pl)}
              </span>
            </span>
          </button>
          {!yEmpty && (
            <div className="max-h-[240px] overflow-auto border-t border-[#1c2230]">
              {yesterday.rows.map((b, i) => (
                <motion.button
                  key={b.bet_id}
                  type="button"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(i, 8) * 0.03 }}
                  className="flex h-[30px] w-full items-center gap-2 border-t border-[#1c2230]/80 px-3 text-left text-[13px] hover:bg-white/[0.03]"
                  onClick={() => openTicket(b)}
                >
                  <span className="min-w-0 flex-1 truncate">{b.match}</span>
                  <span
                    className={cn(
                      "shrink-0 text-[11px]",
                      plColor(Number(b.p_l_nok) || 0)
                    )}
                  >
                    {resultDisplayLabel(b.result)}
                  </span>
                  <span
                    className={cn(
                      "w-[72px] shrink-0 text-right font-mono text-[12px] tabular-nums",
                      plColor(Number(b.p_l_nok) || 0)
                    )}
                  >
                    {signedNok(Number(b.p_l_nok) || 0)}
                  </span>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="min-h-0 min-w-0 flex flex-col overflow-hidden rounded-md border border-[#1c2230] bg-[#0c1018] [flex:1_1_0%]">
        <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-[#1c2230] px-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Open
          </span>
          <div className="flex min-w-0 items-center gap-2">
            {placeCards.length === 0 && (
              <span className="truncate text-[11px] text-muted-foreground">
                {emptySlip.title}
              </span>
            )}
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {openBook.length}
            </span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {openBook.length === 0 ? (
            <p className="px-2 py-2 text-[13px] text-muted-foreground">
              No open tickets.
            </p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="sticky top-0 bg-[#0c1018]/95 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-2 py-1 text-left font-medium">Match</th>
                  <th className="px-2 py-1 text-left font-medium">Market</th>
                  <th className="px-2 py-1 text-right font-medium">Odds</th>
                  <th className="px-2 py-1 text-right font-medium">Stake</th>
                  <th className="px-2 py-1 text-left font-medium">Kickoff</th>
                  <th className="px-2 py-1 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {openBook.map((b, i) => {
                  const stake = Number(b.stake_nok) || 0;
                  const bar =
                    maxOpenStake > 0 ? Math.max(0.08, stake / maxOpenStake) : 0;
                  return (
                    <motion.tr
                      key={b.bet_id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.2, delay: Math.min(i, 12) * 0.02 }}
                      className="h-[30px] cursor-pointer border-t border-[#1c2230] hover:bg-pending/5"
                      onClick={() => openTicket(b)}
                    >
                      <td className="max-w-[120px] truncate px-2 font-medium">
                        {b.match}
                      </td>
                      <td className="max-w-[100px] truncate px-2 text-muted-foreground">
                        {marketLabel(b)}
                      </td>
                      <td className="px-2 text-right font-mono tabular-nums">
                        {Number(b.decimal_odds).toFixed(2)}
                      </td>
                      <td className="px-2 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="font-mono tabular-nums text-pending">
                            {formatNokPlain(stake)}
                          </span>
                          <span
                            className="h-[2px] rounded-full bg-pending/70"
                            style={{ width: `${Math.round(bar * 56)}px` }}
                          />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 font-mono text-[11px] text-muted-foreground">
                        {b.date || "—"}
                      </td>
                      <td className="whitespace-nowrap px-2 text-[11px] text-pending">
                        {resultDisplayLabel(b.result)}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {placeCards.length > 0 && (
          <div className="shrink-0 max-h-[240px] overflow-auto border-t border-[#1c2230]">
            {staleIds.length > 0 && (
              <p className="px-2 py-1 text-[11px] text-pending">
                Slip ids not open: {staleIds.join(", ")}
              </p>
            )}
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-2 py-1 text-left font-medium">Match</th>
                  <th className="px-2 py-1 text-right font-medium">Odds</th>
                  <th className="w-[88px] px-2 py-1" />
                </tr>
              </thead>
              <tbody>
                {placeCards.map((c) => {
                  const canAck = Boolean(c.betId && isPendingResult(c.result));
                  const canAbandon = Boolean(
                    c.betId && isOpenRisk(c.result || "")
                  );
                  const busy = busyId === c.betId;
                  return (
                    <tr
                      key={c.id}
                      className="h-[30px] border-t border-[#1c2230]"
                    >
                      <td className="max-w-[160px] truncate px-2">{c.match}</td>
                      <td className="px-2 text-right font-mono tabular-nums">
                        {c.odds.toFixed(2)}
                      </td>
                      <td className="px-2 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            size="sm"
                            className="h-6 min-h-0 bg-[#C9A227] px-2 text-[11px] text-[#1a1408] hover:brightness-110"
                            disabled={mutatorsOff || refreshing || busy || !canAck}
                            onClick={() => onPlaceAck(c)}
                          >
                            Ack
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 min-h-0 px-2 text-[11px]"
                            disabled={
                              mutatorsOff || refreshing || busy || !canAbandon
                            }
                            onClick={() => onAbandon(c)}
                          >
                            Drop
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
