/**
 * Coverage ledger parse-on-read — empty-slip + Today pulse SSOT.
 * Never invents n_unfinished / survivors; computes only from on-disk events.
 */
import type { CoverageLedger } from "@/types";

const FINISHED_REJECT = new Set([
  "no_mid_band",
  "no_honest_ev",
  "missing_evidence",
  "untradable",
  "already_open",
  "not_packed",
]);

export type CoverageLedgerFileLike = {
  name: string;
  path: string;
  modified?: string | null;
  is_dir?: boolean;
};

export type CoverageLastPointer = {
  path?: string;
  schema?: string;
  run_id?: string;
};

function asInt(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) {
    return Math.trunc(Number(v));
  }
  return null;
}

function asBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true" || s === "yes") return true;
    if (s === "false" || s === "no") return false;
  }
  return null;
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

export function isCoverageLedgerLoaded(
  raw: CoverageLedger | Record<string, unknown> | null | undefined
): boolean {
  if (raw == null || typeof raw !== "object") return false;
  const o = raw as Record<string, unknown>;
  return (
    o.coverage_complete != null ||
    o.n_events != null ||
    o.schema != null ||
    Array.isArray(o.events) ||
    o.n_survivors != null ||
    o.n_unfinished != null
  );
}

function isEventFinished(ev: Record<string, unknown>): boolean {
  const status = String(ev.status || "").trim().toLowerCase();
  const reason = String(ev.reject_reason || "").trim();
  if (status === "placed") return true;
  if (status === "rejected" && FINISHED_REJECT.has(reason)) return true;
  if (ev.placeable_complete === true) return true;
  return false;
}

export function rejectHistogramFromEvents(
  events: Array<Record<string, unknown>>
): Record<string, number> {
  const hist: Record<string, number> = {};
  for (const ev of events) {
    if (String(ev.status || "").toLowerCase() !== "rejected") continue;
    const r = String(ev.reject_reason || "invalid_row");
    hist[r] = (hist[r] || 0) + 1;
  }
  return hist;
}

function countUnfinished(events: Array<Record<string, unknown>>): number {
  return events.filter((e) => !isEventFinished(e)).length;
}

function asCountMap(v: unknown): Record<string, number> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const n = asInt(raw);
    if (n != null) out[k] = n;
  }
  return out;
}

/** Parse ledger JSON body. Computes n_unfinished / histogram only from events. */
export function parseCoverageLedger(
  raw: unknown,
  path?: string | null
): CoverageLedger {
  const o = asRecord(raw);
  if (!o) {
    return { path: path ?? null };
  }
  const events = Array.isArray(o.events)
    ? o.events.filter((e) => e && typeof e === "object") as Array<
        Record<string, unknown>
      >
    : [];
  const histOnDisk = asCountMap(o.reject_histogram);
  const hist =
    Object.keys(histOnDisk).length > 0
      ? histOnDisk
      : events.length
        ? rejectHistogramFromEvents(events)
        : {};
  const nUnfinishedDisk = asInt(o.n_unfinished);
  return {
    ...o,
    schema: o.schema != null ? String(o.schema) : undefined,
    run_id: o.run_id != null ? String(o.run_id) : undefined,
    collection_path:
      o.collection_path != null ? String(o.collection_path) : null,
    path: path ?? (o.path != null ? String(o.path) : null),
    n_events: asInt(o.n_events) ?? (events.length ? events.length : null),
    coverage_complete: asBool(o.coverage_complete),
    n_unfinished:
      nUnfinishedDisk != null
        ? nUnfinishedDisk
        : events.length
          ? countUnfinished(events)
          : null,
    n_urgent: asInt(o.n_urgent),
    n_later: asInt(o.n_later),
    n_stale: asInt(o.n_stale),
    wave: o.wave != null ? String(o.wave) : null,
    n_logged: asInt(o.n_logged),
    n_logged_u: asInt(o.n_logged_u),
    n_logged_l: asInt(o.n_logged_l),
    n_survivors: asInt(o.n_survivors),
    full_coverage_empty: asBool(o.full_coverage_empty),
    waveL_empty: asBool(o.waveL_empty),
    wave2_ran: asBool(o.wave2_ran ?? o.wave2),
    wave2_should_run: asBool(o.wave2_should_run),
    rescan_ran: asBool(o.rescan_ran ?? o.rescan),
    rescan_should_run: asBool(o.rescan_should_run),
    reject_histogram: hist,
    events,
  };
}

export function parseCoverageLastPointer(raw: unknown): CoverageLastPointer | null {
  const o = asRecord(raw);
  if (!o) return null;
  const path = o.path != null ? String(o.path).trim() : "";
  if (!path) return null;
  return {
    path,
    schema: o.schema != null ? String(o.schema) : undefined,
    run_id: o.run_id != null ? String(o.run_id) : undefined,
  };
}

/** Newest coverage_ledger_*.json by mtime, then name. */
export function pickNewestCoverageLedgerFile(
  outbox: CoverageLedgerFileLike[] | null | undefined
): CoverageLedgerFileLike | null {
  if (!outbox?.length) return null;
  const hits = outbox.filter((f) => {
    if (f.is_dir) return false;
    const n = (f.name || "").toLowerCase();
    return n.startsWith("coverage_ledger_") && n.endsWith(".json");
  });
  if (!hits.length) return null;
  hits.sort((a, b) => {
    const ma = a.modified || "";
    const mb = b.modified || "";
    if (ma !== mb) return mb.localeCompare(ma);
    return (b.name || "").localeCompare(a.name || "");
  });
  return hits[0];
}

/**
 * Pointer wins when its path is valid; else newest outbox ledger.
 * `pathExists` is optional — when omitted, a non-empty pointer path is accepted.
 */
export function resolveCoverageLedgerPath(
  pointer: CoverageLastPointer | null | undefined,
  outbox: CoverageLedgerFileLike[] | null | undefined,
  pathExists?: (p: string) => boolean
): string | null {
  const p = pointer?.path?.trim();
  if (p) {
    if (!pathExists || pathExists(p)) return p;
  }
  return pickNewestCoverageLedgerFile(outbox)?.path ?? null;
}

export function topRejectEntries(
  hist: Record<string, number> | null | undefined,
  limit = 6
): Array<[string, number]> {
  if (!hist) return [];
  return Object.entries(hist)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}
