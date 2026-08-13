/**
 * Match Simulator (primary) + Portfolio risk (secondary).
 * SSOT: match_sim_last.json + simulator_last.json — never invent probs/λ.
 * Re-run: match-sim (prefer) else legacy portfolio-sim → desk-event.
 */
import { useMemo, useState } from "react";
import { Activity, Loader2, RefreshCw, AlertTriangle, Crosshair } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MatchSimPanel } from "@/components/simulator/MatchSimPanel";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import { isTauri } from "@/lib/tauri";
import {
  normalizePortfolioSim,
  formatVar,
  formatPLoss,
  formatEvOnStake,
  expectedEquityDisplay,
  softWarnFlags,
  resolveProposedTicketsPath,
  isStale,
  hasUsableSim,
} from "@/lib/portfolioSim";
import {
  normalizeMatchSim,
  resolveMatchSimInputPath,
} from "@/lib/matchSim";
import {
  equityFanOption,
  histogramOption,
  nWinsOption,
} from "@/lib/portfolioSimCharts";
import {
  lastRunEvents,
  stageLabel,
  type DeskRunEvent,
} from "@/lib/deskRunEvents";
import { formatNokPlain, cn } from "@/lib/utils";
import { formatDateTimeNb } from "@/lib/format";

function KpiCard({
  label,
  value,
  hint,
  tone = "neutral",
  ariaLabel,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "profit" | "loss" | "gold" | "neutral";
  ariaLabel?: string;
}) {
  return (
    <div
      className="rounded-xl border border-white/[0.08] bg-card/60 px-3.5 py-3 min-w-0"
      aria-label={ariaLabel || `${label}: ${value}`}
    >
      <div className="section-label">{label}</div>
      <div
        className={cn(
          "mt-1.5 text-xl font-bold tabular-nums tracking-tight leading-none",
          tone === "profit" && "metric-glow-profit",
          tone === "loss" && "metric-glow-loss",
          tone === "gold" && "metric-glow-profit",
          tone === "neutral" && "text-foreground"
        )}
      >
        {value}
      </div>
      {hint && (
        <div className="mt-1.5 text-[11px] text-muted-foreground truncate">
          {hint}
        </div>
      )}
    </div>
  );
}

function simEventBanner(events: DeskRunEvent[]): {
  status: string;
  text: string;
  tone: "ok" | "warn" | "error" | "skipped";
} | null {
  const last = lastRunEvents(events);
  const ev = [...last].reverse().find((e) => e.stage === "simulator");
  if (!ev) return null;
  const st = String(ev.status || "ok");
  if (st === "ok")
    return { status: st, text: "Match simulator complete", tone: "ok" };
  if (st === "warn")
    return {
      status: st,
      text: "Match simulator complete with warnings",
      tone: "warn",
    };
  if (st === "error")
    return { status: st, text: "Match simulator failed", tone: "error" };
  if (st === "skipped")
    return { status: st, text: "Match simulator skipped", tone: "skipped" };
  return {
    status: st,
    text: `${stageLabel("simulator")}: ${st}`,
    tone: "warn",
  };
}

export function Simulator() {
  const snapshot = useDataStore((s) => s.snapshot);
  const runNt = useDataStore((s) => s.runNt);
  const refreshing = useDataStore((s) => s.refreshing);
  const refresh = useDataStore((s) => s.refresh);
  const demo = useAppStore((s) => s.settings.demoMode);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const [rerunning, setRerunning] = useState(false);

  const matchSim = useMemo(
    () => normalizeMatchSim(snapshot?.match_sim),
    [snapshot?.match_sim]
  );

  const sim = useMemo(
    () => normalizePortfolioSim(snapshot?.simulator),
    [snapshot?.simulator]
  );
  const usable = hasUsableSim(sim);

  const matchInputPath = useMemo(
    () => resolveMatchSimInputPath(snapshot?.outbox, demo),
    [snapshot?.outbox, demo]
  );
  const ticketsPath = useMemo(
    () => resolveProposedTicketsPath(snapshot?.outbox, demo),
    [snapshot?.outbox, demo]
  );
  const rerunPath = matchInputPath ?? ticketsPath;
  const rerunIsMatch = Boolean(matchInputPath);

  const stale = useMemo(
    () => isStale(sim, ticketsPath?.modified),
    [sim, ticketsPath?.modified]
  );

  const warns = useMemo(() => softWarnFlags(sim), [sim]);

  const deskEvents = useMemo(() => {
    const raw = snapshot?.desk_run_events;
    if (!raw?.length) return [] as DeskRunEvent[];
    return raw.map((e) => ({
      ts: String((e as DeskRunEvent).ts ?? ""),
      run_id: String((e as DeskRunEvent).run_id ?? ""),
      stage: String((e as DeskRunEvent).stage ?? ""),
      status: String((e as DeskRunEvent).status ?? "ok"),
      detail:
        (e as DeskRunEvent).detail &&
        typeof (e as DeskRunEvent).detail === "object"
          ? ((e as DeskRunEvent).detail as Record<string, unknown>)
          : {},
      halt: Boolean((e as DeskRunEvent).halt),
    }));
  }, [snapshot?.desk_run_events]);

  const banner = useMemo(() => simEventBanner(deskEvents), [deskEvents]);

  const fanOpt = useMemo(() => equityFanOption(sim), [sim]);
  const histBuild = useMemo(() => histogramOption(sim), [sim]);
  const winsOpt = useMemo(() => nWinsOption(sim), [sim]);

  const advisory = matchSim?.advisory !== false && sim?.advisory !== false;
  const schemaWarn =
    sim?.schema != null && sim.schema !== "portfolio_sim_v1";
  const matchSchemaWarn =
    matchSim?.schema != null &&
    matchSim.schema !== "match_sim_v2" &&
    matchSim.schema !== "match_sim_v1";

  const onRerun = async () => {
    if (demo || !isTauri()) {
      setError(
        "CLI commands require a live tracker folder in the desktop app."
      );
      return;
    }
    if (!rerunPath) {
      setError(
        "No outbox/match_sim_input*.json or portfolio_proposed*.json — run desk-run Stage 4 first."
      );
      return;
    }
    setRerunning(true);
    try {
      const silent = { silentToast: true as const };
      const args = rerunIsMatch
        ? [
            "match-sim",
            "--input",
            rerunPath.relPath,
            "--trials",
            "10000",
          ]
        : [
            "portfolio-sim",
            "--tickets",
            rerunPath.relPath,
            "--trials",
            "10000",
          ];
      const res = await runNt(args, silent);
      let summaryToast: string | null = null;
      try {
        const parsed = JSON.parse(res.stdout || "") as {
          summary?: string;
          ok?: boolean;
        };
        if (parsed?.summary) summaryToast = String(parsed.summary);
      } catch {
        /* not JSON */
      }
      if (res.ok) {
        const detail = JSON.stringify({
          source: "luminant_rerun",
          cmd: rerunIsMatch ? "match-sim" : "portfolio-sim",
          input: rerunPath.relPath,
        });
        await runNt(
          [
            "desk-event",
            "--stage",
            "simulator",
            "--status",
            "ok",
            "--detail",
            detail,
          ],
          silent
        );
        setToast(
          (summaryToast || `nt ${rerunIsMatch ? "match-sim" : "portfolio-sim"} OK`).slice(
            0,
            200
          )
        );
      } else {
        const detail = JSON.stringify({
          source: "luminant_rerun",
          input: rerunPath.relPath,
          reason: (res.stderr || "cli_failed").slice(0, 200),
        });
        await runNt(
          [
            "desk-event",
            "--stage",
            "simulator",
            "--status",
            "error",
            "--detail",
            detail,
          ],
          silent
        );
        setToast(
          `nt ${rerunIsMatch ? "match-sim" : "portfolio-sim"} failed${res.stderr ? `: ${res.stderr.slice(0, 120)}` : ""}`
        );
      }
    } finally {
      setRerunning(false);
    }
  };

  const eEq = expectedEquityDisplay(sim);
  const nTickets = sim?.tickets?.length ?? 0;
  const corrMode = sim?.correlation?.mode;
  const isSharedScoreline =
    corrMode === "shared_match_scoreline" ||
    String(sim?.engine || "").includes("match_scoreline");

  return (
    <div className="page-shell !max-w-[1600px] !space-y-5">
      <PageHeader
        title="Match simulator"
        icon={<Crosshair className="h-5 w-5" />}
        badge={
          advisory ? (
            <Badge
              variant="outline"
              className="h-6 px-2 text-[10px] uppercase tracking-wider border-primary/35 text-primary"
            >
              ADVISORY · does not place
            </Badge>
          ) : null
        }
        subtitle={
          <span className="font-mono text-[11px]">
            {matchSim?.generated_at
              ? formatDateTimeNb(matchSim.generated_at)
              : sim?.generated_at
                ? formatDateTimeNb(sim.generated_at)
                : "No simulation yet"}
            {matchSim?.engine ? ` · ${matchSim.engine}` : ""}
            {matchSim?.n_ok != null
              ? ` · ok=${matchSim.n_ok}/${matchSim.n_matches ?? "?"}`
              : ""}
            {sim?.engine ? ` · portfolio=${sim.engine}` : ""}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {rerunPath && (
              <Badge
                variant="secondary"
                className="font-mono h-8 px-2.5 text-[10px] max-w-[280px] truncate"
                title={rerunPath.relPath}
              >
                {rerunPath.relPath}
              </Badge>
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 focus-visible:ring-2 focus-visible:ring-primary/40"
              disabled={demo || !isTauri() || !rerunPath || rerunning}
              onClick={onRerun}
              title={
                demo
                  ? "Re-run disabled in demo mode"
                  : !rerunPath
                    ? "No match_sim_input or portfolio_proposed JSON in outbox"
                    : rerunIsMatch
                      ? "Re-run match-sim (Dixon–Coles + secondary markets)"
                      : "Re-run legacy portfolio-sim (Bernoulli)"
              }
            >
              {rerunning || refreshing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Re-run {rerunIsMatch ? "match-sim" : "portfolio-sim"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-9 text-xs"
              onClick={() => refresh({ runNtRefresh: false })}
            >
              Refresh disk
            </Button>
          </div>
        }
      />

      {/* Event banner — only when last run has stage=simulator */}
      {banner && (
        <div
          className={cn(
            "rounded-xl border px-4 py-2.5 text-sm",
            banner.tone === "ok" && "border-profit/25 bg-profit/[0.06]",
            banner.tone === "warn" && "border-pending/30 bg-pending/[0.06]",
            banner.tone === "error" && "border-loss/30 bg-loss/[0.06]",
            banner.tone === "skipped" && "border-white/[0.08] bg-muted/20"
          )}
        >
          {banner.text}
        </div>
      )}

      {/* Soft warns + stale + schema — never block place */}
      {(warns.length > 0 || stale || schemaWarn || matchSchemaWarn) && (
        <div className="flex flex-wrap gap-2">
          {stale && (
            <Badge
              variant="warning"
              className="h-7 px-2.5 gap-1"
              title="Sim generated_at older than newest proposed seats by >1h"
            >
              <AlertTriangle className="h-3 w-3" />
              May be stale vs latest shortlist
            </Badge>
          )}
          {matchSchemaWarn && (
            <Badge variant="warning" className="h-7 px-2.5">
              Match schema {matchSim?.schema} (expected match_sim_v2)
            </Badge>
          )}
          {schemaWarn && (
            <Badge variant="warning" className="h-7 px-2.5">
              Portfolio schema {sim?.schema} (expected portfolio_sim_v1)
            </Badge>
          )}
          {warns.map((w) => (
            <Badge
              key={w.id}
              variant="warning"
              className="h-7 px-2.5"
              title={w.detail}
            >
              {w.label}
            </Badge>
          ))}
        </div>
      )}

      {/* ── A. Match Simulator (primary) ── */}
      <section className="space-y-2" aria-label="Match simulator">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight">
            Match simulations
          </h2>
          <Badge
            variant="outline"
            className="h-5 px-1.5 text-[9px] uppercase tracking-wider"
          >
            primary · SSOT match_sim_last.json
          </Badge>
        </div>
        <MatchSimPanel raw={snapshot?.match_sim} />
      </section>

      {/* ── B. Portfolio risk (secondary) ── */}
      <section className="space-y-3 pt-2" aria-label="Portfolio risk secondary">
        <div className="flex flex-wrap items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold tracking-tight text-muted-foreground">
            Portfolio risk
          </h2>
          <Badge
            variant="secondary"
            className="h-5 px-1.5 text-[9px] uppercase tracking-wider"
          >
            secondary
          </Badge>
          {isSharedScoreline && (
            <span className="text-[10px] text-muted-foreground font-mono">
              probs from shared scoreline draws (not independent coin flips)
            </span>
          )}
          {!isSharedScoreline && usable && (
            <span className="text-[10px] text-pending font-mono">
              engine={sim?.engine || "?"} — prefer match-sim for correlation
            </span>
          )}
        </div>

      {!usable || !sim ? (
        <EmptyState
          title="No portfolio risk layer yet"
          description={
            <>
              Appears after match-sim writes the portfolio layer to{" "}
              <code className="font-mono text-xs">
                data/state/simulator_last.json
              </code>
              . Primary match view is above.
            </>
          }
          icon={Activity}
          tone="neutral"
        />
      ) : (
        <>
          {/* KPI grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              label="VaR 5%"
              value={formatVar(sim.sim?.var_5pct)}
              tone="loss"
              ariaLabel={`Value at risk 5 percent: ${formatVar(sim.sim?.var_5pct)} NOK`}
            />
            <KpiCard
              label="CVaR 5%"
              value={formatVar(sim.sim?.cvar_5pct)}
              tone="loss"
              ariaLabel={`Conditional VaR 5 percent: ${formatVar(sim.sim?.cvar_5pct)} NOK`}
            />
            <KpiCard
              label="P(loss)"
              value={formatPLoss(sim.sim?.p_loss)}
              hint={
                sim.sim?.p_lose_all_stake != null
                  ? `P(lose all) ${formatPLoss(sim.sim.p_lose_all_stake)}`
                  : undefined
              }
              tone={
                sim.sim?.p_loss != null && sim.sim.p_loss >= 0.5
                  ? "loss"
                  : "neutral"
              }
              ariaLabel={`Probability of loss: ${formatPLoss(sim.sim?.p_loss)}`}
            />
            <KpiCard
              label="E equity"
              value={eEq ?? "—"}
              hint={
                eEq == null
                  ? "No equity fan in sim"
                  : `p50 ${formatNokPlain(sim.equity_fan?.p50)}`
              }
              tone="gold"
              ariaLabel={`Expected equity: ${eEq ?? "unavailable"}`}
            />
            <KpiCard
              label="Σ EV / on-stake"
              value={formatVar(sim.model?.sum_expected_pl)}
              hint={formatEvOnStake(sim.model?.portfolio_ev_on_stake)}
              tone="profit"
              ariaLabel={`Sum expected P/L: ${formatVar(sim.model?.sum_expected_pl)}, on stake ${formatEvOnStake(sim.model?.portfolio_ev_on_stake)}`}
            />
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <ChartPanel
              title="Equity fan"
              subtitle={
                fanOpt
                  ? "Post-settlement equity quantiles (one snapshot)"
                  : "No equity context in sim (bankroll not loaded)"
              }
              option={fanOpt || {}}
              empty={!fanOpt}
              emptyTitle="No equity fan"
              emptyDescription="Engine omitted equity_fan when bankroll context was missing. E[eq] shows — (never invented)."
              height={280}
              accent="teal"
            />
            <ChartPanel
              title="P/L histogram"
              subtitle={
                histBuild
                  ? histBuild.zerosFiltered
                    ? `Empty bins hidden · n_trials=${histBuild.nTrials ?? "—"}`
                    : `n_trials=${histBuild.nTrials ?? "—"}`
                  : undefined
              }
              option={histBuild?.option || {}}
              empty={!histBuild}
              emptyTitle="No histogram"
              emptyDescription="No bin_edges/counts in simulator_last.json."
              height={280}
              accent="violet"
            />
          </div>

          {/* Secondary: n_wins + bankroll context */}
          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5">
              <ChartPanel
                title="N-wins distribution"
                subtitle="Wins per trial across the portfolio"
                option={winsOpt || {}}
                empty={!winsOpt}
                emptyTitle="No n_wins histogram"
                height={200}
                accent="cyan"
              />
            </div>
            <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-card/50 p-4 space-y-2">
              <h3 className="text-sm font-semibold">Bankroll context</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px] font-mono">
                <div>
                  <div className="section-label text-[9px]">Equity</div>
                  <div className="tabular-nums">
                    {formatNokPlain(sim.bankroll_context?.equity_nok)}
                  </div>
                </div>
                <div>
                  <div className="section-label text-[9px]">Liquid</div>
                  <div className="tabular-nums">
                    {formatNokPlain(sim.bankroll_context?.liquid_nok)}
                  </div>
                </div>
                <div>
                  <div className="section-label text-[9px]">Open pending</div>
                  <div className="tabular-nums">
                    {formatNokPlain(sim.bankroll_context?.open_pending_nok)}
                  </div>
                </div>
                <div>
                  <div className="section-label text-[9px]">Proposed stake</div>
                  <div className="tabular-nums">
                    {formatNokPlain(
                      sim.bankroll_context?.proposed_stake_sum ??
                        sim.model?.sum_stake
                    )}
                  </div>
                </div>
              </div>
              {sim.summary_text && (
                <p className="text-[12px] text-muted-foreground leading-relaxed pt-1 border-t border-white/[0.06]">
                  {sim.summary_text}
                </p>
              )}
            </div>
          </div>

          {/* Tickets table */}
          <div className="rounded-2xl border border-white/[0.08] bg-card/50 overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Tickets ({nTickets})
              </h3>
              {sim.correlation?.mode && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  corr={sim.correlation.mode}
                </Badge>
              )}
            </div>
            {nTickets === 0 ? (
              <div className="p-4 text-sm text-muted-foreground">
                No tickets in sim payload.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-white/[0.06]">
                      <th className="px-3 py-2 font-medium">Match</th>
                      <th className="px-3 py-2 font-medium">Selection</th>
                      <th className="px-3 py-2 font-medium tabular-nums">
                        Odds
                      </th>
                      <th className="px-3 py-2 font-medium tabular-nums">
                        Stake
                      </th>
                      <th className="px-3 py-2 font-medium tabular-nums">
                        p_model
                      </th>
                      <th className="px-3 py-2 font-medium">Cat</th>
                      <th className="px-3 py-2 font-medium tabular-nums">
                        E[P/L]
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sim.tickets || []).map((t, i) => (
                      <tr
                        key={`${t.match}-${t.selection}-${i}`}
                        className="border-b border-white/[0.04] hover:bg-white/[0.02]"
                      >
                        <td className="px-3 py-2 max-w-[200px] truncate">
                          {t.match || "—"}
                        </td>
                        <td className="px-3 py-2 max-w-[180px] truncate">
                          {t.selection || "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums font-mono">
                          {t.odds != null ? Number(t.odds).toFixed(2) : "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums font-mono">
                          {t.stake != null ? formatNokPlain(t.stake) : "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums font-mono">
                          {t.p_model != null
                            ? Number(t.p_model).toFixed(3)
                            : "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-muted-foreground">
                          {t.cat || "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums font-mono">
                          {formatVar(t.expected_pl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Correlation callout */}
          {sim.correlation?.note && (
            <div className="rounded-xl border border-white/[0.08] bg-muted/15 px-4 py-3 text-[12px] text-muted-foreground">
              {sim.correlation.note}
              {sim.correlation.same_match_multi &&
                Object.keys(sim.correlation.same_match_multi).length > 0 && (
                  <div className="mt-1 font-mono text-[11px]">
                    Same-match multi:{" "}
                    {Object.entries(sim.correlation.same_match_multi)
                      .map(([m, sels]) => `${m} (${sels.join(", ")})`)
                      .join("; ")}
                  </div>
                )}
            </div>
          )}
        </>
      )}
      </section>
    </div>
  );
}
