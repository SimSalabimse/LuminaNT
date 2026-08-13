/**
 * PhaseState multi-factor bars + size_mode reason helpers for DeskStrip / CapitalPlan.
 * rawLabel is humanized at source (display SSOT) — never dump engine chip jargon.
 */
import type { PhaseState, RiskState, ControlSignal } from "@/types";

export type PhaseRadarDim = {
  id: string;
  label: string;
  /** 0–100, higher = healthier */
  score: number;
  /** Operator-facing status line (humanized) */
  rawLabel: string;
  tone: "ok" | "warn" | "loss" | "neutral";
  /** Engine field / formula for MetricLabel tooltip */
  tip: string;
  /** Extra empty/low-score context (Plan surface) */
  emptyNote?: string;
  /** True when calibration score ≤ 50 — Plan may warn-chip */
  lowCalibration?: boolean;
};

function toneFor(score: number): PhaseRadarDim["tone"] {
  if (score >= 70) return "ok";
  if (score >= 45) return "warn";
  if (score >= 0) return "loss";
  return "neutral";
}

/**
 * Resolve 0–1 equity path progress for phase radar.
 * Prefer phase_state.equity_score; fall back to progress_inside_phase (0–1)
 * or classic-bridge equity_progress_pct / progress_pct (0–100).
 */
function resolveEquityScore(phase?: PhaseState | null): number {
  const ps = (phase?.phase_state || {}) as Record<string, number | undefined>;
  const p = (phase || {}) as Record<string, unknown>;
  if (ps.equity_score != null && Number.isFinite(Number(ps.equity_score))) {
    return Number(ps.equity_score);
  }
  if (p.progress_inside_phase != null && Number.isFinite(Number(p.progress_inside_phase))) {
    return Number(p.progress_inside_phase);
  }
  const pct =
    p.equity_progress_pct != null
      ? Number(p.equity_progress_pct)
      : p.progress_pct != null
        ? Number(p.progress_pct)
        : null;
  if (pct != null && Number.isFinite(pct)) {
    return pct > 1 ? pct / 100 : pct;
  }
  return 0;
}

/**
 * Read phase_state.raw calibration diagnostics when present.
 * Engine / bridge store cal_n, brier, cal_poor, thin_sample here.
 */
function calibrationMeta(ps: Record<string, unknown>): {
  calN: number | null;
  minN: number;
  brier: number | null;
  calPoor: boolean;
  thinSample: boolean;
} {
  const raw = (ps.raw || {}) as Record<string, unknown>;
  const calNRaw = raw.cal_n ?? raw.n;
  const calN =
    calNRaw != null && Number.isFinite(Number(calNRaw)) ? Number(calNRaw) : null;
  const minN =
    raw.calibration_min_n != null && Number.isFinite(Number(raw.calibration_min_n))
      ? Number(raw.calibration_min_n)
      : 15;
  const brierRaw = raw.brier;
  const brier =
    brierRaw != null && Number.isFinite(Number(brierRaw)) ? Number(brierRaw) : null;
  const calPoor = Boolean(raw.cal_poor);
  // Thin if engine says so, or n known and below min, or missing n with neutral 0.5 score
  // (legacy stub without raw — treat as thin, not "poor").
  let thinSample = Boolean(raw.thin_sample);
  if (calN != null) {
    thinSample = calN < minN;
  } else if (!("cal_poor" in raw) && !("brier" in raw)) {
    const score = Number(ps.calibration_score ?? 0.5);
    // Hardcoded neutral without diagnostics → thin/unknown sample, not a quality fail.
    if (Math.abs(score - 0.5) < 1e-9) thinSample = true;
  }
  return { calN, minN, brier, calPoor, thinSample };
}

/** True when snapshot.phase.phase_state is a non-empty object. Helper always returns 5 dims — do not use emptiness of phaseRadarDims as the hide test. */
export function hasPhaseState(phase?: PhaseState | null): boolean {
  const ps = phase?.phase_state;
  return !!ps && typeof ps === "object" && !Array.isArray(ps) && Object.keys(ps).length > 0;
}

/** Build 5 health bars from phase.phase_state (higher = better). */
export function phaseRadarDims(phase?: PhaseState | null): PhaseRadarDim[] {
  const ps = (phase?.phase_state || {}) as Record<string, unknown>;
  const equityScore = resolveEquityScore(phase);
  const equity = equityScore * 100;
  const ddScore = Number(ps.dd_score ?? 0.5);
  const dd = ddScore * 100;
  // process_error_rate high = unhealthy → invert
  const peRate = Number(ps.process_error_rate_14d ?? 0);
  const process =
    ps.process_health_score != null
      ? Number(ps.process_health_score) * 100
      : Math.max(0, 100 - peRate * 200);
  const calMeta = calibrationMeta(ps);
  const calScore01 = Number(
    ps.calibration_score != null ? ps.calibration_score : 0.5
  );
  const cal = calScore01 * 100;
  // concentration high = unhealthy → invert
  const conc = Number(ps.open_risk_concentration ?? 0);
  const concHealth = Math.max(0, 100 - conc * 100);

  const equityPct = Math.round(clamp(equity));
  const ddPct = Math.round(clamp(dd));
  const errPct = Math.round(peRate * 100);
  const topSportPct = Math.round(conc * 100);
  const calPct = Math.round(clamp(cal));

  // Thin sample → neutral mid-bar, never "Low". Poor → warn/loss by score.
  // Real score: low badge only when cal_poor or score well below mid (≤35).
  const thinCal = calMeta.thinSample;
  const lowCal = !thinCal && (calMeta.calPoor || calPct <= 35);
  let calTone: PhaseRadarDim["tone"] = "neutral";
  let calLabel = `Calibration ${calPct}`;
  let calNote: string | undefined;
  if (thinCal) {
    calTone = "neutral";
    const nPart =
      calMeta.calN != null ? `n=${calMeta.calN}/${calMeta.minN}` : "sample thin";
    calLabel = `Calibration pending · ${nPart}`;
    calNote =
      "Not enough settled p_model rows yet for a quality score (neutral mid-bar). " +
      "This is not a model failure — keep logging researched settles.";
  } else {
    calTone = lowCal ? (calMeta.calPoor || calPct < 25 ? "loss" : "warn") : toneFor(cal);
    const bits = [`Calibration ${calPct}`];
    if (calMeta.calN != null) bits.push(`n=${calMeta.calN}`);
    if (calMeta.brier != null) bits.push(`Brier ${calMeta.brier.toFixed(2)}`);
    calLabel = bits.join(" · ");
    if (calMeta.calPoor) {
      calNote =
        "Brier above poor threshold — treat model p and sizing with caution until calibration improves.";
    } else if (lowCal) {
      calNote =
        "Calibration soft (score ≤35) — watch p_model vs results; not yet a hard block by itself.";
    } else if (calPct >= 70) {
      calNote = undefined;
    } else {
      calNote = "Calibration in range — keep reviewing bins on Analyze → Calibration.";
    }
  }

  const dims: PhaseRadarDim[] = [
    {
      id: "equity",
      label: "Equity",
      score: clamp(equity),
      rawLabel: `${equityPct}% equity path`,
      tone: toneFor(equity),
      tip: "phase_state.equity_score (or progress_inside_phase / equity_progress_pct) — how far equity sits on the phase path.",
      emptyNote:
        equityPct <= 0
          ? "Equity path at 0% — early book or no path progress scored yet."
          : undefined,
    },
    {
      id: "dd",
      label: "DD health",
      score: clamp(dd),
      rawLabel: `DD health ${ddPct}`,
      tone: toneFor(dd),
      tip: "phase_state.dd_score — drawdown health (higher = farther from freeze).",
    },
    {
      id: "process",
      label: "Process",
      score: clamp(process),
      rawLabel: `Process error ${errPct}% · 14d`,
      tone: toneFor(process),
      tip: "process_error_rate_14d — share of recent settles tagged process/research miss (lower % is healthier).",
      emptyNote:
        errPct === 0
          ? "No process errors in the last 14 days (or no tagged settles yet)."
          : undefined,
    },
    {
      id: "conc",
      label: "Diversify",
      score: clamp(concHealth),
      rawLabel: `Top sport ${topSportPct}% of open risk`,
      tone: toneFor(concHealth),
      tip: "open_risk_concentration — largest single-sport share of open risk (lower % is healthier diversification).",
      emptyNote:
        topSportPct <= 0
          ? "No open risk concentration — book is flat or empty."
          : topSportPct >= 60
            ? "One sport holds most open risk — diversify or free seats."
            : undefined,
    },
    {
      id: "cal",
      label: "Calib",
      // Thin sample: show mid bar (neutral), not a red half that looks “broken”.
      score: thinCal ? 50 : clamp(cal),
      rawLabel: calLabel,
      tone: calTone,
      tip: "calibration_score — Brier-based p_model vs outcome health (engine/bridge). Neutral mid-bar when sample is thin.",
      lowCalibration: lowCal,
      emptyNote: calNote,
    },
  ];
  return dims;
}

function clamp(n: number): number {
  if (!Number.isFinite(n)) return 50;
  return Math.max(0, Math.min(100, n));
}

/** Why size_mode is what it is — capital DD + phase floor. */
export function sizeModeWhy(
  risk?: RiskState | null,
  phase?: PhaseState | null
): string[] {
  const lines: string[] = [];
  const r = risk || {};
  const p = phase || {};
  const mode = String(r.size_mode || "—").toUpperCase();
  const capital = String(r.size_mode_capital || mode).toUpperCase();
  const floor = String(r.size_mode_floor || p.size_mode_floor || "").toUpperCase();

  lines.push(`Effective size_mode: ${mode}`);
  if (capital && capital !== mode) {
    lines.push(`Capital DD mode: ${capital} · phase floor tightened to ${mode}`);
  } else if (capital) {
    lines.push(`Capital DD mode: ${capital}`);
  }
  if (floor && floor !== "NORMAL" && floor !== "NULL" && floor !== "") {
    lines.push(`Phase size_mode_floor: ${floor}`);
  }
  if (r.research_only || p.research_only) {
    lines.push(
      `RESEARCH_ONLY — no new risk (${p.process_health_reason || "process health"})`
    );
  }
  if (p.process_health_until) {
    lines.push(`Process health hold until ${p.process_health_until}`);
  }

  const reasons = [
    ...((r.reasons as string[]) || []),
    ...((p.reasons as string[]) || []),
  ];
  for (const x of reasons) {
    if (
      /size_mode|PHASE HEALTH|L1 DD|FREEZE|REDUCED|FROZEN|process_error|research_only/i.test(
        x
      )
    ) {
      if (!lines.includes(x)) lines.push(x);
    }
  }
  return lines.slice(0, 10);
}

/** Active temp_gate_raise only (client-side filter). */
export function activeControlSignals(
  signals: ControlSignal[] | undefined | null,
  now = Date.now()
): ControlSignal[] {
  if (!signals?.length) return [];
  const revokes = signals.filter((s) => s.kind === "revoke");
  return signals.filter((s) => {
    if (s.kind !== "temp_gate_raise") return false;
    if (s.expires_at) {
      const t = Date.parse(s.expires_at);
      if (Number.isFinite(t) && t < now) return false;
    }
    const sigTs = s.ts ? Date.parse(s.ts) : 0;
    const sp = (s.sport || "").toLowerCase();
    const mk = (s.market || "").toLowerCase();
    for (const r of revokes) {
      const rTs = r.ts ? Date.parse(r.ts) : 0;
      if (rTs && sigTs && rTs < sigTs) continue;
      if (r.revoke_all) return false;
      const rsp = (r.sport || "").toLowerCase();
      const rmk = (r.market || "").toLowerCase();
      if (rsp && rsp !== sp) continue;
      if (rmk && rmk !== mk) continue;
      if (rsp === sp || r.revoke_all) return false;
    }
    return true;
  });
}

export function ttlLabel(expiresAt?: string | null, now = Date.now()): string {
  if (!expiresAt) return "—";
  const t = Date.parse(expiresAt);
  if (!Number.isFinite(t)) return "—";
  const ms = t - now;
  if (ms <= 0) return "expired";
  const h = Math.floor(ms / 3600000);
  if (h < 48) return `${h}h left`;
  const d = Math.floor(h / 24);
  return `${d}d left`;
}

/** Parse psp{…} blob from bet notes. */
export function parsePostSettlementPacket(
  notes?: string | null
): Record<string, string> | null {
  if (!notes) return null;
  const m = notes.match(/psp\{([^}]*)\}/i);
  if (!m) return null;
  const out: Record<string, string> = {};
  for (const part of m[1].split(";")) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}
