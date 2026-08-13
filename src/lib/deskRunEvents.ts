/**
 * Parse data/state/desk_run_events.jsonl (classic skills desk-run progress).
 * Never invent stages — missing/malformed file → empty.
 */

export type DeskRunEvent = {
  ts: string;
  run_id: string;
  stage: string;
  status: "ok" | "warn" | "error" | "skipped" | string;
  detail?: Record<string, unknown>;
  halt?: boolean;
};

/** Canonical stage order from desk-run skill (display + timeline). */
export const DESK_RUN_STAGE_ORDER = [
  "start",
  "settle",
  "learn",
  "can_bet",
  "collect",
  "stage1",
  "research",
  "portfolio",
  "simulator", // Stage 4b — between portfolio and auto_log
  "auto_log",
  "place_these",
  "done",
  "halt",
] as const;

export type DeskRunStageId = (typeof DESK_RUN_STAGE_ORDER)[number];

const STAGE_LABELS: Record<string, string> = {
  start: "Start",
  settle: "Settle",
  learn: "Learn",
  can_bet: "Can bet",
  collect: "Collect",
  stage1: "Stage 1",
  research: "Research",
  portfolio: "Portfolio",
  simulator: "Match simulator",
  auto_log: "Auto-log",
  place_these: "PLACE_THESE",
  done: "Done",
  halt: "Halt",
};

export function stageLabel(stage: string): string {
  const s = (stage || "").trim();
  if (!s) return "—";
  return STAGE_LABELS[s] || s;
}

export function parseDeskRunEventsJsonl(text: string): DeskRunEvent[] {
  if (!text || !text.trim()) return [];
  const out: DeskRunEvent[] = [];
  for (const ln of text.split(/\r?\n/)) {
    const s = ln.trim();
    if (!s) continue;
    try {
      const obj = JSON.parse(s) as Record<string, unknown>;
      if (!obj || typeof obj !== "object") continue;
      const stage = String(obj.stage ?? "");
      if (!stage) continue;
      out.push({
        ts: String(obj.ts ?? ""),
        run_id: String(obj.run_id ?? ""),
        stage,
        status: String(obj.status ?? "ok"),
        detail:
          obj.detail && typeof obj.detail === "object"
            ? (obj.detail as Record<string, unknown>)
            : {},
        halt: Boolean(obj.halt),
      });
    } catch {
      /* skip bad lines */
    }
  }
  return out;
}

/** Normalize raw snapshot rows (loader may give plain objects). */
export function normalizeDeskRunEvents(
  raw: Array<Record<string, unknown>> | DeskRunEvent[] | null | undefined
): DeskRunEvent[] {
  if (!raw?.length) return [];
  return raw
    .map((e) => {
      const stage = String((e as DeskRunEvent).stage ?? "");
      if (!stage) return null;
      return {
        ts: String((e as DeskRunEvent).ts ?? ""),
        run_id: String((e as DeskRunEvent).run_id ?? ""),
        stage,
        status: String((e as DeskRunEvent).status ?? "ok"),
        detail:
          (e as DeskRunEvent).detail &&
          typeof (e as DeskRunEvent).detail === "object"
            ? ((e as DeskRunEvent).detail as Record<string, unknown>)
            : {},
        halt: Boolean((e as DeskRunEvent).halt),
      } satisfies DeskRunEvent;
    })
    .filter(Boolean) as DeskRunEvent[];
}

/** Contiguous tail of events sharing the last run_id. */
export function lastRunEvents(events: DeskRunEvent[]): DeskRunEvent[] {
  if (!events.length) return [];
  const lastRid = events[events.length - 1].run_id;
  if (!lastRid) return events.slice(-20);
  const out: DeskRunEvent[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].run_id !== lastRid) break;
    out.push(events[i]);
  }
  out.reverse();
  return out;
}

export function currentStage(events: DeskRunEvent[]): DeskRunEvent | null {
  const run = lastRunEvents(events);
  if (!run.length) return null;
  return run[run.length - 1];
}

/**
 * Prefer detail.n_seats / n_seats_spawned / seats from research (or any stage).
 * Never invent — null when absent.
 */
export function extractNSeats(
  events: DeskRunEvent[] | null | undefined
): number | null {
  if (!events?.length) return null;
  // Prefer last research-stage detail, then any stage with n_seats*
  const prefer = [...events].reverse();
  for (const e of prefer) {
    if (e.stage === "research" || e.stage === "stage1") {
      const n = nSeatsFromDetail(e.detail);
      if (n != null) return n;
    }
  }
  for (const e of prefer) {
    const n = nSeatsFromDetail(e.detail);
    if (n != null) return n;
  }
  return null;
}

function nSeatsFromDetail(
  detail: Record<string, unknown> | undefined
): number | null {
  if (!detail) return null;
  const keys = [
    "n_seats",
    "n_seats_spawned",
    "n_research_seats",
    "seats",
  ];
  for (const k of keys) {
    const v = detail[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) {
      return Number(v);
    }
  }
  return null;
}

/** Compact one-line detail for timeline chips. */
export function stageDetailSummary(
  e: DeskRunEvent | null | undefined
): string | null {
  if (!e?.detail || typeof e.detail !== "object") return null;
  const d = e.detail;
  const parts: string[] = [];
  const pick = (k: string, label?: string) => {
    const v = d[k];
    if (v == null || v === "") return;
    if (typeof v === "boolean") {
      parts.push(`${label || k}=${v ? "yes" : "no"}`);
      return;
    }
    if (typeof v === "number" || typeof v === "string") {
      parts.push(`${label || k}=${v}`);
    }
  };
  pick("n_events");
  pick("settled");
  pick("n", "n");
  pick("n_seats", "seats");
  pick("n_seats_spawned", "seats");
  pick("n_research_seats", "seats");
  pick("seats");
  pick("shortlist");
  pick("shortlist_n", "shortlist");
  pick("placeable");
  pick("from");
  pick("to");
  pick("live");
  pick("can_bet");
  pick("remaining_risk_nok", "remaining");
  pick("gate");
  if (!parts.length) return null;
  return parts.slice(0, 4).join(" · ");
}

export type TimelineRow = {
  stage: string;
  label: string;
  status: string;
  ts: string;
  detailSummary: string | null;
  halt: boolean;
  /** True when this stage appears in the last run event stream. */
  present: boolean;
};

/**
 * Build ordered timeline for the last run.
 * Known stages in DESK_RUN_STAGE_ORDER first (merged with actual events);
 * unknown free-form stages append after their occurrence order.
 */
export function buildLastRunTimeline(
  events: DeskRunEvent[]
): {
  runId: string;
  startedAt: string | null;
  endedAt: string | null;
  nSeats: number | null;
  current: DeskRunEvent | null;
  rows: TimelineRow[];
} {
  const run = lastRunEvents(events);
  if (!run.length) {
    return {
      runId: "",
      startedAt: null,
      endedAt: null,
      nSeats: null,
      current: null,
      rows: [],
    };
  }

  const byStage = new Map<string, DeskRunEvent>();
  for (const e of run) {
    // Last write wins per stage (re-emits)
    byStage.set(e.stage, e);
  }

  const rows: TimelineRow[] = [];
  const seen = new Set<string>();

  for (const stage of DESK_RUN_STAGE_ORDER) {
    const e = byStage.get(stage);
    if (!e) continue;
    seen.add(stage);
    rows.push({
      stage,
      label: stageLabel(stage),
      status: e.status,
      ts: e.ts,
      detailSummary: stageDetailSummary(e),
      halt: Boolean(e.halt),
      present: true,
    });
  }

  // Free-form stages not in canonical order (preserve run order)
  for (const e of run) {
    if (seen.has(e.stage)) continue;
    seen.add(e.stage);
    rows.push({
      stage: e.stage,
      label: stageLabel(e.stage),
      status: e.status,
      ts: e.ts,
      detailSummary: stageDetailSummary(e),
      halt: Boolean(e.halt),
      present: true,
    });
  }

  return {
    runId: run[0].run_id || "",
    startedAt: run[0].ts || null,
    endedAt: run[run.length - 1].ts || null,
    nSeats: extractNSeats(run),
    current: run[run.length - 1],
    rows,
  };
}
