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
