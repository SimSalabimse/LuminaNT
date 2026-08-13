/**
 * Last desk-run stage timeline from snapshot.desk_run_events.
 * Display only — no in-app desk-run runner.
 */
import { useMemo } from "react";
import { GitBranch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/layout/EmptyState";
import { useDataStore } from "@/stores/data-store";
import {
  buildLastRunTimeline,
  normalizeDeskRunEvents,
  stageLabel,
} from "@/lib/deskRunEvents";
import { cn } from "@/lib/utils";

function statusVariant(
  status: string
): "success" | "warning" | "loss" | "secondary" | "outline" {
  const s = (status || "").toLowerCase();
  if (s === "ok") return "success";
  if (s === "warn") return "warning";
  if (s === "error") return "loss";
  if (s === "skipped") return "secondary";
  return "outline";
}

function statusDotClass(status: string): string {
  const s = (status || "").toLowerCase();
  if (s === "ok") return "bg-profit";
  if (s === "warn") return "bg-pending";
  if (s === "error") return "bg-loss";
  if (s === "skipped") return "bg-muted-foreground/50";
  return "bg-white/30";
}

function formatTs(ts: string): string {
  if (!ts) return "—";
  // 2026-07-30T16:02:09Z → compact local-ish display
  return ts.replace("T", " ").replace(/Z$/, " UTC").slice(0, 22);
}

export type DeskRunTimelineProps = {
  className?: string;
  /** Compact strip-friendly mode (fewer labels). */
  compact?: boolean;
};

export function DeskRunTimeline({
  className,
  compact = false,
}: DeskRunTimelineProps) {
  const snapshot = useDataStore((s) => s.snapshot);
  const events = useMemo(
    () => normalizeDeskRunEvents(snapshot?.desk_run_events),
    [snapshot?.desk_run_events]
  );
  const timeline = useMemo(() => buildLastRunTimeline(events), [events]);

  if (!timeline.rows.length) {
    return (
      <div className={cn(className)}>
        <EmptyState
          compact
          tone="neutral"
          icon={GitBranch}
          title="No desk-run events"
          description={
            <>
              Waiting for{" "}
              <span className="font-mono">data/state/desk_run_events.jsonl</span>
              {" "}from skills <span className="font-mono">/desk-run</span>.
              Timeline never invents stages.
            </>
          }
        />
      </div>
    );
  }

  const cur = timeline.current;

  return (
    <div
      className={cn(
        "rounded-2xl border border-white/[0.08] bg-card overflow-hidden",
        className
      )}
    >
      <div className="px-4 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold flex items-center gap-2 tracking-tight">
            <GitBranch className="h-4 w-4 text-primary" />
            Desk-run timeline
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5 font-mono truncate">
            {timeline.runId || "—"}
            {timeline.startedAt
              ? ` · ${formatTs(timeline.startedAt)}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {cur && (
            <Badge
              variant={statusVariant(cur.status)}
              className="h-7 px-2.5 font-mono"
              title={`Last stage · ${cur.status}`}
            >
              {stageLabel(cur.stage)}
              {cur.halt ? " · HALT" : ""}
            </Badge>
          )}
          {timeline.nSeats != null && (
            <Badge
              variant="secondary"
              className="h-7 px-2.5 font-mono"
              title="n_seats from stage detail (research/stage1)"
            >
              n_seats={timeline.nSeats}
            </Badge>
          )}
          <Badge variant="outline" className="h-7 px-2.5 font-mono">
            {timeline.rows.length} stages
          </Badge>
        </div>
      </div>

      <ol
        className={cn(
          "px-3 py-3",
          compact
            ? "flex flex-wrap gap-1.5"
            : "space-y-0 divide-y divide-white/[0.04]"
        )}
      >
        {timeline.rows.map((row) =>
          compact ? (
            <li key={`${row.stage}-${row.ts}`}>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-black/30 px-2 py-1 text-[11px] font-mono",
                  row.halt && "border-loss/40"
                )}
                title={[
                  formatTs(row.ts),
                  row.status,
                  row.detailSummary,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    statusDotClass(row.status)
                  )}
                />
                {row.label}
              </span>
            </li>
          ) : (
            <li
              key={`${row.stage}-${row.ts}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  statusDotClass(row.status)
                )}
                aria-hidden
              />
              <span className="text-sm font-medium min-w-[7rem]">
                {row.label}
              </span>
              <Badge
                variant={statusVariant(row.status)}
                className="h-6 px-2 text-[10px] font-mono uppercase"
              >
                {row.status}
                {row.halt ? " · halt" : ""}
              </Badge>
              <span className="text-[11px] text-muted-foreground font-mono">
                {formatTs(row.ts)}
              </span>
              {row.detailSummary && (
                <span className="text-[11px] text-muted-foreground truncate max-w-full sm:max-w-md">
                  {row.detailSummary}
                </span>
              )}
            </li>
          )
        )}
      </ol>
    </div>
  );
}
