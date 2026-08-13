/**
 * Host posture heuristic — mirrors Tauri loader.
 * Production roots with run_nt.py are export.
 */
import type { HostKind } from "@/types";

export type HostKindFlags = {
  runNtExists: boolean;
  ntPackageExists?: boolean;
  /** Coverage ledger, coverage_last, or desk_run_events present */
  hasExportDesk?: boolean;
};

export function detectHostKind(flags: HostKindFlags): HostKind {
  if (flags.runNtExists) return "export";
  if (flags.ntPackageExists && !flags.hasExportDesk) return "engine";
  return "unknown";
}

export function normalizeHostKind(raw: unknown): HostKind {
  const v = String(raw || "").trim().toLowerCase();
  if (v === "export" || v === "engine" || v === "unknown") return v;
  return "unknown";
}

export function isExportHost(kind: unknown): boolean {
  return normalizeHostKind(kind) === "export";
}

export function isEngineHost(kind: unknown): boolean {
  return normalizeHostKind(kind) === "engine";
}
