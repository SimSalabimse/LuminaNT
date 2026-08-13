import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Search, X, Filter, ChevronRight, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/stores/data-store";
import { uniqueValues } from "@/lib/parse-bets";
import { canonicalMarketFilterOptions } from "@/lib/familyPerformance";
import { BetDetailModal } from "@/components/bets/BetDetailModal";
import { CaseFileContent } from "@/components/bets/CaseFileContent";
import { GoldCard } from "@/components/gold/GoldCard";
import { GoldRiskGauge } from "@/components/gold/GoldRiskGauge";
import {
  TicketCard,
  ticketCardHeight,
  ticketInsight,
} from "@/components/gold/TicketCard";
import type { Bet } from "@/types";
import {
  bookExportCsv,
  bookExportRecords,
  bookKpis,
  bookStatusOverview,
} from "@/lib/bookKpis";
import { calendarDayInTz, filterBets } from "@/lib/analytics";
import { isPendingResult } from "@/lib/placeSlip";
import { deriveRiskStatus } from "@/lib/riskStatus";
import {
  hasUsableSim,
  normalizePortfolioSim,
} from "@/lib/portfolioSim";
import {
  cn,
  downloadJson,
  downloadText,
  formatNokPlain,
  isLoss,
  isPending,
  isWin,
  plColor,
  resultBadgeClass,
  resultDisplayLabel,
} from "@/lib/utils";

function useMinWidth(minPx: number) {
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= minPx : true
  );
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${minPx}px)`);
    const fn = () => setWide(mq.matches);
    fn();
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [minPx]);
  return wide;
}

function ChipMulti({
  label,
  options,
  selected,
  onChange,
  resultTones = false,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (v: string[]) => void;
  resultTones?: boolean;
}) {
  if (!options.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {options.slice(0, 14).map((o) => {
        const on = selected.includes(o);
        const activeTone =
          resultTones && o
            ? resultBadgeClass(o)
            : "bg-primary/35 border-primary/55 text-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.2)]";
        return (
          <button
            key={o}
            type="button"
            onClick={() =>
              onChange(on ? selected.filter((x) => x !== o) : [...selected, o])
            }
            className={cn(
              "rounded-md border px-1.5 py-0.5 text-[11px] transition-colors",
              on
                ? activeTone
                : "border-border/70 bg-transparent text-muted-foreground/75 hover:bg-secondary hover:text-foreground"
            )}
            aria-pressed={on}
          >
            {resultTones && o ? resultDisplayLabel(o) : o || "(empty)"}
          </button>
        );
      })}
    </div>
  );
}

function FilterDateInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const showPlaceholder = !value && !focused;

  return (
    <div className="relative">
      {showPlaceholder && (
        <span
          className="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center font-mono text-sm text-muted-foreground"
          aria-hidden
        >
          dd.mm.yyyy
        </span>
      )}
      <Input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={cn(
          "h-10 font-mono text-sm",
          showPlaceholder &&
            "text-transparent [&::-webkit-datetime-edit]:text-transparent [&::-webkit-datetime-edit]:opacity-0"
        )}
      />
    </div>
  );
}

function uniqueResultsWhere(
  bets: Bet[],
  pred: (result: string) => boolean
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const b of bets) {
    const r = b.result || "";
    if (!pred(r) || seen.has(r)) continue;
    seen.add(r);
    out.push(r);
  }
  return out;
}

function KpiStat({
  label,
  value,
  unit,
  valueClass,
  compact,
}: {
  label: string;
  value: string;
  unit?: string;
  valueClass?: string;
  compact?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
        {label}
      </div>
      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            "font-sans font-semibold tabular-nums tracking-tight",
            compact ? "text-[18px]" : "text-[22px]",
            valueClass ?? "text-gold"
          )}
        >
          {value}
        </span>
        {unit ? (
          <span className="text-[11px] text-muted-foreground">{unit}</span>
        ) : null}
      </div>
    </div>
  );
}

function StatusOverview({
  byResult,
  compact,
}: {
  byResult: Record<string, number>;
  compact?: boolean;
}) {
  return (
    <div className={cn(compact ? "flex flex-wrap items-center gap-1.5" : "space-y-1.5")}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
        Status
      </div>
      {bookStatusOverview(byResult).map((b) => (
        <div
          key={b.key}
          className={cn(
            "flex items-center gap-2",
            !compact && "justify-between"
          )}
        >
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
              resultBadgeClass(b.key === "voidpush" ? "void" : b.key)
            )}
          >
            {b.label}
          </span>
          <span className="font-mono text-[12px] tabular-nums">{b.count}</span>
        </div>
      ))}
    </div>
  );
}

function BookRiskInner() {
  const snapshot = useDataStore((s) => s.snapshot);
  const status = useMemo(
    () => deriveRiskStatus(snapshot?.risk, snapshot?.bankroll, snapshot?.phase),
    [snapshot]
  );
  const simVar5 = useMemo(() => {
    const sim = normalizePortfolioSim(snapshot?.simulator);
    if (!hasUsableSim(sim)) return null;
    const v = sim?.sim?.var_5pct;
    return v != null && Number.isFinite(v) ? v : null;
  }, [snapshot?.simulator]);

  return (
    <GoldRiskGauge
      openRisk={status.openRisk}
      regimeOpenCap={status.regimeOpenCap}
      remaining={status.remaining}
      gate={status.gate}
      simVar5={simVar5}
    />
  );
}

function BookRiskCard({ className }: { className?: string }) {
  return (
    <GoldCard className={cn("p-3", className)}>
      <BookRiskInner />
    </GoldCard>
  );
}

function signedPl(n: number): string {
  return n > 0 ? `+${formatNokPlain(n)}` : formatNokPlain(n);
}

/**
 * Premium Desk Book — KPI rail + virtualized tickets + Case File.
 * ≥1440 three panes · 1100–1439 KPI strip + dock · &lt;1100 Case File modal.
 */
export function BetsExplorer() {
  const allBets = useDataStore((s) => s.bets);
  const snapshot = useDataStore((s) => s.snapshot);
  const filters = useDataStore((s) => s.filters);
  const setFilters = useDataStore((s) => s.setFilters);
  const resetFilters = useDataStore((s) => s.resetFilters);
  const clearForensic = useDataStore((s) => s.clearForensic);
  const selectedBetId = useDataStore((s) => s.selectedBetId);
  const setSelectedBetId = useDataStore((s) => s.setSelectedBetId);
  const threePane = useMinWidth(1440);
  const dock = useMinWidth(1100);

  const forensicActive =
    (filters.betIds && filters.betIds.length > 0) ||
    (filters.forensicTrail && filters.forensicTrail.length > 0);
  const [showFilters, setShowFilters] = useState(!forensicActive);

  useEffect(() => {
    if (forensicActive) setShowFilters(false);
  }, [forensicActive]);

  const todayOslo = calendarDayInTz();
  const kpis = useMemo(
    () => bookKpis(allBets, todayOslo),
    [allBets, todayOslo]
  );

  const chipBase = useMemo(
    () => filterBets(allBets, { ...filters, results: [] }),
    [allBets, filters]
  );

  const chipCounts = useMemo(
    () => ({
      all: chipBase.length,
      pending: chipBase.filter((b) => isPendingResult(b.result)).length,
      won: chipBase.filter((b) => isWin(b.result)).length,
      lost: chipBase.filter((b) => isLoss(b.result)).length,
    }),
    [chipBase]
  );

  const displayRows = useMemo(() => {
    const rows = filterBets(allBets, filters);
    rows.sort((a, b) => {
      const pa = isPending(a.result) ? 0 : 1;
      const pb = isPending(b.result) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const d = String(b.date || "").localeCompare(String(a.date || ""));
      if (d) return d;
      return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
    });
    return rows;
  }, [allBets, filters]);

  const insightById = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of displayRows) {
      const text = ticketInsight(b, snapshot?.reasoning_chains);
      if (text) m.set(String(b.bet_id), text);
    }
    return m;
  }, [displayRows, snapshot?.reasoning_chains]);

  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: displayRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (i) =>
      ticketCardHeight(insightById.get(String(displayRows[i]?.bet_id))),
    overscan: 12,
    gap: 8,
    getItemKey: (i) => displayRows[i]?.bet_id ?? i,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, displayRows, insightById]);

  const selected =
    allBets.find((b) => b.bet_id === selectedBetId) ||
    displayRows.find((b) => b.bet_id === selectedBetId) ||
    null;

  const resultOpts = uniqueValues(allBets, "result");
  const sportOpts = uniqueValues(allBets, "sport").map((s) => s || "(empty)");
  const phaseOpts = uniqueValues(allBets, "phase").map((s) => s || "(empty)");
  const gradeOpts = uniqueValues(allBets, "research_grade").map(
    (s) => s || "(empty)"
  );
  const bandOpts = uniqueValues(allBets, "odds_band").map((s) => s || "(empty)");
  const marketOpts = useMemo(
    () => canonicalMarketFilterOptions(allBets),
    [allBets]
  );

  const showModal = !dock && !!selected;

  const selectRow = (id: string) => {
    setSelectedBetId(selectedBetId === id ? null : id);
  };

  const resultChipOn = (kind: "all" | "pending" | "won" | "lost") => {
    if (kind === "all") return filters.results.length === 0;
    if (!filters.results.length) return false;
    const pred =
      kind === "pending" ? isPendingResult : kind === "won" ? isWin : isLoss;
    return filters.results.every(pred);
  };

  const applyResultChip = (kind: "all" | "pending" | "won" | "lost") => {
    if (kind === "all") {
      setFilters({ results: [] });
      return;
    }
    const pred =
      kind === "pending" ? isPendingResult : kind === "won" ? isWin : isLoss;
    const vals = uniqueResultsWhere(allBets, pred);
    const fallback =
      kind === "pending" ? ["Pending"] : kind === "won" ? ["Win"] : ["Loss"];
    setFilters({ results: vals.length ? vals : fallback });
  };

  const exportLog = () => {
    const day = todayOslo || calendarDayInTz();
    downloadText(
      `luminant_book_${day}.csv`,
      bookExportCsv(displayRows),
      "text/csv"
    );
    downloadJson(`luminant_book_${day}.json`, bookExportRecords(displayRows));
  };

  const searchTokens = filters.search
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const resultChips: Array<{
    id: "all" | "pending" | "won" | "lost";
    label: string;
    count: number;
    activeClass: string;
  }> = [
    {
      id: "all",
      label: "All",
      count: chipCounts.all,
      activeClass: "bg-gold text-ink border-gold",
    },
    {
      id: "pending",
      label: "Pending",
      count: chipCounts.pending,
      activeClass: "bg-pending/20 text-pending border-pending/50",
    },
    {
      id: "won",
      label: "Won",
      count: chipCounts.won,
      activeClass: "bg-profit/15 text-profit border-profit/40",
    },
    {
      id: "lost",
      label: "Lost",
      count: chipCounts.lost,
      activeClass: "bg-loss/15 text-loss border-loss/40",
    },
  ];

  const kpiBlock = (
    <>
      <KpiStat label="Pending" value={String(kpis.pending)} compact={!threePane} />
      <KpiStat
        label="Confirmed"
        value={String(kpis.confirmed)}
        compact={!threePane}
      />
      <KpiStat
        label="Settled today"
        value={String(kpis.settledToday)}
        compact={!threePane}
      />
      <KpiStat
        label="Stake today"
        value={formatNokPlain(kpis.stakeToday)}
        unit="NOK"
        compact={!threePane}
      />
      <KpiStat
        label="P/L today"
        value={signedPl(kpis.plToday)}
        unit="NOK"
        valueClass={plColor(kpis.plToday)}
        compact={!threePane}
      />
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-0 bg-transparent">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold/80">
            Book
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {displayRows.length} of {allBets.length}
            {" · "}
            <kbd className="kbd">/</kbd> search · click ticket for Case File
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
          </Button>
          {forensicActive && (
            <Button size="sm" variant="default" onClick={clearForensic}>
              <X className="h-3.5 w-3.5" />
              Clear forensic
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={resetFilters}>
            <X className="h-3.5 w-3.5" />
            Clear all
          </Button>
        </div>
      </div>

      {forensicActive && (
        <div className="forensic-banner mb-3 flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
          <span className="shrink-0 font-semibold">Trail</span>
          {(filters.forensicTrail || []).map((t, i) => (
            <span
              key={`${t.dim}-${t.value}-${i}`}
              className="inline-flex items-center gap-1"
            >
              {i > 0 && (
                <ChevronRight className="h-3 w-3 shrink-0 text-primary/50" />
              )}
              <span className="rounded-md bg-primary/20 px-2 py-0.5 font-medium text-primary">
                {t.label}
              </span>
            </span>
          ))}
          {filters.betIds?.length > 0 && (
            <span className="ml-1 font-mono text-primary/80">
              {filters.betIds.length} bet_ids
            </span>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-6 text-xs text-primary"
            onClick={clearForensic}
          >
            Esc · clear
          </Button>
        </div>
      )}

      <div className="relative mb-3 shrink-0">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          data-shortcut="bets-search"
          className="h-10 rounded-lg border-hairline bg-void/70 pl-9 pr-16 font-mono text-sm"
          placeholder="Full-text: tokens AND · id:BET123 · match, notes, grade…"
          value={filters.search}
          onChange={(e) => setFilters({ search: e.target.value })}
          title="Multi-token AND search across match, selection, notes, sport, market, grade, phase, source. Prefix id: for exact bet_id."
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          <kbd className="kbd">/</kbd>
        </span>
      </div>
      {searchTokens.length > 1 && (
        <p className="-mt-2 mb-2 font-mono text-[10px] text-muted-foreground">
          Full-text AND · {searchTokens.join(" ∩ ")}
        </p>
      )}

      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-1.5">
        {resultChips.map((c) => {
          const on = resultChipOn(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => applyResultChip(c.id)}
              aria-pressed={on}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors",
                on
                  ? c.activeClass
                  : "border-hairline bg-transparent text-muted-foreground hover:border-gold/50 hover:text-foreground"
              )}
            >
              {c.label}
              <span className="ml-1.5 font-mono tabular-nums">{c.count}</span>
            </button>
          );
        })}
      </div>

      {showFilters && (
        <div className="gold-card mb-3 shrink-0 space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label
                htmlFor="ledger-date-from"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                From
              </label>
              <FilterDateInput
                id="ledger-date-from"
                value={filters.dateFrom}
                onChange={(dateFrom) => setFilters({ dateFrom })}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ledger-date-to"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                To
              </label>
              <FilterDateInput
                id="ledger-date-to"
                value={filters.dateTo}
                onChange={(dateTo) => setFilters({ dateTo })}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ledger-odds-min"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Odds min
              </label>
              <Input
                id="ledger-odds-min"
                type="number"
                step="0.01"
                value={filters.oddsMin}
                onChange={(e) => setFilters({ oddsMin: e.target.value })}
                className="h-10 font-mono text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ledger-odds-max"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Odds max
              </label>
              <Input
                id="ledger-odds-max"
                type="number"
                step="0.01"
                value={filters.oddsMax}
                onChange={(e) => setFilters({ oddsMax: e.target.value })}
                className="h-10 font-mono text-sm"
              />
            </div>
          </div>
          <ChipMulti
            label="Result"
            options={resultOpts}
            selected={filters.results}
            onChange={(results) => setFilters({ results })}
            resultTones
          />
          <ChipMulti
            label="Phase"
            options={phaseOpts}
            selected={filters.phases}
            onChange={(phases) => setFilters({ phases })}
          />
          <ChipMulti
            label="Sport"
            options={sportOpts}
            selected={filters.sports}
            onChange={(sports) => setFilters({ sports })}
          />
          <ChipMulti
            label="Grade"
            options={gradeOpts}
            selected={filters.grades}
            onChange={(grades) => setFilters({ grades })}
          />
          <ChipMulti
            label="Band"
            options={bandOpts}
            selected={filters.oddsBands}
            onChange={(oddsBands) => setFilters({ oddsBands })}
          />
          <ChipMulti
            label="Market"
            options={marketOpts}
            selected={filters.marketTypes}
            onChange={(marketTypes) => setFilters({ marketTypes })}
          />
        </div>
      )}

      {!threePane && (
        <div className="gold-card mb-3 flex shrink-0 flex-wrap items-end gap-x-5 gap-y-3 p-3">
          {kpiBlock}
          <StatusOverview byResult={kpis.byResult} compact />
          <Button
            size="sm"
            variant="gold"
            className="ml-auto"
            onClick={exportLog}
          >
            <Download className="h-3.5 w-3.5" />
            Export log
          </Button>
          {!dock && <BookRiskCard className="w-full" />}
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        {threePane && (
          <aside className="flex w-[240px] shrink-0 flex-col gap-2 overflow-y-auto">
            <GoldCard className="space-y-3 p-3">{kpiBlock}</GoldCard>
            <GoldCard className="p-3">
              <StatusOverview byResult={kpis.byResult} />
            </GoldCard>
            <Button size="sm" variant="gold" onClick={exportLog}>
              <Download className="h-3.5 w-3.5" />
              Export log
            </Button>
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div ref={parentRef} className="min-h-0 flex-1 overflow-auto pr-0.5">
            <div
              className="relative"
              style={{ height: Math.max(virtualizer.getTotalSize(), 1) }}
            >
              {virtualizer.getVirtualItems().map((vi) => {
                const row = displayRows[vi.index];
                if (!row) return null;
                const insight = insightById.get(String(row.bet_id)) || null;
                return (
                  <div
                    key={row.bet_id}
                    className="absolute left-0 w-full"
                    style={{
                      height: vi.size,
                      transform: `translateY(${vi.start}px)`,
                    }}
                  >
                    <TicketCard
                      bet={row}
                      selected={selectedBetId === row.bet_id}
                      insight={insight}
                      onSelect={() => selectRow(row.bet_id)}
                    />
                  </div>
                );
              })}
            </div>
            {displayRows.length === 0 && (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No bets match filters.
              </div>
            )}
          </div>
        </div>

        {dock && (
          <aside className="gold-card flex w-[320px] shrink-0 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline-muted px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
                Case File
              </div>
              {selected && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => setSelectedBetId(null)}
                >
                  <X className="h-3.5 w-3.5" />
                  Close
                </Button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {selected ? (
                <CaseFileContent bet={selected} />
              ) : (
                <p className="px-1 py-8 text-center text-xs text-muted-foreground">
                  Select a ticket for the Case File
                </p>
              )}
            </div>
            <div className="shrink-0 border-t border-hairline-muted p-3">
              <BookRiskInner />
            </div>
          </aside>
        )}
      </div>

      <BetDetailModal
        bet={selected}
        open={showModal}
        onOpenChange={(o) => !o && setSelectedBetId(null)}
      />
    </div>
  );
}
