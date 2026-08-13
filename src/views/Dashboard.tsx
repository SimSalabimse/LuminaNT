import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import {
  cn,
  formatNokPlain,
  isOpenRisk,
  plColor,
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
  computeMetrics,
  equityCurve,
  yesterdaySettledRows,
} from "@/lib/analytics";
import {
  collectionStaleReason,
  extract1x2,
  groupOddsByMatch,
} from "@/lib/odds";
import {
  canAbandonFeatured,
  canAckFeatured,
  pickFeaturedEvent,
} from "@/lib/featuredEvent";
import { colorForSport } from "@/lib/palette";
import {
  hasUsableSim,
  normalizePortfolioSim,
} from "@/lib/portfolioSim";
import {
  isCoverageLedgerLoaded,
  parseCoverageLedger,
} from "@/lib/coverageLedger";
import { HomeEquityChart } from "@/components/charts/HomeEquityChart";
import { BankrollOrb } from "@/components/gold/BankrollOrb";
import { GoldCard } from "@/components/gold/GoldCard";
import { GoldRiskGauge } from "@/components/gold/GoldRiskGauge";
import { StatusPill } from "@/components/gold/StatusPill";
import {
  FeaturedEventCard,
  formatOsloDateTime,
  InertOneXTwo,
  parseKickoffIsoMs,
} from "@/components/gold/FeaturedEventCard";
import { PlaceAckConsole } from "@/components/gold/PlaceAckConsole";
import type { Bet, OddsLine } from "@/types";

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

function formatLoadedAt(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso || "—";
  return new Date(t).toLocaleString("nb-NO");
}

function upcomingCollectionRows(lines: OddsLine[], now = new Date()) {
  const cutoff = now.getTime() - 5 * 60 * 1000;
  return groupOddsByMatch(lines)
    .filter((row) => {
      const ms = parseKickoffIsoMs(row.kickoff_iso || row.primary.kickoff_iso);
      return ms != null && ms >= cutoff;
    })
    .slice(0, 5);
}

export function Dashboard() {
  const snapshot = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const odds = useDataStore((s) => s.odds);
  const runNt = useDataStore((s) => s.runNt);
  const refreshing = useDataStore((s) => s.refreshing);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const demo = useAppStore((s) => s.settings.demoMode);
  const autoWatch = useAppStore((s) => s.settings.autoWatch);
  const setView = useAppStore((s) => s.setView);
  const drillForensic = useDataStore((s) => s.drillForensic);
  const setSelectedBetId = useDataStore((s) => s.setSelectedBetId);
  const setSelectedOddsLineId = useDataStore((s) => s.setSelectedOddsLineId);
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

  const streak = useMemo(
    () => computeMetrics(allBets).currentStreak,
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

  const featured = useMemo(
    () => pickFeaturedEvent(placeCards, allBets, odds.lines, openBook),
    [placeCards, allBets, odds.lines, openBook]
  );

  const staleReason = useMemo(
    () => collectionStaleReason(snapshot),
    [snapshot]
  );

  const feedRows = useMemo(
    () => (staleReason ? [] : upcomingCollectionRows(odds.lines)),
    [odds.lines, staleReason]
  );

  const sim = useMemo(
    () => normalizePortfolioSim(snapshot?.simulator),
    [snapshot?.simulator]
  );
  const simUsable = hasUsableSim(sim);
  const simEv =
    simUsable && Number.isFinite(sim?.model?.portfolio_ev_on_stake)
      ? (sim!.model!.portfolio_ev_on_stake as number)
      : null;
  const simVar5 =
    simUsable && Number.isFinite(sim?.sim?.var_5pct)
      ? (sim!.sim!.var_5pct as number)
      : null;

  const placeIds = placeCards.map((c) => c.betId).filter(Boolean) as string[];
  const staleIds = stalePlaceIds(placeIds, allBets);

  const emptySlip = useMemo(
    () =>
      classifyEmptySlip(
        emptySlipInputFromLedger(placeCards.length === 0, snapshot?.coverage_ledger)
      ),
    [placeCards.length, snapshot?.coverage_ledger]
  );

  const coveragePulse = useMemo(() => {
    if (!isCoverageLedgerLoaded(snapshot?.coverage_ledger)) return null;
    const led = parseCoverageLedger(snapshot?.coverage_ledger);
    return {
      complete: led.coverage_complete,
      unfinished: led.n_unfinished,
    };
  }, [snapshot?.coverage_ledger]);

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

  const openFeedRow = (line: OddsLine) => {
    setSelectedOddsLineId(line.id);
    setView("odds");
  };

  const yEmpty = yesterday.rows.length === 0;
  const showStreak = streak.type !== "—" && streak.count > 0;
  const canAck = featured ? canAckFeatured(featured, allBets) : false;
  const canAbandon = featured ? canAbandonFeatured(featured, allBets) : false;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 bg-[#05070B] max-[1279px]:overflow-y-auto">
      <div className="flex min-h-0 flex-1 gap-2 max-[1279px]:flex-none max-[1279px]:flex-col min-[1280px]:overflow-hidden">
        <aside className="flex min-h-0 w-full shrink-0 flex-col gap-2 max-[1279px]:order-3 min-[1280px]:w-[280px] min-[1440px]:w-[300px] min-[1280px]:overflow-hidden">
          <GoldCard className="flex min-h-0 min-[1280px]:flex-1 flex-col overflow-hidden">
            <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-[rgba(201,162,39,0.16)] px-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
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
                    <tr className="sticky top-0 bg-[#0B0E14]/95 text-[10px] uppercase tracking-wider text-muted-foreground">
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
                        maxOpenStake > 0
                          ? Math.max(0.08, stake / maxOpenStake)
                          : 0;
                      return (
                        <motion.tr
                          key={b.bet_id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{
                            duration: 0.2,
                            delay: Math.min(i, 12) * 0.02,
                          }}
                          className="h-[30px] cursor-pointer border-t border-[rgba(201,162,39,0.16)] hover:bg-pending/5"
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
                          <td className="px-2">
                            <StatusPill result={b.result} />
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </GoldCard>

          <GoldCard className="flex max-h-[220px] shrink-0 flex-col overflow-hidden min-[1280px]:max-h-[240px]">
            <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-[rgba(201,162,39,0.16)] px-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
                Collection
              </span>
            </div>
            {staleReason ? (
              <p className="px-2 py-2 text-[12px] text-pending">{staleReason}</p>
            ) : feedRows.length === 0 ? (
              <p className="px-2 py-2 text-[13px] text-muted-foreground">
                No collection matches.
              </p>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto">
                {feedRows.map((row) => {
                  const x12 = extract1x2(row.lines);
                  const hasX12 = Boolean(x12.one || x12.draw || x12.two);
                  const osloMs = parseKickoffIsoMs(row.kickoff_iso);
                  const ko =
                    osloMs != null ? formatOsloDateTime(osloMs) : "—";
                  const selectLine =
                    x12.one || x12.draw || x12.two || row.primary;
                  return (
                    <button
                      key={row.event_id}
                      type="button"
                      className="flex w-full items-center gap-2 border-t border-[rgba(201,162,39,0.16)] px-2 py-1.5 text-left hover:bg-white/[0.03]"
                      onClick={() => openFeedRow(selectLine)}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: colorForSport(row.sport) }}
                      />
                      <span className="w-14 shrink-0 truncate text-[11px] text-muted-foreground">
                        {row.sport}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12px]">
                        {row.match}
                      </span>
                      {hasX12 ? (
                        <InertOneXTwo oneXTwo={x12} compact />
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] tabular-nums">
                          {row.primary.decimal_odds.toFixed(2)}
                        </span>
                      )}
                      <span className="w-[72px] shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                        {ko}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </GoldCard>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 gap-2 max-[1279px]:order-1 max-[1279px]:flex-col min-[1280px]:max-[1439px]:flex-col min-[1440px]:flex-row min-[1280px]:overflow-hidden">
          <section className="flex min-w-0 shrink-0 flex-col items-center min-[1440px]:min-h-0 min-[1440px]:flex-1">
            <BankrollOrb
              equity={status.equity}
              todayPl={status.todayPl}
              simEv={simEv}
            />
            {showStreak && (
              <div className="mt-1 text-[12px] font-medium tabular-nums text-muted-foreground">
                {streak.count}
                {streak.type}
              </div>
            )}
            {status.phaseId ? (
              <div className="mt-0.5 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                {status.phaseId}
              </div>
            ) : null}
            <GoldCard className="mt-2 w-full shrink-0 p-1 h-[180px] min-[1280px]:max-[1439px]:h-[160px]">
              <HomeEquityChart
                points={curve}
                baseline={baseline}
                onDayClick={(day) =>
                  openDay(
                    day,
                    betIdsForDim(allBets, "date", day, {
                      dateMode: "settlement",
                    }),
                    `Settlement day ${day}`
                  )
                }
              />
            </GoldCard>
          </section>

          <aside className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-auto max-[1279px]:order-2 max-[1279px]:flex-none min-[1440px]:w-[340px] min-[1440px]:flex-none">
            {featured && (
              <FeaturedEventCard
                event={featured}
                canAck={canAck}
                canAbandon={canAbandon}
                busy={featured.betId != null && busyId === featured.betId}
                refreshing={refreshing}
                mutatorsOff={mutatorsOff}
                onPlaceAck={onPlaceAck}
                onAbandon={onAbandon}
              />
            )}
            {placeCards.length > 0 && (
              <PlaceAckConsole
                cards={placeCards}
                staleIds={staleIds}
                unit={status.unit || 10}
                busyId={busyId}
                mutatorsOff={mutatorsOff}
                refreshing={refreshing}
                onPlaceAck={onPlaceAck}
                onAbandon={onAbandon}
              />
            )}
          </aside>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-2 max-[1279px]:order-4 min-[1280px]:h-[132px] min-[1280px]:grid-cols-3">
        <GoldCard className="min-h-0 overflow-auto p-3 max-[1279px]:order-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
            System
          </div>
          <dl className="mt-1.5 space-y-0.5 text-[12px] text-muted-foreground">
            <div className="flex justify-between gap-2">
              <dt>Host</dt>
              <dd className="font-mono">{snapshot.host_kind || "unknown"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Snapshot</dt>
              <dd className="truncate text-right">
                {snapshot.meta.valid ? "valid" : "invalid"} ·{" "}
                {formatLoadedAt(snapshot.meta.loaded_at)}
              </dd>
            </div>
            {coveragePulse && (
              <div className="flex justify-between gap-2">
                <dt>Coverage</dt>
                <dd className="font-mono">
                  {coveragePulse.complete == null
                    ? "—"
                    : coveragePulse.complete
                      ? "complete"
                      : "open"}
                  {coveragePulse.unfinished != null
                    ? ` · n_unfinished ${coveragePulse.unfinished}`
                    : ""}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt>Watch</dt>
              <dd>{autoWatch ? "watch on" : "watch off"}</dd>
            </div>
            {snapshot.git?.summary ? (
              <div className="flex justify-between gap-2">
                <dt>Git</dt>
                <dd className="truncate text-right" title={snapshot.git.summary}>
                  {snapshot.git.summary}
                </dd>
              </div>
            ) : null}
          </dl>
        </GoldCard>

        <GoldCard className="flex min-h-0 flex-col overflow-hidden max-[1279px]:order-1">
          <button
            type="button"
            className="flex w-full shrink-0 items-baseline justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.03]"
            onClick={() =>
              openDay(
                yesterday.day,
                yesterday.rows.map((b) => b.bet_id),
                `Settlement day ${yesterday.day}`
              )
            }
          >
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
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
                  "font-sans text-[28px] font-semibold tabular-nums leading-none",
                  yEmpty ? "text-muted-foreground" : plColor(yesterday.pl)
                )}
              >
                {signedNok(yesterday.pl)}
              </span>
            </span>
          </button>
          {!yEmpty && (
            <div className="min-h-0 flex-1 overflow-auto border-t border-[rgba(201,162,39,0.16)]">
              {yesterday.rows.map((b, i) => (
                <motion.button
                  key={b.bet_id}
                  type="button"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(i, 8) * 0.03 }}
                  className="flex h-[30px] w-full items-center gap-2 border-t border-[rgba(201,162,39,0.16)] px-3 text-left text-[13px] hover:bg-white/[0.03]"
                  onClick={() => openTicket(b)}
                >
                  <span className="min-w-0 flex-1 truncate">{b.match}</span>
                  <StatusPill result={b.result} />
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
        </GoldCard>

        <GoldCard className="min-h-0 overflow-auto p-3 max-[1279px]:order-3">
          <GoldRiskGauge
            openRisk={status.openRisk}
            regimeOpenCap={status.regimeOpenCap}
            remaining={status.remaining}
            gate={status.gate}
            simVar5={simVar5}
          />
        </GoldCard>
      </div>
    </div>
  );
}
