/**
 * Odds workspace — this-run NT Oddsen collection. Display-only.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ChevronRight,
  Clock,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { GoldCard } from "@/components/gold/GoldCard";
import { InertOneXTwo } from "@/components/gold/FeaturedEventCard";
import { useDataStore } from "@/stores/data-store";
import {
  collectionStaleReason,
  extract1x2,
  filterOddsLines,
  formatOsloKickoff,
  groupOddsByMatch,
  sortOddsLines,
  uniqueOddsField,
  upcomingMatchRows,
  type OddsBoardMode,
  type OddsMatchRow,
} from "@/lib/odds";
import type { OddsLine, OddsTimeWindow } from "@/types";
import { cn, formatPctPoints, truncate } from "@/lib/utils";
import { parseBoardCoverageJson, topFamilyEntries } from "@/lib/boardCoverage";
import { FileLink } from "@/components/layout/FileLink";
import { colorForSport } from "@/lib/palette";

const TIME_WINDOWS: { id: OddsTimeWindow; label: string }[] = [
  { id: "all", label: "All" },
  { id: "next_3h", label: "Next 3h" },
  { id: "today", label: "Today" },
  { id: "today_tomorrow", label: "Today + tomorrow" },
  { id: "tomorrow", label: "Tomorrow" },
];

const LINE_COLS =
  "grid-cols-[72px_minmax(100px,0.9fr)_minmax(140px,1.3fr)_minmax(140px,1.4fr)_56px_52px_28px]";

function ChipMulti({
  label,
  options,
  selected,
  onChange,
  max = 16,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (v: string[]) => void;
  max?: number;
}) {
  if (!options.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 shrink-0 text-[10px] uppercase tracking-[0.16em] text-gold/80">
        {label}
      </span>
      {options.slice(0, max).map((o) => {
        const on = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() =>
              onChange(on ? selected.filter((x) => x !== o) : [...selected, o])
            }
            className={cn(
              "max-w-[160px] truncate rounded-md border px-1.5 py-0.5 text-[11px] transition-colors",
              on
                ? "border-primary/40 bg-primary/20 text-primary"
                : "border-hairline-muted text-muted-foreground hover:bg-secondary"
            )}
            title={o}
          >
            {o || "(empty)"}
          </button>
        );
      })}
      {options.length > max && (
        <span className="text-[10px] text-muted-foreground">
          +{options.length - max}
        </span>
      )}
    </div>
  );
}

function SortTh({
  id,
  label,
  sorting,
  onSort,
  className,
}: {
  id: string;
  label: string;
  sorting: { id: string; desc: boolean };
  onSort: (id: string) => void;
  className?: string;
}) {
  const active = sorting.id === id;
  return (
    <button
      type="button"
      onClick={() => onSort(id)}
      className={cn(
        "text-left text-[10px] font-semibold uppercase tracking-wider text-gold/70 transition-colors hover:text-gold",
        active && "text-gold",
        className
      )}
    >
      {label}
      {active ? (sorting.desc ? " ↓" : " ↑") : ""}
    </button>
  );
}

function KickoffCell({ line }: { line: { kickoff?: string; kickoff_iso?: string } }) {
  const ko = formatOsloKickoff(line);
  return (
    <div className="min-w-0">
      <div className="font-mono text-xs tabular-nums">{ko.primary}</div>
      {ko.secondary && (
        <div className="text-[10px] leading-none text-muted-foreground">
          {ko.secondary}
        </div>
      )}
    </div>
  );
}

function selectLineForRow(row: OddsMatchRow): OddsLine {
  const x12 = extract1x2(row.lines);
  return x12.one || x12.two || x12.draw || row.primary;
}

function UpcomingRail({
  rows,
  staleReason,
  selectedEventId,
  onSelect,
}: {
  rows: OddsMatchRow[];
  staleReason: string | null;
  selectedEventId: string | null;
  onSelect: (line: OddsLine) => void;
}) {
  return (
    <GoldCard className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-hairline-muted px-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
          Upcoming
        </span>
        {!staleReason && (
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {rows.length}
          </span>
        )}
      </div>
      {staleReason ? (
        <p className="px-2 py-2 text-[12px] text-pending">{staleReason}</p>
      ) : rows.length === 0 ? (
        <p className="px-2 py-2 text-[13px] text-muted-foreground">
          No upcoming kickoffs.
        </p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          {rows.map((row) => {
            const x12 = extract1x2(row.lines);
            const home = x12.one;
            const away = x12.two;
            const ko = formatOsloKickoff(row);
            const active = selectedEventId === row.event_id;
            return (
              <button
                key={row.event_id}
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 border-t border-hairline-muted px-2 py-1.5 text-left transition-colors duration-[180ms]",
                  active ? "bg-primary/12" : "hover:bg-gold/[0.06]"
                )}
                onClick={() => onSelect(selectLineForRow(row))}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: colorForSport(row.sport) }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium">{row.match}</div>
                  <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
                    {ko.primary}
                    {ko.secondary ? ` · ${ko.secondary}` : ""}
                  </div>
                </div>
                {home || away ? (
                  <div className="flex shrink-0 items-baseline gap-2 font-mono text-[12px] tabular-nums">
                    {home && (
                      <span>
                        <span className="text-[10px] text-gold/80">1 </span>
                        {home.decimal_odds.toFixed(2)}
                      </span>
                    )}
                    {away && (
                      <span>
                        <span className="text-[10px] text-gold/80">2 </span>
                        {away.decimal_odds.toFixed(2)}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="shrink-0 font-mono text-[12px] tabular-nums">
                    {row.primary.decimal_odds.toFixed(2)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </GoldCard>
  );
}

function OddsDetailPanel({
  line,
  siblings,
  onClose,
  onSelectSibling,
}: {
  line: OddsLine;
  siblings: OddsLine[];
  onClose: () => void;
  onSelectSibling: (id: string) => void;
}) {
  return (
    <GoldCard className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-2 border-b border-hairline-muted p-4">
        <div className="min-w-0">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
            Match detail
          </div>
          <h2 className="truncate text-base font-semibold leading-snug">
            {line.match}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {line.sport}
            {line.league ? ` · ${line.league}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-gold/[0.08]"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-hairline-muted bg-[#10141C] p-3">
            <div className="text-[10px] uppercase text-muted-foreground">
              Kick-off
            </div>
            <div className="mt-0.5 font-mono">
              {(() => {
                const ko = formatOsloKickoff(line);
                return ko.secondary ? `${ko.primary} · ${ko.secondary}` : ko.primary;
              })()}
            </div>
          </div>
          <div className="rounded-xl border border-hairline-muted bg-[#10141C] p-3">
            <div className="text-[10px] uppercase text-muted-foreground">
              Event id
            </div>
            <div className="mt-0.5 truncate font-mono text-xs">{line.event_id}</div>
          </div>
        </div>

        <div className="rounded-xl border border-primary/25 bg-primary/[0.07] p-3">
          <div className="text-[10px] uppercase tracking-wider text-primary/80">
            Selected line
          </div>
          <div className="mt-1 font-medium">{line.selection_label}</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-semibold tabular-nums text-primary">
              {line.decimal_odds.toFixed(2)}
            </span>
            <span className="text-sm text-muted-foreground">
              implied {formatPctPoints(line.implied_prob * 100, 1)}
            </span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Market: {line.market || "—"}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">
            Other markets · same match ({siblings.length})
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {siblings.map((s) => {
              const active = s.id === line.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSibling(s.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                    active
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-transparent text-muted-foreground hover:bg-gold/[0.06] hover:text-foreground"
                  )}
                >
                  <span className="truncate">{s.selection_label}</span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {s.decimal_odds.toFixed(2)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-t border-hairline-muted p-4">
        <p className="text-center text-[11px] text-muted-foreground">
          Lines are display-only — skills / desk-run author picks.
        </p>
      </div>
    </GoldCard>
  );
}

export function Odds() {
  const odds = useDataStore((s) => s.odds);
  const filters = useDataStore((s) => s.oddsFilters);
  const setFilters = useDataStore((s) => s.setOddsFilters);
  const resetFilters = useDataStore((s) => s.resetOddsFilters);
  const selectedId = useDataStore((s) => s.selectedOddsLineId);
  const setSelectedId = useDataStore((s) => s.setSelectedOddsLineId);
  const collectOdds = useDataStore((s) => s.collectOdds);
  const collecting = useDataStore((s) => s.oddsCollecting);
  const refresh = useDataStore((s) => s.refresh);
  const refreshing = useDataStore((s) => s.refreshing);
  const snapshot = useDataStore((s) => s.snapshot);
  const boardCov = useMemo(
    () =>
      snapshot?.board_coverage
        ? parseBoardCoverageJson(
            JSON.stringify(snapshot.board_coverage),
            snapshot.board_coverage_path
          )
        : null,
    [snapshot?.board_coverage, snapshot?.board_coverage_path]
  );
  const midFamilies = boardCov ? topFamilyEntries(boardCov.family_counts, 6) : [];

  const [showFilters, setShowFilters] = useState(true);
  const [boardMode, setBoardMode] = useState<OddsBoardMode>("matches");
  const [sorting, setSorting] = useState({ id: "kickoff", desc: false });
  const parentRef = useRef<HTMLDivElement>(null);

  const sports = useMemo(
    () => uniqueOddsField(odds.lines, "sport"),
    [odds.lines]
  );
  const leagues = useMemo(
    () => uniqueOddsField(odds.lines, "league"),
    [odds.lines]
  );

  const filteredLines = useMemo(() => {
    const filtered = filterOddsLines(odds.lines, filters);
    return sortOddsLines(filtered, sorting.id, sorting.desc);
  }, [odds.lines, filters, sorting]);

  /** Match rows: group then order by primary line fields (same column sort as lines). */
  const matchRows = useMemo(() => {
    const grouped = groupOddsByMatch(filteredLines);
    if (grouped.length <= 1) return grouped;
    const primaryOrder = sortOddsLines(
      grouped.map((r) => r.primary),
      sorting.id,
      sorting.desc
    );
    const byPrimaryId = new Map(grouped.map((r) => [r.primary.id, r]));
    return primaryOrder.map((p) => byPrimaryId.get(p.id)!);
  }, [filteredLines, sorting]);

  const selected = useMemo(
    () => odds.lines.find((l) => l.id === selectedId) || null,
    [odds.lines, selectedId]
  );

  const siblings = useMemo(() => {
    if (!selected) return [];
    return odds.lines
      .filter((l) => l.event_id === selected.event_id)
      .sort((a, b) => a.decimal_odds - b.decimal_odds);
  }, [odds.lines, selected]);

  const staleReason = useMemo(
    () => collectionStaleReason(snapshot),
    [snapshot]
  );

  const upcoming = useMemo(
    () => (staleReason ? [] : upcomingMatchRows(odds.lines, 6)),
    [odds.lines, staleReason]
  );

  const nMatches = matchRows.length;
  const nFilteredLines = filteredLines.length;
  const rowCount = boardMode === "matches" ? nMatches : nFilteredLines;
  const matchMode = boardMode === "matches";

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (matchMode ? 92 : 40),
    overscan: matchMode ? 8 : 18,
    measureElement: matchMode
      ? (el) => el.getBoundingClientRect().height
      : undefined,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [boardMode, virtualizer]);

  const onSort = (id: string) => {
    setSorting((s) =>
      s.id === id ? { id, desc: !s.desc } : { id, desc: id === "kickoff" ? false : true }
    );
  };

  const collectedLabel = odds.collected_at
    ? new Date(odds.collected_at).toLocaleString("nb-NO", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  const hasFilters =
    filters.search ||
    filters.sports.length > 0 ||
    filters.leagues.length > 0 ||
    filters.timeWindow !== "all" ||
    filters.minOdds ||
    filters.maxOdds;

  const upcomingRail = (
    <UpcomingRail
      rows={upcoming}
      staleReason={staleReason}
      selectedEventId={selected?.event_id ?? null}
      onSelect={(line) => setSelectedId(line.id)}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 bg-[#05070B]">
      <div className="flex shrink-0 flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <h1 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
            Odds
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>
              {odds.n_events} matches · {odds.n_lines} lines
              {midFamilies.length > 0 && (
                <span>
                  {" "}
                  · mid {midFamilies.map(([k, n]) => `${k} ${n}`).join(" · ")}
                </span>
              )}
              {hasFilters && (
                <span className="text-primary">
                  {" "}
                  · showing {nMatches} matches / {nFilteredLines} lines
                </span>
              )}
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Updated {collectedLabel}
            </span>
            {odds.source && (
              <>
                <span className="text-muted-foreground/50">·</span>
                <span
                  className="max-w-[280px] truncate font-mono text-[11px]"
                  title={odds.source}
                >
                  {odds.source.split(/[/\\]/).slice(-2).join("/")}
                </span>
              </>
            )}
            {snapshot?.odds_window &&
              (snapshot.odds_window.from || snapshot.odds_window.to) && (
                <>
                  <span className="text-muted-foreground/50">·</span>
                  <span className="font-mono text-[11px]">
                    {String(snapshot.odds_window.from || "—")}
                    {" → "}
                    {String(snapshot.odds_window.to || "—")}
                    {snapshot.odds_window.live ? " · live" : ""}
                  </span>
                </>
              )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {staleReason && (
            <Badge variant="warning" className="h-7">
              {staleReason}
            </Badge>
          )}
          {snapshot?.coverage_ledger_path && (
            <FileLink
              path={snapshot.coverage_ledger_path}
              label="Open coverage ledger"
              className="h-7 rounded-[6px] border border-hairline px-2"
            />
          )}
          <div className="inline-flex items-center rounded-md border border-hairline p-0.5">
            {(
              [
                { id: "matches" as const, label: "Matches" },
                { id: "lines" as const, label: "Lines" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBoardMode(m.id)}
                className={cn(
                  "rounded px-2.5 py-1 text-[11px] transition-colors",
                  boardMode === m.id
                    ? "bg-primary/20 font-medium text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 border-hairline"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 border-hairline"
            disabled={refreshing || collecting}
            onClick={() => refresh({ runNtRefresh: false })}
          >
            {refreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Reload
          </Button>
          <Button
            variant="gold"
            size="sm"
            className="gap-1.5"
            disabled={collecting}
            onClick={() => collectOdds()}
          >
            {collecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Collect from NT
          </Button>
        </div>
      </div>

      {showFilters && (
        <GoldCard className="shrink-0 space-y-2.5 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] max-w-md flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                data-shortcut="odds-search"
                className="h-8 border-hairline pl-8 text-sm"
                placeholder="Search match, selection, league…"
                value={filters.search}
                onChange={(e) => setFilters({ search: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-muted-foreground">
                Min odds
              </span>
              <Input
                className="h-8 w-16 border-hairline font-mono text-sm"
                inputMode="decimal"
                placeholder="1.5"
                value={filters.minOdds}
                onChange={(e) => setFilters({ minOdds: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-muted-foreground">
                Max
              </span>
              <Input
                className="h-8 w-16 border-hairline font-mono text-sm"
                inputMode="decimal"
                placeholder="5"
                value={filters.maxOdds}
                onChange={(e) => setFilters({ maxOdds: e.target.value })}
              />
            </div>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => resetFilters()}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-14 text-[10px] uppercase tracking-[0.16em] text-gold/80">
              Time
            </span>
            {TIME_WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setFilters({ timeWindow: w.id })}
                className={cn(
                  "rounded-md border px-2 py-0.5 text-[11px] transition-colors",
                  filters.timeWindow === w.id
                    ? "border-primary/40 bg-primary/20 text-primary"
                    : "border-hairline-muted text-muted-foreground hover:bg-secondary"
                )}
              >
                {w.label}
              </button>
            ))}
          </div>

          <ChipMulti
            label="Sport"
            options={sports}
            selected={filters.sports}
            onChange={(sports) => setFilters({ sports })}
          />
          <ChipMulti
            label="League"
            options={leagues}
            selected={filters.leagues}
            onChange={(leagues) => setFilters({ leagues })}
            max={12}
          />
        </GoldCard>
      )}

      <div className="min-[1440px]:hidden shrink-0">{upcomingRail}</div>

      <div
        className={cn(
          "grid min-h-0 flex-1 gap-3",
          selected
            ? "lg:grid-cols-[1fr_minmax(260px,320px)] min-[1440px]:grid-cols-[1fr_minmax(260px,320px)_260px]"
            : "min-[1440px]:grid-cols-[1fr_260px]"
        )}
      >
        <GoldCard className="flex min-h-0 flex-col overflow-hidden">
          {!matchMode && (
            <div
              className={cn(
                "gold-table-head grid shrink-0 gap-2 px-3 py-2",
                LINE_COLS
              )}
            >
              <SortTh id="kickoff" label="Start" sorting={sorting} onSort={onSort} />
              <SortTh
                id="sport"
                label="Sport / league"
                sorting={sorting}
                onSort={onSort}
              />
              <SortTh id="match" label="Match" sorting={sorting} onSort={onSort} />
              <SortTh
                id="selection"
                label="Selection"
                sorting={sorting}
                onSort={onSort}
              />
              <SortTh
                id="odds"
                label="Odds"
                sorting={sorting}
                onSort={onSort}
                className="text-right"
              />
              <SortTh
                id="implied"
                label="Impl."
                sorting={sorting}
                onSort={onSort}
                className="text-right"
              />
              <span />
            </div>
          )}

          {rowCount === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="max-w-sm text-sm text-muted-foreground">
                {odds.n_lines === 0
                  ? "No odds loaded. Run collect / desk-run, or connect a tracker with data/odds/latest.json or artifacts/odds_structured.json (Odds reads structured files)."
                  : "No lines match the current filters."}
              </p>
              {odds.n_lines === 0 && (
                <Button
                  variant="gold"
                  size="sm"
                  disabled={collecting}
                  onClick={() => collectOdds()}
                >
                  Collect from NT
                </Button>
              )}
              {!snapshot && (
                <p className="text-xs text-muted-foreground">
                  Connect the tracker repo in Settings first.
                </p>
              )}
            </div>
          ) : (
            <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto">
              <div
                style={{ height: virtualizer.getTotalSize(), position: "relative" }}
              >
                {virtualizer.getVirtualItems().map((vr) => {
                  if (matchMode) {
                    const row = matchRows[vr.index];
                    const line = row.primary;
                    const x12 = extract1x2(row.lines);
                    const hasX12 = Boolean(x12.one || x12.draw || x12.two);
                    const active =
                      selected != null && selected.event_id === row.event_id;
                    return (
                      <div
                        key={row.event_id}
                        data-index={vr.index}
                        ref={virtualizer.measureElement}
                        className="absolute left-0 w-full px-2 py-1"
                        style={{ transform: `translateY(${vr.start}px)` }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(selectLineForRow(row).id)}
                          className={cn(
                            "gold-card flex w-full items-center gap-3 px-3 py-2 text-left transition-[border-color,box-shadow] duration-[180ms]",
                            active && "gold-card-hero"
                          )}
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: colorForSport(row.sport) }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-2">
                              <span className="truncate text-[11px] text-muted-foreground">
                                {row.sport}
                                {row.league ? ` · ${truncate(row.league, 28)}` : ""}
                              </span>
                              <span className="ml-auto shrink-0">
                                <KickoffCell line={row} />
                              </span>
                            </div>
                            <div
                              className="truncate text-[13px] font-medium"
                              title={row.match}
                            >
                              {row.match}
                            </div>
                            {hasX12 ? (
                              <div className="mt-1">
                                <InertOneXTwo oneXTwo={x12} compact />
                              </div>
                            ) : (
                              <div className="mt-0.5 truncate text-[12px] text-muted-foreground">
                                {line.selection_label}
                                <span className="ml-1.5 font-mono tabular-nums text-primary">
                                  {line.decimal_odds.toFixed(2)}
                                </span>
                              </div>
                            )}
                          </div>
                          <span
                            className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground"
                            title={`${row.lineCount} lines · ${row.marketCount} markets`}
                          >
                            {row.lineCount} {row.lineCount === 1 ? "line" : "lines"}
                          </span>
                        </button>
                      </div>
                    );
                  }

                  const line = filteredLines[vr.index];
                  const active = line.id === selectedId;
                  return (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => setSelectedId(line.id)}
                      className={cn(
                        "gold-row absolute left-0 grid w-full items-center gap-2 px-3 text-left text-[13px] transition-colors duration-[180ms]",
                        LINE_COLS,
                        active && "gold-row-active"
                      )}
                      style={{
                        height: vr.size,
                        transform: `translateY(${vr.start}px)`,
                      }}
                    >
                      <KickoffCell line={line} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">
                          {line.sport}
                        </div>
                        <div className="truncate text-[10px] text-muted-foreground">
                          {truncate(line.league, 36)}
                        </div>
                      </div>
                      <div className="truncate font-medium" title={line.match}>
                        {line.match}
                      </div>
                      <div
                        className="truncate text-muted-foreground"
                        title={line.selection_label}
                      >
                        {line.selection_label}
                      </div>
                      <div className="text-right font-mono font-semibold tabular-nums text-primary">
                        {line.decimal_odds.toFixed(2)}
                      </div>
                      <div className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                        {(line.implied_prob * 100).toFixed(0)}%
                      </div>
                      <ChevronRight
                        className={cn(
                          "h-3.5 w-3.5 justify-self-end text-muted-foreground/40",
                          active && "text-primary"
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="shrink-0 border-t border-hairline-muted px-3 py-1.5 text-center text-[11px] text-muted-foreground">
            Lines are display-only — skills / desk-run author picks.
          </p>
        </GoldCard>

        {selected && (
          <div className="hidden min-h-0 lg:block">
            <OddsDetailPanel
              line={selected}
              siblings={siblings}
              onClose={() => setSelectedId(null)}
              onSelectSibling={(id) => setSelectedId(id)}
            />
          </div>
        )}

        <div className="hidden min-h-0 min-[1440px]:block">{upcomingRail}</div>
      </div>

      {selected && (
        <GoldCard className="flex shrink-0 items-center justify-between gap-3 p-3 lg:hidden">
          <div className="min-w-0">
            <div className="truncate text-xs text-muted-foreground">
              {selected.match}
            </div>
            <div className="truncate text-sm font-medium">
              {selected.selection_label}{" "}
              <span className="font-mono text-primary">
                @{selected.decimal_odds.toFixed(2)}
              </span>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="border-hairline"
            onClick={() => setSelectedId(null)}
          >
            Close
          </Button>
        </GoldCard>
      )}
    </div>
  );
}
