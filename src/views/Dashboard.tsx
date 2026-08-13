import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import { formatNokPlain, cn, isOpenRisk } from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import {
  classifyEmptySlip,
  emptySlipInputFromLedger,
  emptySlipTodayCta,
} from "@/lib/emptySlip";
import {
  isStructuredEmptyPlaceThese,
  parsePlaceTheseMd,
  type ShortlistCard,
} from "@/lib/capital";
import {
  parseCoverageLedger,
  isCoverageLedgerLoaded,
  topRejectEntries,
} from "@/lib/coverageLedger";
import { buildLastRunTimeline, normalizeDeskRunEvents } from "@/lib/deskRunEvents";
import {
  isPendingResult,
  kickoffLabel,
  stalePlaceIds,
} from "@/lib/placeSlip";
import { formatSlipEvPct } from "@/lib/slipRow";

export function Dashboard() {
  const snapshot = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const runNt = useDataStore((s) => s.runNt);
  const refreshing = useDataStore((s) => s.refreshing);
  const setView = useAppStore((s) => s.setView);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const demo = useAppStore((s) => s.settings.demoMode);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const setSelectedBetId = useDataStore((s) => s.setSelectedBetId);
  const [busyId, setBusyId] = useState<string | null>(null);

  const ledger = useMemo(
    () => parseCoverageLedger(snapshot?.coverage_ledger, snapshot?.coverage_ledger_path),
    [snapshot?.coverage_ledger, snapshot?.coverage_ledger_path]
  );
  const ledgerLoaded = isCoverageLedgerLoaded(snapshot?.coverage_ledger);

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
        status: isPendingResult(bet.result)
          ? "open"
          : c.status,
      } as ShortlistCard;
    });
  }, [snapshot?.place_these, allBets]);

  const pending = useMemo(
    () => allBets.filter((b) => isOpenRisk(b.result)),
    [allBets]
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

  const deskRun = useMemo(() => {
    const events = normalizeDeskRunEvents(snapshot?.desk_run_events);
    if (!events.length) return null;
    return buildLastRunTimeline(events);
  }, [snapshot?.desk_run_events]);

  if (!snapshot) return null;

  const mutatorsOff = demo || !isTauri();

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

  const rejects = topRejectEntries(ledger.reject_histogram, 6);
  const emptyCta = emptySlipTodayCta(emptySlip);

  const completeYes = ledger.coverage_complete === true;
  const completeNo = ledger.coverage_complete === false;

  const deskRunLine = deskRun
    ? [
        deskRun.startedAt
          ? new Date(deskRun.startedAt).toLocaleString()
          : null,
        deskRun.nSeats != null ? `n_seats=${deskRun.nSeats}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#07090e]">
      <div className="flex-1 min-h-0 grid grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] xl:grid-rows-[minmax(0,1fr)] gap-2">
        {/* left slip table */}
        <section className="min-h-0 flex flex-col overflow-hidden border border-[#1c2230] bg-[#0d1118] rounded-md">
          <div className="shrink-0 h-7 px-2 border-b border-[#1c2230] flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] font-medium text-muted-foreground">
              Place these
            </span>
            <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
              {placeCards.length}
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            {staleIds.length > 0 && placeCards.length > 0 && (
              <p className="px-2 py-1 text-[11px] text-pending border-b border-pending/20">
                Slip ids not open: {staleIds.join(", ")}
              </p>
            )}
            {placeCards.length === 0 &&
            (snapshot.place_these || "").trim() &&
            !isStructuredEmptyPlaceThese(snapshot.place_these) ? (
              <pre className="text-[11px] font-mono whitespace-pre-wrap break-words p-2">
                {snapshot.place_these}
              </pre>
            ) : placeCards.length === 0 ? (
              <div className="px-2 py-2 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "text-[13px]",
                      emptySlip.isSuccess ? "text-profit" : "text-muted-foreground"
                    )}
                  >
                    {emptySlip.title}
                  </span>
                  <Button
                    size="sm"
                    className="h-7 min-h-0 text-[12px]"
                    onClick={() => setView(emptyCta.view)}
                  >
                    {emptyCta.label}
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">{emptySlip.detail}</p>
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-muted-foreground sticky top-0 bg-[#0d1118]/95">
                    <th className="text-left px-2 py-1 font-medium">Match</th>
                    <th className="text-left px-2 py-1 font-medium">Mkt</th>
                    <th className="text-right px-2 py-1 font-medium">Odds</th>
                    <th className="text-right px-2 py-1 font-medium">EV%</th>
                    <th className="text-right px-2 py-1 font-medium w-[88px]" />
                  </tr>
                </thead>
                <tbody>
                  {placeCards.map((c) => {
                    const canAck = Boolean(c.betId && isPendingResult(c.result));
                    const canAbandon = Boolean(c.betId && isOpenRisk(c.result || ""));
                    const busy = busyId === c.betId;
                    const evLabel = formatSlipEvPct(c.ev);
                    return (
                      <tr
                        key={c.id}
                        className="h-8 border-t border-[#1c2230] hover:bg-white/[0.03]"
                      >
                        <td className="px-2 max-w-[180px] truncate font-medium" title={c.match}>
                          {c.match}
                        </td>
                        <td
                          className="px-2 max-w-[140px] truncate text-muted-foreground"
                          title={c.selection}
                        >
                          {c.selection}
                        </td>
                        <td className="px-2 text-right font-mono tabular-nums">
                          {c.odds.toFixed(2)}
                        </td>
                        <td
                          className={cn(
                            "px-2 text-right font-mono tabular-nums",
                            c.ev != null && c.ev > 0.0005
                              ? "text-profit"
                              : "text-muted-foreground"
                          )}
                        >
                          {evLabel}
                        </td>
                        <td className="px-2 text-right">
                          <div className="inline-flex gap-1">
                            <Button
                              size="sm"
                              className="h-6 min-h-0 px-2 text-[11px]"
                              disabled={mutatorsOff || refreshing || busy || !canAck}
                              onClick={() => onPlaceAck(c)}
                            >
                              Ack
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 min-h-0 px-2 text-[11px]"
                              disabled={mutatorsOff || refreshing || busy || !canAbandon}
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
            )}
          </div>
        </section>

        {/* right coverage + open book */}
        <div className="min-h-0 flex flex-col gap-2 overflow-hidden">
          <section className="shrink-0 border border-[#1c2230] bg-[#0d1118] rounded-md px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {!ledgerLoaded ? (
                <span className="text-[11px] text-muted-foreground">No ledger</span>
              ) : (
                <>
                  <Chip k="Urg" v={ledger.n_urgent} />
                  <Chip k="Later" v={ledger.n_later} />
                  <Chip k="Stale" v={ledger.n_stale} />
                  <Chip k="Surv" v={ledger.n_survivors} />
                  <Chip k="Unfin" v={ledger.n_unfinished} />
                  <Chip k="Wave" v={ledger.wave} />
                  <Chip
                    k="File"
                    v={completeYes ? "done" : completeNo ? "open" : "—"}
                    hot={completeNo}
                    good={completeYes}
                  />
                  {rejects.map(([k, n]) => (
                    <span
                      key={k}
                      className="rounded border border-[#1c2230] px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
                    >
                      {k} {n}
                    </span>
                  ))}
                </>
              )}
            </div>
            {deskRunLine && (
              <p className="mt-1 text-[11px] font-mono text-muted-foreground truncate">
                Last run · {deskRunLine}
              </p>
            )}
          </section>

          <section className="flex-1 min-h-0 flex flex-col overflow-hidden border border-[#1c2230] bg-[#0d1118] rounded-md">
            <div className="shrink-0 h-7 px-2 border-b border-[#1c2230] flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-[0.14em] font-medium text-muted-foreground">
                Open book
              </span>
              <div className="flex items-center gap-1.5">
                <Badge variant="secondary" className="tabular-nums h-5 text-[10px]">
                  {pending.length}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 min-h-0 px-2 text-[11px]"
                  onClick={() => setView("bets")}
                >
                  Book
                </Button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              {pending.length === 0 ? (
                <p className="text-[13px] text-muted-foreground py-4 text-center">
                  No open risk.
                </p>
              ) : (
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-muted-foreground sticky top-0 bg-[#0d1118]/95">
                      <th className="text-left px-2 py-1 font-medium">Match</th>
                      <th className="text-left px-2 py-1 font-medium">Sel</th>
                      <th className="text-right px-2 py-1 font-medium">Odds</th>
                      <th className="text-right px-2 py-1 font-medium">Stake</th>
                      <th className="text-left px-2 py-1 font-medium">KO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((b) => (
                      <tr
                        key={b.bet_id}
                        className="h-8 border-t border-[#1c2230] hover:bg-pending/5 cursor-pointer"
                        onClick={() => {
                          setSelectedBetId(b.bet_id);
                          drillForensic({
                            dim: "bet_id",
                            value: b.bet_id,
                            label: b.match,
                            betIds: [b.bet_id],
                            targetView: "bets",
                          });
                        }}
                      >
                        <td className="px-2 max-w-[140px] truncate font-medium">
                          {b.match}
                        </td>
                        <td className="px-2 max-w-[120px] truncate text-muted-foreground">
                          {b.selection}
                        </td>
                        <td className="px-2 text-right font-mono tabular-nums">
                          {Number(b.decimal_odds).toFixed(2)}
                        </td>
                        <td className="px-2 text-right text-pending tabular-nums">
                          {formatNokPlain(b.stake_nok)}
                        </td>
                        <td className="px-2 font-mono text-muted-foreground whitespace-nowrap text-[11px]">
                          {kickoffLabel(b) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Chip({
  k,
  v,
  hot,
  good,
}: {
  k: string;
  v: unknown;
  hot?: boolean;
  good?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border border-[#1c2230] bg-black/20 px-1.5 py-0.5 text-[10px]",
        hot && "border-loss/30 bg-loss/10",
        good && "border-profit/25 bg-profit/10"
      )}
    >
      <span className="uppercase tracking-[0.12em] text-muted-foreground">{k}</span>
      <span className="font-mono tabular-nums">
        {v == null || v === "" ? "—" : String(v)}
      </span>
    </span>
  );
}
