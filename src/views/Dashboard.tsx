import { useEffect, useMemo, useRef, useState } from "react";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import { isOpenRisk } from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import {
  parsePlaceTheseMd,
  type ShortlistCard,
} from "@/lib/capital";
import { isPendingResult, resolveLedger, stalePlaceIds } from "@/lib/placeSlip";
import { deriveRiskStatus } from "@/lib/riskStatus";
import { computeMetrics } from "@/lib/analytics";
import {
  collectionStaleReason,
  liveOddsFeedRows,
  matchKey,
  upcomingMatchRows,
} from "@/lib/odds";
import {
  LiveOddsFeed,
  MarketWatch,
  SystemStatus,
  UpcomingMatches,
} from "@/components/gold/CommandHomeBoard";
import { TicketReasoningCard } from "@/components/gold/TicketReasoningCard";
import { buildTicketReasoning } from "@/lib/ticketReasoning";
import {
  canAbandonFeatured,
  canAckFeatured,
  pickFeaturedEvent,
} from "@/lib/featuredEvent";
import {
  hasUsableSim,
  normalizePortfolioSim,
} from "@/lib/portfolioSim";
import { clampOrb, orbRange } from "@/lib/homeLayout";
import { BankrollOrb } from "@/components/gold/BankrollOrb";
import { GoldCard } from "@/components/gold/GoldCard";
import { GoldRiskGauge } from "@/components/gold/GoldRiskGauge";
import { FeaturedEventCard } from "@/components/gold/FeaturedEventCard";
import { PlaceAckConsole } from "@/components/gold/PlaceAckConsole";
import { PlaceAckOverrideDialog } from "@/components/gold/PlaceAckOverrideDialog";
import { placeAckArgv } from "@/lib/placeAckArgv";
import type { OddsLine } from "@/types";

function useMinWidth(minPx: number) {
  const [ok, setOk] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= minPx : true
  );
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${minPx}px)`);
    const apply = () => setOk(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [minPx]);
  return ok;
}

export function Dashboard() {
  const snapshot = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const odds = useDataStore((s) => s.odds);
  const runNt = useDataStore((s) => s.runNt);
  const probeNtHelp = useDataStore((s) => s.probeNtHelp);
  const ntOverridesEnabled = useDataStore((s) => s.ntOverridesEnabled);
  const refreshing = useDataStore((s) => s.refreshing);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const demo = useAppStore((s) => s.settings.demoMode);
  const setView = useAppStore((s) => s.setView);
  const setSelectedOddsLineId = useDataStore((s) => s.setSelectedOddsLineId);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ackCard, setAckCard] = useState<ShortlistCard | null>(null);
  const wide = useMinWidth(1440);
  const centerRef = useRef<HTMLElement>(null);
  const featuredElRef = useRef<HTMLDivElement>(null);
  const [slotH, setSlotH] = useState(0);
  const [featuredLaidOutH, setFeaturedLaidOutH] = useState(0);

  const status = useMemo(
    () => deriveRiskStatus(snapshot?.risk, snapshot?.bankroll, snapshot?.phase),
    [snapshot]
  );

  const metrics = useMemo(() => computeMetrics(allBets), [allBets]);
  const streak = metrics.currentStreak;

  const placeCards = useMemo(() => {
    const parsed = parsePlaceTheseMd(snapshot?.place_these || "");
    return parsed.map((c) => {
      const bet = resolveLedger(c, allBets);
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

  const featured = useMemo(
    () => pickFeaturedEvent(placeCards, allBets, odds.lines, openBook),
    [placeCards, allBets, odds.lines, openBook]
  );

  const staleReason = useMemo(
    () => collectionStaleReason(snapshot),
    [snapshot]
  );

  const feedRows = useMemo(
    () =>
      staleReason
        ? []
        : liveOddsFeedRows(
            odds.lines,
            placeCards.map((c) => c.match),
            8
          ),
    [odds.lines, staleReason, placeCards]
  );

  const watchedKeys = useMemo(
    () => new Set(placeCards.map((c) => matchKey(c.match))),
    [placeCards]
  );

  const upcoming = useMemo(
    () => upcomingMatchRows(odds.lines, 6),
    [odds.lines]
  );

  const reasoning = useMemo(
    () =>
      buildTicketReasoning(
        placeCards,
        allBets,
        snapshot?.reasoning_chains
      ),
    [placeCards, allBets, snapshot?.reasoning_chains]
  );

  const sim = useMemo(
    () => normalizePortfolioSim(snapshot?.simulator),
    [snapshot?.simulator]
  );
  const simUsable = hasUsableSim(sim);
  const simVar5 =
    simUsable && Number.isFinite(sim?.sim?.var_5pct)
      ? (sim!.sim!.var_5pct as number)
      : null;

  const placeIds = placeCards.map((c) => c.betId).filter(Boolean) as string[];
  const staleIds = stalePlaceIds(placeIds, allBets);

  const showFeatured = Boolean(featured && placeCards.length === 0);
  const range = orbRange(wide, showFeatured);
  const featuredH =
    showFeatured && featuredLaidOutH > 0
      ? featuredLaidOutH
      : range.featuredMin;
  const reserve = 8 + 28 + (showFeatured ? 8 + featuredH : 0);
  const orbSize = clampOrb(slotH, reserve, range.min, range.max);

  useEffect(() => {
    void probeNtHelp();
  }, [snapshot?.meta.repo_root, demo, probeNtHelp]);

  useEffect(() => {
    if (!showFeatured) setFeaturedLaidOutH(0);
    const el = centerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      setSlotH(el.offsetHeight);
      if (!showFeatured) {
        setFeaturedLaidOutH(0);
        return;
      }
      const feat = featuredElRef.current;
      setFeaturedLaidOutH(feat && feat.offsetHeight > 0 ? feat.offsetHeight : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const feat = featuredElRef.current;
    if (showFeatured && feat) ro.observe(feat);
    return () => ro.disconnect();
  }, [showFeatured]);

  if (!snapshot) return null;

  const mutatorsOff = demo || !isTauri();

  const onPlaceAck = (c: ShortlistCard) => {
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
    setAckCard({
      ...c,
      odds: Number.isFinite(book.decimal_odds) ? book.decimal_odds : c.odds,
      stake: Number.isFinite(book.stake_nok) ? book.stake_nok : c.stake,
    });
  };

  const onPlaceAckConfirm = async (
    odds: number | null,
    stake: number | null
  ) => {
    const id = ackCard?.betId;
    if (!id) return;
    setBusyId(id);
    try {
      await runNt(placeAckArgv(id, odds, stake), { skipConfirm: true });
    } finally {
      setBusyId(null);
      setAckCard(null);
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

  const showStreak = streak.type !== "—" && streak.count > 0;
  const canAck = featured ? canAckFeatured(featured, allBets) : false;
  const canAbandon = featured ? canAbandonFeatured(featured, allBets) : false;

  const hitLabel =
    metrics.settledCount > 0
      ? `${(metrics.winRate * 100).toFixed(0)}% · ${metrics.settledCount}`
      : "n=0";

  const consoleEl =
    placeCards.length > 0 ? (
      <PlaceAckConsole
        cards={placeCards}
        staleIds={staleIds}
        unit={status.unit || 10}
        busyId={busyId}
        mutatorsOff={mutatorsOff}
        refreshing={refreshing}
        onPlaceAck={onPlaceAck}
        onAbandon={onAbandon}
        className="w-full max-h-[200px] min-[1440px]:max-h-[320px]"
      />
    ) : null;

  const upcomingEl = (
    <UpcomingMatches
      rows={upcoming}
      onOpen={openFeedRow}
      onViewAll={() => setView("odds")}
      fill={wide}
    />
  );

  return (
    <div className="home-density flex h-full min-h-0 flex-col gap-2 bg-transparent max-[1279px]:overflow-y-auto">
      <PlaceAckOverrideDialog
        open={ackCard != null}
        onOpenChange={(o) => {
          if (!o) setAckCard(null);
        }}
        card={ackCard}
        overridesEnabled={ntOverridesEnabled && !mutatorsOff}
        mutatorsOff={mutatorsOff}
        unit={status.unit || 10}
        remaining={status.remaining}
        busy={ackCard?.betId != null && busyId === ackCard.betId}
        onConfirm={onPlaceAckConfirm}
        onCancelled={() => setToast("Place-ack cancelled")}
      />
      <div className="flex min-h-0 flex-1 gap-2 max-[1279px]:flex-none max-[1279px]:flex-col min-[1280px]:overflow-hidden">
        <aside className="flex min-h-0 w-full shrink-0 flex-col gap-2 max-[1279px]:order-2 min-[1280px]:max-[1439px]:w-[420px] min-[1280px]:max-[1439px]:overflow-y-auto min-[1440px]:w-[380px] min-[1440px]:overflow-hidden">
          <LiveOddsFeed
            rows={feedRows}
            staleReason={staleReason}
            watchedKeys={watchedKeys}
            onOpen={openFeedRow}
            onViewAll={() => setView("odds")}
            fill={wide}
          />
          <MarketWatch cards={placeCards} />
          {!wide && upcomingEl}
        </aside>

        <section
          ref={centerRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-start gap-2 max-[1279px]:order-1"
        >
          <BankrollOrb
            equity={status.equity}
            todayPl={status.todayPl}
            size={orbSize}
          />
          {showStreak && (
            <div className="flex h-7 items-center rounded-full border border-[rgba(201,162,39,0.28)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#C9A227]">
              {streak.count}
              {streak.type}
            </div>
          )}
          {featured && (
            <div
              ref={featuredElRef}
              className={
                placeCards.length > 0
                  ? "sr-only"
                  : "w-full max-w-[440px] max-h-[260px] overflow-hidden min-[1440px]:max-h-[280px]"
              }
            >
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
            </div>
          )}
          {!wide && consoleEl}
        </section>

        {wide && (
          <aside className="flex min-h-0 w-full shrink-0 flex-col gap-2 overflow-hidden min-[1440px]:w-[400px]">
            {upcomingEl}
            {consoleEl}
          </aside>
        )}
      </div>

      <div className="grid min-h-[156px] shrink-0 grid-cols-1 gap-2 min-[1280px]:h-[160px] min-[1280px]:grid-cols-[240px_1fr_240px] min-[1440px]:h-[168px] min-[1440px]:grid-cols-[280px_1fr_280px]">
        <SystemStatus
          canBet={status.canBet}
          betLabel={status.betLabel}
          regime={status.bankrollRegimeLabel}
          gate={status.gate}
          hitLabel={hitLabel}
          host={String(snapshot.host_kind || "unknown")}
        />
        <TicketReasoningCard items={reasoning} />
        <GoldCard className="min-h-0 overflow-auto p-3">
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
