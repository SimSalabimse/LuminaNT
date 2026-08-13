/**
 * Desk Decision Board strip: match sim summary + secondary portfolio risk.
 * Display-only — never invents VaR/EV/λ.
 */
import { useEffect, useMemo, useState } from "react";
import { Activity, ChevronDown, ChevronUp, Crosshair } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import {
  normalizePortfolioSim,
  formatVar,
  formatPLoss,
  formatEvOnStake,
  expectedEquityDisplay,
  softWarnFlags,
  hasUsableSim,
} from "@/lib/portfolioSim";
import {
  dataQualityBadge,
  hasUsableMatchSim,
  normalizeMatchSim,
} from "@/lib/matchSim";
import { cn, formatNokPlain } from "@/lib/utils";

const SESSION_KEY = "luminant_sim_panel_expanded_at";

function KpiCell({
  label,
  value,
  tone = "neutral",
  ariaLabel,
}: {
  label: string;
  value: string;
  tone?: "profit" | "loss" | "gold" | "neutral";
  ariaLabel?: string;
}) {
  return (
    <div
      className="rounded-lg border border-white/[0.08] bg-black/25 px-2.5 py-2 min-w-0"
      aria-label={ariaLabel || `${label}: ${value}`}
    >
      <div className="section-label text-[9px]">{label}</div>
      <div
        className={cn(
          "mt-1 text-base font-bold tabular-nums tracking-tight leading-none",
          tone === "profit" && "metric-glow-profit",
          tone === "loss" && "metric-glow-loss",
          tone === "gold" && "metric-glow-profit",
          tone === "neutral" && "text-foreground"
        )}
      >
        {value}
      </div>
    </div>
  );
}

export function DecisionBoardSimPanel() {
  const snapshot = useDataStore((s) => s.snapshot);
  const setView = useAppStore((s) => s.setView);

  const matchSim = useMemo(
    () => normalizeMatchSim(snapshot?.match_sim),
    [snapshot?.match_sim]
  );
  const hasMatch = hasUsableMatchSim(matchSim);

  const sim = useMemo(
    () => normalizePortfolioSim(snapshot?.simulator),
    [snapshot?.simulator]
  );
  const usable = hasUsableSim(sim);
  const warns = useMemo(() => softWarnFlags(sim), [sim]);

  const [open, setOpen] = useState(false);

  const genKey = matchSim?.generated_at || sim?.generated_at;

  useEffect(() => {
    if ((!hasMatch && !usable) || !genKey) return;
    try {
      const prev = sessionStorage.getItem(SESSION_KEY);
      if (prev !== genKey) {
        sessionStorage.setItem(SESSION_KEY, genKey);
        setOpen(true);
      }
    } catch {
      /* sessionStorage may be blocked */
    }
  }, [hasMatch, usable, genKey]);

  if (!hasMatch && !usable) {
    return null;
  }

  const var5 = sim?.sim?.var_5pct;
  const cvar = sim?.sim?.cvar_5pct;
  const pLoss = sim?.sim?.p_loss;
  const eEq = expectedEquityDisplay(sim);
  const nTickets = sim?.tickets?.length ?? 0;
  const stake = sim?.model?.sum_stake ?? sim?.bankroll_context?.proposed_stake_sum;
  const advisory = matchSim?.advisory !== false && sim?.advisory !== false;
  const nOk = matchSim?.n_ok;
  const nMatches = matchSim?.n_matches ?? matchSim?.matches?.length;
  const nPrior = matchSim?.n_prior_only ?? 0;
  const qualities = (matchSim?.matches || [])
    .map((m) => m.data_quality)
    .filter(Boolean);
  const worstQ =
    qualities.includes("prior_only")
      ? "prior_only"
      : qualities.includes("partial")
        ? "partial"
        : qualities.includes("full")
          ? "full"
          : undefined;
  const qb = dataQualityBadge(worstQ);

  const collapsedLine = [
    hasMatch && nOk != null ? `matches ok ${nOk}/${nMatches ?? "?"}` : null,
    nPrior > 0 ? `${nPrior} prior_only` : null,
    usable && sim?.n_trials != null ? `MC n=${sim.n_trials}` : null,
    nTickets ? `${nTickets} tickets` : null,
    var5 != null ? `VaR5%=${formatVar(var5)}` : null,
    pLoss != null ? `P(loss) ${formatPLoss(pLoss)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      className={cn(
        "rounded-2xl border border-white/[0.08] bg-card/60 overflow-hidden",
        open ? "max-h-[280px]" : "max-h-[120px]"
      )}
      aria-label="Match simulator and portfolio risk summary"
    >
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Crosshair className="h-4 w-4 text-primary shrink-0" />
          <span className="text-sm font-semibold tracking-tight">
            Match simulator
          </span>
          {worstQ && (
            <Badge
              variant="outline"
              className={cn(
                "h-5 px-1.5 text-[9px] uppercase font-mono",
                qb.tone === "ok" && "border-profit/40 text-profit",
                qb.tone === "warn" && "border-pending/40 text-pending",
                qb.tone === "bad" && "border-loss/40 text-loss"
              )}
            >
              {qb.label}
            </Badge>
          )}
          {advisory && (
            <Badge
              variant="outline"
              className="h-5 px-1.5 text-[9px] uppercase tracking-wider border-primary/30 text-primary"
            >
              ADVISORY
            </Badge>
          )}
          {!open && (
            <span className="text-[11px] text-muted-foreground truncate font-mono">
              {collapsedLine}
            </span>
          )}
          {warns.length > 0 && (
            <Badge
              variant="warning"
              className="h-5 px-1.5 text-[9px]"
              title={warns.map((w) => w.label).join(" · ")}
            >
              {warns.length} warn
            </Badge>
          )}
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-3 space-y-2.5">
          {hasMatch && matchSim?.summary_text && (
            <p className="text-[11px] text-muted-foreground truncate font-mono">
              {matchSim.summary_text}
            </p>
          )}
          {usable ? (
            <>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Activity className="h-3 w-3" />
                Portfolio risk (secondary)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <KpiCell
                  label="VaR 5%"
                  value={formatVar(var5)}
                  tone="loss"
                  ariaLabel={`Value at risk 5 percent: ${formatVar(var5)} NOK`}
                />
                <KpiCell
                  label="CVaR 5%"
                  value={formatVar(cvar)}
                  tone="loss"
                  ariaLabel={`Conditional VaR 5 percent: ${formatVar(cvar)} NOK`}
                />
                <KpiCell
                  label="P(loss)"
                  value={formatPLoss(pLoss)}
                  tone={pLoss != null && pLoss >= 0.5 ? "loss" : "neutral"}
                  ariaLabel={`Probability of loss: ${formatPLoss(pLoss)}`}
                />
                <KpiCell
                  label="E[eq]"
                  value={eEq ?? "—"}
                  tone="gold"
                  ariaLabel={`Expected equity: ${eEq ?? "unavailable"}`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  Σ EV {formatVar(sim?.model?.sum_expected_pl)} ·{" "}
                  {formatEvOnStake(sim?.model?.portfolio_ev_on_stake)} on stake
                  {stake != null ? ` · stake ${formatNokPlain(stake)}` : ""}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-primary focus-visible:ring-2 focus-visible:ring-primary/40"
                  onClick={() => setView("simulator")}
                >
                  Inspect simulation →
                </Button>
              </div>
            </>
          ) : (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-primary"
                onClick={() => setView("simulator")}
              >
                Inspect simulation →
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
