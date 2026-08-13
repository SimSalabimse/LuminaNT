import { useMemo, useState } from "react";
import { ArrowRight, FileText, Terminal } from "lucide-react";
import { OpenRiskConcentration } from "@/components/dashboard/OpenRiskConcentration";
import { DeskRunTimeline } from "@/components/desk/DeskRunTimeline";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import {
  formatNokPlain,
  cn,
  isOpenRisk,
  isSettled,
  resultDisplayLabel,
  resultBadgeClass,
  settlementCalendarDay,
} from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import { deriveRiskStatus } from "@/lib/riskStatus";
import { nextActionToday } from "@/lib/nextAction";
import {
  classifyEmptySlip,
  emptySlipInputFromLedger,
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
import { FileLink } from "@/components/layout/FileLink";
import {
  allPlaceRowsAcked,
  isPendingResult,
  kickoffLabel,
  stalePlaceIds,
} from "@/lib/placeSlip";

export function Dashboard() {
  const snapshot = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const lastLoadedAt = useDataStore((s) => s.lastLoadedAt);
  const runNt = useDataStore((s) => s.runNt);
  const refreshing = useDataStore((s) => s.refreshing);
  const setView = useAppStore((s) => s.setView);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const setCliDrawerOpen = useAppStore((s) => s.setCliDrawerOpen);
  const demo = useAppStore((s) => s.settings.demoMode);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const setSelectedBetId = useDataStore((s) => s.setSelectedBetId);
  const [busyId, setBusyId] = useState<string | null>(null);

  const status = useMemo(
    () => deriveRiskStatus(snapshot?.risk, snapshot?.bankroll, snapshot?.phase),
    [snapshot]
  );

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
  const pendingUnacked = useMemo(
    () => allBets.filter((b) => isPendingResult(b.result)),
    [allBets]
  );

  const placeIds = placeCards.map((c) => c.betId).filter(Boolean) as string[];
  const staleIds = stalePlaceIds(placeIds, allBets);
  const allAcked = allPlaceRowsAcked(placeCards, allBets);

  const emptySlip = useMemo(
    () =>
      classifyEmptySlip(
        emptySlipInputFromLedger(placeCards.length === 0, snapshot?.coverage_ledger)
      ),
    [placeCards.length, snapshot?.coverage_ledger]
  );

  const next = useMemo(
    () =>
      nextActionToday({
        canBet: status.canBet,
        remaining: status.remaining,
        pendingUnacked: pendingUnacked.length,
        coverageLoaded: ledgerLoaded,
        coverageComplete: ledger.coverage_complete ?? null,
        nUnfinished: ledger.n_unfinished ?? null,
        placeRows: placeCards.length,
        allPlaceAcked: allAcked,
        fullCoverageEmpty: ledger.full_coverage_empty === true,
      }),
    [
      status.canBet,
      status.remaining,
      pendingUnacked.length,
      ledgerLoaded,
      ledger.coverage_complete,
      ledger.n_unfinished,
      ledger.full_coverage_empty,
      placeCards.length,
      allAcked,
    ]
  );

  const deskRun = useMemo(() => {
    const events = normalizeDeskRunEvents(snapshot?.desk_run_events);
    if (!events.length) return null;
    return buildLastRunTimeline(events);
  }, [snapshot?.desk_run_events]);

  const todaySettled = useMemo(() => {
    const day = (snapshot?.risk?.date || "").slice(0, 10);
    return allBets.filter((b) => {
      if (!isSettled(b.result)) return false;
      const settleDay = settlementCalendarDay(b);
      return day && settleDay === day;
    });
  }, [allBets, snapshot?.risk?.date]);

  const todayPl =
    status.todayPl != null
      ? status.todayPl
      : todaySettled.reduce((s, b) => s + (Number(b.p_l_nok) || 0), 0);

  const loadedAt = snapshot?.meta.loaded_at || lastLoadedAt;
  const loadedAgeMin = loadedAt
    ? (Date.now() - Date.parse(loadedAt)) / 60000
    : null;
  const staleHint = loadedAgeMin != null && loadedAgeMin > 15;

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

  const completeYes = ledger.coverage_complete === true;
  const completeNo = ledger.coverage_complete === false;

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      {snapshot.meta.reasons?.length > 0 && (
        <div className="shrink-0 rounded-xl border border-pending/30 bg-pending/10 px-3 py-1.5 text-xs text-pending">
          {snapshot.meta.reasons.join(" · ")}
        </div>
      )}

      <div
        className={cn(
          "shrink-0 glass holo-border rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2",
          next.urgent && "border-loss/35"
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            {next.urgent ? (
              <span className="text-loss">Urgent</span>
            ) : (
              <span className="text-primary">Now</span>
            )}
            <span className="text-white/20">·</span>
            <span>status</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-lg font-semibold tracking-tight truncate">
            {!next.urgent && <ArrowRight className="h-4 w-4 text-primary shrink-0" />}
            {next.title}
          </div>
          <p className="text-xs text-muted-foreground truncate">{next.detail}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Stat
            k="P/L"
            v={`${todayPl >= 0 ? "+" : ""}${formatNokPlain(todayPl)}`}
            tone={todayPl > 0.005 ? "profit" : todayPl < -0.005 ? "loss" : undefined}
          />
          <Stat k="Settled" v={String(todaySettled.length)} />
          <Stat k="Open" v={String(pending.length)} tone="pending" />
          <Stat k="Ack due" v={String(pendingUnacked.length)} />
          <Stat
            k="File"
            v={
              !ledgerLoaded
                ? "—"
                : completeYes
                  ? "done"
                  : completeNo
                    ? "open"
                    : "—"
            }
            tone={completeYes ? "profit" : completeNo ? "loss" : undefined}
          />
          <Stat k="Unfin" v={ledger.n_unfinished ?? "—"} />
          <Stat k="Wave" v={ledger.wave ?? "—"} />
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
          {staleHint && <Badge variant="warning" className="h-5">stale</Badge>}
          <span>
            {loadedAt ? new Date(loadedAt).toLocaleTimeString() : "—"}
          </span>
          <Button size="sm" variant="ghost" className="h-7" onClick={() => setCliDrawerOpen(true)}>
            <Terminal className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3">
        <section className="xl:col-span-7 min-h-0 glass rounded-2xl flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Place these</h2>
              <p className="text-[11px] text-muted-foreground">
                {placeCards.length} on slip · {pendingUnacked.length} waiting ack
              </p>
            </div>
            {snapshot.desk_run_md && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <FileText className="h-3 w-3" />
                DESK_RUN
              </span>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            {staleIds.length > 0 && placeCards.length > 0 && (
              <p className="px-4 py-2 text-xs text-pending border-b border-pending/20">
                Slip ids not open: {staleIds.join(", ")}
              </p>
            )}
            {placeCards.length === 0 &&
            (snapshot.place_these || "").trim() &&
            !isStructuredEmptyPlaceThese(snapshot.place_these) ? (
              <pre className="text-[11px] font-mono whitespace-pre-wrap break-words p-4">
                {snapshot.place_these}
              </pre>
            ) : placeCards.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  kind={
                    emptySlip.kind === "honest_empty"
                      ? "honest_empty"
                      : emptySlip.kind === "process_miss" ||
                          emptySlip.kind === "coverage_unavailable"
                        ? emptySlip.kind
                        : "neutral"
                  }
                  title={emptySlip.title}
                  description={emptySlip.detail}
                  action={
                    <div className="flex flex-wrap gap-2 justify-center">
                      <Button size="sm" onClick={() => setView(emptySlip.primaryCta.view)}>
                        {emptySlip.primaryCta.label}
                      </Button>
                      {emptySlip.secondaryCta && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setView(emptySlip.secondaryCta!.view)}
                        >
                          {emptySlip.secondaryCta.label}
                        </Button>
                      )}
                    </div>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {placeCards.map((c) => {
                  const canAck = Boolean(c.betId && isPendingResult(c.result));
                  const canAbandon = Boolean(c.betId && isOpenRisk(c.result || ""));
                  const busy = busyId === c.betId;
                  return (
                    <li
                      key={c.id}
                      className="px-4 py-3 flex flex-wrap items-center gap-3 hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate" title={c.match}>
                          {c.match}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {c.selection}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                        <span>{c.odds.toFixed(2)}</span>
                        <span className="text-pending">{formatNokPlain(c.stake)}</span>
                        {c.ev != null && (
                          <span className={c.ev > 0 ? "text-profit" : "text-muted-foreground"}>
                            {c.ev >= 0 ? "+" : ""}
                            {(c.ev * 100).toFixed(1)}%
                          </span>
                        )}
                      </div>
                      {c.result && (
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                            resultBadgeClass(c.result)
                          )}
                        >
                          {resultDisplayLabel(c.result)}
                        </span>
                      )}
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          className="h-8"
                          disabled={mutatorsOff || refreshing || busy || !canAck}
                          onClick={() => onPlaceAck(c)}
                        >
                          Ack
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8"
                          disabled={mutatorsOff || refreshing || busy || !canAbandon}
                          onClick={() => onAbandon(c)}
                        >
                          Drop
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <div className="xl:col-span-5 min-h-0 flex flex-col gap-3">
          <section className="shrink-0 glass rounded-2xl px-3 py-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold tracking-tight">Coverage</h2>
              {snapshot.coverage_ledger_path && (
                <FileLink path={snapshot.coverage_ledger_path} />
              )}
            </div>
            {!ledgerLoaded ? (
              <p className="text-xs text-muted-foreground">No ledger on disk.</p>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  <Tile k="Urgent" v={ledger.n_urgent} />
                  <Tile k="Later" v={ledger.n_later} />
                  <Tile k="Stale" v={ledger.n_stale} />
                  <Tile k="Logged" v={ledger.n_logged} />
                  <Tile k="Survivors" v={ledger.n_survivors} />
                  <Tile k="Unfinished" v={ledger.n_unfinished} />
                  <Tile k="Wave" v={ledger.wave} />
                  <Tile
                    k="Complete"
                    v={completeYes ? "yes" : completeNo ? "no" : "—"}
                    hot={completeNo}
                    good={completeYes}
                  />
                </div>
                {rejects.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {rejects.map(([k, n]) => (
                      <span
                        key={k}
                        className="rounded-md border border-white/[0.08] px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
                      >
                        {k} {n}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          <section className="flex-1 min-h-0 glass rounded-2xl flex flex-col overflow-hidden">
            <div className="shrink-0 px-3 py-2 border-b border-white/[0.06] flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-tight">Open book</h2>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="tabular-nums h-5">
                  {pending.length}
                </Badge>
                <Button size="sm" variant="ghost" className="h-7" onClick={() => setView("bets")}>
                  Book
                </Button>
              </div>
            </div>
            <div className="shrink-0 px-2 pt-2">
              <OpenRiskConcentration />
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              {pending.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No open risk.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-muted-foreground sticky top-0 bg-[#0c1118]/95">
                      <th className="text-left px-3 py-1.5 font-medium">Match</th>
                      <th className="text-left px-2 py-1.5 font-medium">Sel</th>
                      <th className="text-right px-2 py-1.5 font-medium">Odds</th>
                      <th className="text-right px-2 py-1.5 font-medium">Stake</th>
                      <th className="text-left px-2 py-1.5 font-medium">KO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((b) => (
                      <tr
                        key={b.bet_id}
                        className="border-t border-white/[0.04] hover:bg-pending/5 cursor-pointer"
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
                        <td className="px-3 py-1.5 font-medium max-w-[140px] truncate">
                          {b.match}
                        </td>
                        <td className="px-2 py-1.5 text-muted-foreground max-w-[120px] truncate">
                          {b.selection}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono">
                          {Number(b.decimal_odds).toFixed(2)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-pending">
                          {formatNokPlain(b.stake_nok)}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-muted-foreground whitespace-nowrap">
                          {kickoffLabel(b) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="shrink-0 glass rounded-2xl px-3 py-2">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-semibold tracking-tight">Last run</h2>
              {snapshot.desk_run_md_path && (
                <FileLink path={snapshot.desk_run_md_path} label="DESK_RUN.md" />
              )}
            </div>
            <DeskRunTimeline compact />
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({
  k,
  v,
  tone,
}: {
  k: string;
  v: string | number;
  tone?: "profit" | "loss" | "pending";
}) {
  return (
    <div className="min-w-[3.5rem]">
      <div className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{k}</div>
      <div
        className={cn(
          "font-display text-xl tabular-nums leading-none mt-0.5",
          tone === "profit" && "text-profit",
          tone === "loss" && "text-loss",
          tone === "pending" && "text-pending"
        )}
      >
        {v}
      </div>
    </div>
  );
}

function Tile({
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
    <div
      className={cn(
        "rounded-lg border border-white/[0.06] bg-black/25 px-2 py-1.5",
        hot && "border-loss/30 bg-loss/10",
        good && "border-profit/25 bg-profit/10"
      )}
    >
      <div className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{k}</div>
      <div className="font-mono text-sm tabular-nums mt-0.5">{v == null || v === "" ? "—" : String(v)}</div>
    </div>
  );
}
