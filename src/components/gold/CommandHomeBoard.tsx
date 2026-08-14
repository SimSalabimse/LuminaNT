import { GoldCard } from "@/components/gold/GoldCard";
import { TeamMark } from "@/components/gold/TeamMark";
import { InertOneXTwo } from "@/components/gold/FeaturedEventCard";
import { OsloKoChip } from "@/components/gold/OsloKoChip";
import { entityKindForSport } from "@/lib/sportPlates";
import { extract1x2, matchKey, type OddsMatchRow } from "@/lib/odds";
import type { DeskInsight } from "@/lib/deskInsights";
import type { ShortlistCard } from "@/lib/capital";
import { cn, formatPct } from "@/lib/utils";
import type { OddsLine } from "@/types";

export { formatKoShort } from "@/components/gold/OsloKoChip";

function PanelHead({
  title,
  hint,
  onViewAll,
}: {
  title: string;
  hint?: string;
  onViewAll?: () => void;
}) {
  return (
    <div className="flex h-[var(--home-panel-head,40px)] shrink-0 items-center justify-between border-b border-[rgba(201,162,39,0.18)] px-3.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E0B83A]">
        {title}
      </span>
      {onViewAll ? (
        <button
          type="button"
          className="text-[11px] uppercase tracking-[0.14em] text-[#E0B83A] hover:text-[#F5D76A]"
          onClick={onViewAll}
        >
          View all
        </button>
      ) : (
        hint && (
          <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

export function LiveOddsFeed({
  rows,
  staleReason,
  watchedKeys,
  onOpen,
  onViewAll,
  fill = true,
}: {
  rows: OddsMatchRow[];
  staleReason: string | null;
  watchedKeys?: Set<string>;
  onOpen: (line: OddsLine) => void;
  onViewAll?: () => void;
  fill?: boolean;
}) {
  return (
    <GoldCard
      className={cn(
        "flex flex-col",
        fill ? "min-h-0 flex-1 overflow-hidden" : "shrink-0"
      )}
    >
      <PanelHead title="Live odds feed" hint="collection" onViewAll={onViewAll} />
      {staleReason ? (
        <p className="px-3 py-2 text-[12px] text-pending">{staleReason}</p>
      ) : (
        <div className={fill ? "min-h-0 flex-1 overflow-auto" : undefined}>
          {rows.length === 0 ? (
            <p className="px-3 py-3 text-[12px] text-muted-foreground">
              No collection lines.
            </p>
          ) : (
            rows.map((row) => {
              const x12 = extract1x2(row.lines);
              const open = x12.one || x12.draw || x12.two || row.primary;
              const watched = watchedKeys?.has(matchKey(row.match));
              const kind = entityKindForSport(row.sport);
              return (
                <button
                  key={row.event_id}
                  type="button"
                  className={cn(
                    "flex min-h-[var(--home-row-live,56px)] w-full items-center gap-2 border-t border-[rgba(201,162,39,0.1)] px-2.5 py-2 text-left hover:bg-gold/[0.04]",
                    watched && "bg-[rgba(201,162,39,0.06)]"
                  )}
                  onClick={() => onOpen(open)}
                >
                  <div className="flex shrink-0 items-center gap-1">
                    {row.home ? (
                      <TeamMark
                        name={row.home}
                        kind={kind}
                        sport={row.sport}
                        size={28}
                      />
                    ) : null}
                    {row.away ? (
                      <TeamMark
                        name={row.away}
                        kind={kind}
                        sport={row.sport}
                        size={28}
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[12px] uppercase text-match-ink-muted">
                      <span className="truncate">
                        {row.sport}
                        {row.league ? ` · ${row.league}` : ""}
                      </span>
                      {watched && (
                        <span className="shrink-0 rounded px-1 py-px text-[8px] tracking-wider text-[#1a1408] bg-[#C9A227]">
                          Watch
                        </span>
                      )}
                    </div>
                    <div
                      className="truncate text-[14px] font-semibold leading-tight text-match-ink"
                      data-match-title
                    >
                      {row.home && row.away
                        ? `${row.home} vs ${row.away}`
                        : row.match}
                    </div>
                  </div>
                  <InertOneXTwo oneXTwo={x12} fallback={row.primary} />
                  <OsloKoChip kickoffIso={row.kickoff_iso || row.kickoff} />
                </button>
              );
            })
          )}
        </div>
      )}
    </GoldCard>
  );
}

export function MarketWatch({ cards }: { cards: ShortlistCard[] }) {
  return (
    <GoldCard className="flex max-h-[240px] shrink-0 flex-col overflow-hidden min-[1440px]:max-h-[280px]">
      <PanelHead title="Market watch" hint="considered" />
      <div className="grid grid-cols-[1fr_64px_72px] gap-x-2 border-b border-[rgba(201,162,39,0.12)] px-3 py-1 text-[10px] uppercase text-muted-foreground">
        <span>Market</span>
        <span className="text-right">Odds</span>
        <span className="text-right">EV</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {cards.length === 0 ? (
          <p className="px-3 py-2 text-[12px] text-muted-foreground">
            No PLACE_THESE rows.
          </p>
        ) : (
          cards.map((c) => {
            const ev = c.ev != null && Number.isFinite(c.ev) ? c.ev : null;
            const home = (c.match || "").split(/\s+vs\s+/i)[0] || c.match;
            return (
              <div
                key={c.id}
                className="grid min-h-[var(--home-row-watch,40px)] grid-cols-[1fr_64px_72px] items-center gap-x-2 border-t border-[rgba(201,162,39,0.1)] px-3 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <TeamMark
                    name={home}
                    kind={entityKindForSport(c.sport)}
                    sport={c.sport}
                    size={28}
                  />
                  <div className="min-w-0">
                    <div
                      className="truncate text-[14px] font-medium text-match-ink"
                      data-match-title
                    >
                      {c.selection || c.match}
                    </div>
                    <div className="truncate text-[12px] text-match-ink-muted">
                      {c.match}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-[14px] tabular-nums text-[#E0B83A]">
                  {c.odds ? c.odds.toFixed(2) : "—"}
                </div>
                <div
                  className={cn(
                    "text-right font-mono text-[14px] tabular-nums",
                    ev == null
                      ? "text-muted-foreground"
                      : ev >= 0
                        ? "text-profit"
                        : "text-loss"
                  )}
                >
                  {ev == null ? "—" : formatPct(ev)}
                </div>
              </div>
            );
          })
        )}
      </div>
    </GoldCard>
  );
}

export function UpcomingMatches({
  rows,
  onOpen,
  onViewAll,
  fill = true,
}: {
  rows: OddsMatchRow[];
  onOpen: (line: OddsLine) => void;
  onViewAll?: () => void;
  fill?: boolean;
}) {
  return (
    <GoldCard
      className={cn(
        "flex flex-col",
        fill ? "min-h-0 flex-1 overflow-hidden" : "shrink-0"
      )}
    >
      <PanelHead title="Upcoming matches" hint="collection" onViewAll={onViewAll} />
      <div className={fill ? "min-h-0 flex-1 overflow-auto" : undefined}>
        {rows.length === 0 ? (
          <p className="px-3 py-3 text-[12px] text-muted-foreground">
            No upcoming kickoffs on this-run collection.
          </p>
        ) : (
          rows.map((row) => {
            const x12 = extract1x2(row.lines);
            const open = x12.one || row.primary;
            const kind = entityKindForSport(row.sport);
            return (
              <button
                key={row.event_id}
                type="button"
                className="flex min-h-[var(--home-row-upcoming,64px)] w-full items-center gap-2.5 border-t border-[rgba(201,162,39,0.1)] px-2.5 py-2.5 text-left hover:bg-gold/[0.04]"
                onClick={() => onOpen(open)}
              >
                <TeamMark
                  name={row.league || row.sport}
                  kind="league"
                  sport={row.sport}
                  size={56}
                  fallbackPlate
                  className="rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold uppercase text-match-ink-muted">
                    {row.sport}
                    {row.league ? ` · ${row.league}` : ""}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    {row.home ? (
                      <TeamMark
                        name={row.home}
                        kind={kind}
                        sport={row.sport}
                        size={28}
                      />
                    ) : null}
                    <span
                      className="min-w-0 truncate text-[15px] font-semibold leading-tight text-match-ink"
                      data-match-title
                    >
                      {row.home && row.away
                        ? `${row.home} vs ${row.away}`
                        : row.match}
                    </span>
                    {row.away ? (
                      <TeamMark
                        name={row.away}
                        kind={kind}
                        sport={row.sport}
                        size={28}
                      />
                    ) : null}
                  </div>
                </div>
                <InertOneXTwo oneXTwo={x12} fallback={row.primary} compact />
                <OsloKoChip kickoffIso={row.kickoff_iso || row.kickoff} />
              </button>
            );
          })
        )}
      </div>
    </GoldCard>
  );
}

export function SystemStatus({
  canBet,
  betLabel,
  regime,
  gate,
  hitLabel,
  host,
}: {
  canBet: boolean;
  betLabel: string;
  regime: string | null;
  gate: string;
  hitLabel: string;
  host: string;
}) {
  return (
    <GoldCard className="flex min-h-0 flex-col p-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E0B83A]">
        System status
      </div>
      <div className="mt-2 flex min-h-0 flex-1 items-center gap-3">
        <div
          className={cn(
            "flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center rounded-full border-[3px]",
            canBet
              ? "border-[#C9A227] text-[#E0B83A]"
              : "border-loss/60 text-loss"
          )}
        >
          <span className="text-[9px] uppercase tracking-[0.16em]">
            {canBet ? "YES" : "NO"}
          </span>
          <span className="text-[11px] font-semibold">{gate}</span>
        </div>
        <dl className="min-w-0 flex-1 space-y-1 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Can bet</dt>
            <dd className="font-medium">{betLabel}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Risk mode</dt>
            <dd className="truncate font-medium">{regime || "—"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Recent hit</dt>
            <dd className="font-mono tabular-nums">{hitLabel}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Host</dt>
            <dd className="truncate">{host}</dd>
          </div>
        </dl>
      </div>
    </GoldCard>
  );
}

export function DeskInsightStrip({ items }: { items: DeskInsight[] }) {
  return (
    <GoldCard className="flex min-h-0 flex-col overflow-hidden">
      <PanelHead title="Desk-run insights" />
      <div className="flex min-h-0 flex-1 gap-2 overflow-x-auto p-2">
        {items.length === 0 ? (
          <p className="px-2 py-2 text-[12px] text-muted-foreground">
            No desk-run events or lessons on this snapshot.
          </p>
        ) : (
          items.map((it) => (
            <div
              key={it.id}
              className="flex w-[210px] shrink-0 gap-2 rounded-lg border border-[rgba(201,162,39,0.18)] bg-[#0c0a06] p-2"
            >
              {it.artName ? (
                <TeamMark
                  name={it.artName}
                  kind="team"
                  sport={it.sport}
                  size={28}
                />
              ) : null}
              <div className="min-w-0">
                <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-gold/70">
                  {it.kicker}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[12px] font-medium leading-snug">
                  {it.title}
                </div>
                <div className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">
                  {it.body}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </GoldCard>
  );
}
