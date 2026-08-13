/**
 * First-class Match Simulator surface — numbers only from match_sim_v2 SSOT.
 * Never invents λ, markets, corners, cards, or props.
 */
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/EmptyState";
import { cn } from "@/lib/utils";
import {
  dataQualityBadge,
  formatLambda,
  formatProb,
  hasUsableMatchSim,
  matrixCells,
  nestedMarket,
  normalizeMatchSim,
  secondaryLabel,
  topScorelines,
} from "@/lib/matchSim";
import type { MatchSimMatch, MatchSimV2 } from "@/types";
import { ChevronDown, ChevronRight, Crosshair } from "lucide-react";
import { formatDateTimeNb } from "@/lib/format";

function QualityBadge({ q }: { q?: string }) {
  const b = dataQualityBadge(q);
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-5 px-1.5 text-[9px] uppercase tracking-wider font-mono",
        b.tone === "ok" && "border-profit/40 text-profit",
        b.tone === "warn" && "border-pending/40 text-pending",
        b.tone === "bad" && "border-loss/40 text-loss",
        b.tone === "muted" && "border-white/15 text-muted-foreground"
      )}
    >
      {b.label}
    </Badge>
  );
}

function ScoreHeat({ m }: { m: MatchSimMatch }) {
  const cells = matrixCells(m, 4);
  if (!cells.length) {
    return (
      <p className="text-[11px] text-muted-foreground">No scoreline matrix</p>
    );
  }
  const maxP = Math.max(...cells.map((c) => c.p), 1e-9);
  const grid: (number | null)[][] = Array.from({ length: 5 }, () =>
    Array(5).fill(null)
  );
  for (const c of cells) {
    if (c.hg <= 4 && c.ag <= 4) grid[c.hg][c.ag] = c.p;
  }
  return (
    <div className="overflow-x-auto">
      <table className="text-[10px] font-mono border-collapse">
        <thead>
          <tr>
            <th className="p-1 text-muted-foreground">H\\A</th>
            {[0, 1, 2, 3, 4].map((j) => (
              <th key={j} className="p-1 text-muted-foreground w-8 text-center">
                {j}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, i) => (
            <tr key={i}>
              <td className="p-1 text-muted-foreground text-center">{i}</td>
              {row.map((p, j) => {
                const intensity = p != null ? Math.min(1, p / maxP) : 0;
                return (
                  <td
                    key={j}
                    className="p-0.5 text-center tabular-nums"
                    title={
                      p != null ? `${i}-${j}: ${(p * 100).toFixed(1)}%` : ""
                    }
                  >
                    <div
                      className="rounded px-0.5 py-1 min-w-[1.75rem]"
                      style={{
                        background:
                          p != null
                            ? `rgba(56, 189, 248, ${0.08 + intensity * 0.55})`
                            : "transparent",
                      }}
                    >
                      {p != null ? (p * 100).toFixed(0) : "·"}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[9px] text-muted-foreground mt-1">
        Heat = P(score) 0–4 goals · % cells
      </p>
    </div>
  );
}

function MatchCard({
  m,
  expanded,
  onToggle,
}: {
  m: MatchSimMatch;
  expanded: boolean;
  onToggle: () => void;
}) {
  const tops = topScorelines(m, 5);
  const home = nestedMarket(m, "1x2", "home");
  const draw = nestedMarket(m, "1x2", "draw");
  const away = nestedMarket(m, "1x2", "away");
  const o25 = nestedMarket(m, "ou_25", "over");
  const btts = nestedMarket(m, "btts", "yes");
  const lamH = m.goals?.lambda_home ?? m.lambda_home;
  const lamA = m.goals?.lambda_away ?? m.lambda_away;
  const unsupported = m.status === "unsupported_sport" || m.status === "error";

  return (
    <div className="rounded-xl border border-white/[0.08] bg-card/50 overflow-hidden">
      <button
        type="button"
        className="w-full flex items-start gap-2 px-3.5 py-3 text-left hover:bg-white/[0.02] transition-colors"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold truncate">
              {m.match || `${m.home} vs ${m.away}`}
            </span>
            <QualityBadge q={m.data_quality} />
            {m.sport && (
              <Badge variant="secondary" className="h-5 text-[9px] font-mono">
                {m.sport}
              </Badge>
            )}
            {m.engine && (
              <Badge variant="outline" className="h-5 text-[9px] font-mono">
                {m.engine}
              </Badge>
            )}
          </div>
          {!unsupported && (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono text-muted-foreground">
              <span>
                λ {formatLambda(lamH)}–{formatLambda(lamA)}
              </span>
              <span>1X2 {formatProb(home)} / {formatProb(draw)} / {formatProb(away)}</span>
              <span>O2.5 {formatProb(o25)}</span>
              <span>BTTS {formatProb(btts)}</span>
              <span className="text-muted-foreground/80">
                corners {secondaryLabel(m.corners, "corners")} · cards{" "}
                {secondaryLabel(m.cards, "cards")} · props{" "}
                {secondaryLabel(m.player_props, "props")}
              </span>
            </div>
          )}
          {unsupported && (
            <p className="text-[11px] text-muted-foreground">
              {m.message || m.status}
            </p>
          )}
        </div>
      </button>

      {expanded && !unsupported && (
        <div className="px-3.5 pb-3.5 space-y-3 border-t border-white/[0.06] pt-3">
          {m.data_quality === "prior_only" && (
            <div className="rounded-lg border border-loss/25 bg-loss/[0.06] px-3 py-2 text-[11px] text-loss">
              prior_only — league-average λ/xG, not FBref/Understat. Do not treat
              as high-confidence edge.
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <h4 className="text-[11px] font-semibold mb-1.5">Scoreline heat</h4>
              <ScoreHeat m={m} />
            </div>
            <div className="space-y-2">
              <h4 className="text-[11px] font-semibold">Top scorelines</h4>
              <ul className="space-y-0.5 text-[11px] font-mono">
                {tops.map((t) => (
                  <li key={t.score} className="flex justify-between gap-4">
                    <span>{t.score}</span>
                    <span className="text-muted-foreground">
                      {formatProb(t.p)}
                    </span>
                  </li>
                ))}
                {!tops.length && (
                  <li className="text-muted-foreground">—</li>
                )}
              </ul>
              {m.sample_scorelines?.length ? (
                <>
                  <h4 className="text-[11px] font-semibold pt-1">
                    Sample draws
                  </h4>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                    {m.sample_scorelines.slice(0, 10).join(" · ")}
                  </p>
                </>
              ) : null}
              {m.adjustments && (
                <>
                  <h4 className="text-[11px] font-semibold pt-1">
                    Adjustments
                  </h4>
                  <p className="text-[10px] font-mono text-muted-foreground">
                    HFA {String(m.adjustments.hfa ?? "—")} · inj H/A{" "}
                    {String(m.adjustments.injury_home ?? "—")}/
                    {String(m.adjustments.injury_away ?? "—")}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5">
              <div className="section-label text-[9px] mb-1">Goals (sim)</div>
              <div className="font-mono space-y-0.5">
                <div>Home {formatProb(home)}</div>
                <div>Draw {formatProb(draw)}</div>
                <div>Away {formatProb(away)}</div>
                <div>O2.5 {formatProb(o25)}</div>
                <div>BTTS Y {formatProb(btts)}</div>
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5">
              <div className="section-label text-[9px] mb-1">
                Corners{" "}
                {m.corners ? (
                  <QualityBadge q={String(m.corners.data_quality)} />
                ) : null}
              </div>
              {m.corners ? (
                <div className="font-mono space-y-0.5">
                  <div>E[C] {formatLambda(m.corners.expected as number)}</div>
                  <div>
                    O9.5{" "}
                    {formatProb(
                      (m.corners.markets as Record<string, number> | undefined)
                        ?.over_95
                    )}
                  </div>
                  <div>
                    O10.5{" "}
                    {formatProb(
                      (m.corners.markets as Record<string, number> | undefined)
                        ?.over_105
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-[10px]">
                  not modelled (no corner rates)
                </p>
              )}
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5">
              <div className="section-label text-[9px] mb-1">
                Cards{" "}
                {m.cards ? (
                  <QualityBadge q={String(m.cards.data_quality)} />
                ) : null}
              </div>
              {m.cards ? (
                <div className="font-mono space-y-0.5">
                  <div>E[cards] {formatLambda(m.cards.expected as number)}</div>
                  <div>
                    O3.5{" "}
                    {formatProb(
                      (m.cards.markets as Record<string, number> | undefined)
                        ?.over_35
                    )}
                  </div>
                  <div>
                    O4.5{" "}
                    {formatProb(
                      (m.cards.markets as Record<string, number> | undefined)
                        ?.over_45
                    )}
                  </div>
                  <div>
                    Red{" "}
                    {formatProb(
                      (m.cards.markets as Record<string, number> | undefined)
                        ?.red_card_yes
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-[10px]">
                  not modelled (no ref/team rates)
                </p>
              )}
            </div>
          </div>

          {m.player_props && m.player_props.length > 0 ? (
            <div>
              <h4 className="text-[11px] font-semibold mb-1">Player props</h4>
              <ul className="text-[11px] font-mono space-y-0.5">
                {m.player_props.slice(0, 8).map((p, i) => (
                  <li key={`${p.player}-${i}`} className="flex justify-between gap-2">
                    <span className="truncate">
                      {p.player} · {p.market || "prop"}
                    </span>
                    <span>{formatProb(p.p as number | undefined)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[10px] text-muted-foreground">
              Player props: not modelled (need start_p + xG/90)
            </p>
          )}

          {m.warnings && m.warnings.length > 0 && (
            <ul className="text-[10px] text-pending space-y-0.5 list-disc pl-4">
              {m.warnings.slice(0, 4).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function MatchSimPanel({
  raw,
  focusMatchId,
}: {
  raw: unknown;
  focusMatchId?: string | null;
}) {
  const ms = useMemo(() => normalizeMatchSim(raw), [raw]);
  const usable = hasUsableMatchSim(ms);
  const [openId, setOpenId] = useState<string | null>(focusMatchId ?? null);

  if (!usable || !ms) {
    return (
      <EmptyState
        title="No match simulation yet"
        description={
          <>
            Expected SSOT:{" "}
            <code className="font-mono text-xs">
              data/state/match_sim_last.json
            </code>
            . Desk-run Stage 4b runs{" "}
            <code className="font-mono text-xs">python run_nt.py match-sim</code>
            . Prior-only quality is shown honestly when λ/xG are missing.
          </>
        }
        icon={Crosshair}
        tone="neutral"
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground font-mono">
        <span>
          {ms.generated_at ? formatDateTimeNb(ms.generated_at) : "—"}
        </span>
        {ms.schema && <Badge variant="outline" className="h-5 font-mono text-[9px]">{ms.schema}</Badge>}
        {ms.engine && <span>{ms.engine}</span>}
        <span>
          ok {ms.n_ok ?? "—"}/{ms.n_matches ?? ms.matches?.length ?? 0}
        </span>
        {(ms.n_prior_only ?? 0) > 0 && (
          <Badge variant="warning" className="h-5 text-[9px]">
            {ms.n_prior_only} prior_only
          </Badge>
        )}
        {ms.seed != null && <span>seed={ms.seed}</span>}
      </div>
      {ms.summary_text && (
        <p className="text-[12px] text-muted-foreground leading-relaxed">
          {ms.summary_text}
        </p>
      )}
      <div className="space-y-2">
        {(ms.matches || []).map((m, idx) => {
          const id = String(m.match_id || m.match || idx);
          const expanded = openId === id;
          return (
            <MatchCard
              key={id}
              m={m}
              expanded={expanded}
              onToggle={() => setOpenId(expanded ? null : id)}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-[11px]"
          onClick={() => setOpenId(null)}
        >
          Collapse all
        </Button>
      </div>
    </div>
  );
}

export type { MatchSimV2 };
