/**
 * learn= settle classification panel (desk-run Stage 0c).
 * Display only — no auto edge write. Tokens only when present on notes / settle-learn files.
 */
import { useEffect, useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/layout/EmptyState";
import { useDataStore } from "@/stores/data-store";
import { isTauri, readTextFile } from "@/lib/tauri";
import {
  collectLearnSettleRows,
  learnTokenBadgeVariant,
  parseSettleLearnMarkdown,
  type LearnSettleRow,
} from "@/lib/learnSettle";
import { cn, formatNokPlain, plColor } from "@/lib/utils";

export type LearnSettlePanelProps = {
  className?: string;
  /** Max rows to show (default 12). */
  limit?: number;
};

export function LearnSettlePanel({
  className,
  limit = 12,
}: LearnSettlePanelProps) {
  const bets = useDataStore((s) => s.bets);
  const snapshot = useDataStore((s) => s.snapshot);
  const [fromOutbox, setFromOutbox] = useState<LearnSettleRow[]>([]);

  const fromNotes = useMemo(
    () => collectLearnSettleRows(bets, 40),
    [bets]
  );

  // Optionally enrich from latest settle_learn_*.md when notes lack tokens
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const outbox = snapshot?.outbox || [];
      const hits = outbox
        .filter(
          (f) =>
            !f.is_dir &&
            /^settle_learn_/i.test(f.name || "") &&
            /\.md$/i.test(f.name || "")
        )
        .sort((a, b) =>
          String(b.modified || b.name).localeCompare(
            String(a.modified || a.name)
          )
        )
        .slice(0, 6);
      if (!hits.length || !isTauri()) {
        setFromOutbox([]);
        return;
      }
      const rows: LearnSettleRow[] = [];
      for (const f of hits) {
        try {
          const text = await readTextFile(f.path);
          rows.push(...parseSettleLearnMarkdown(text, f.path));
        } catch {
          /* skip unreadable */
        }
      }
      if (!cancelled) setFromOutbox(rows);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [snapshot?.outbox, snapshot?.meta?.loaded_at]);

  const rows = useMemo(() => {
    // Prefer ledger notes (have bet_id); fill gaps from outbox by match+selection
    const byKey = new Map<string, LearnSettleRow>();
    for (const r of fromNotes) {
      const k = r.betId || `${r.match}|${r.selection}|${r.learn}`;
      byKey.set(k, r);
    }
    if (fromNotes.length < limit) {
      for (const r of fromOutbox) {
        const k = r.betId || `${r.match}|${r.selection}|${r.learn}`;
        if (!byKey.has(k)) byKey.set(k, r);
        if (byKey.size >= limit) break;
      }
    }
    return Array.from(byKey.values()).slice(0, limit);
  }, [fromNotes, fromOutbox, limit]);

  if (!rows.length) {
    return (
      <div className={cn(className)}>
        <EmptyState
          compact
          tone="neutral"
          icon={GraduationCap}
          title="No learn= classifications"
          description={
            <>
              Settled tickets with{" "}
              <span className="font-mono">
                learn=process_miss|unforeseeable|mixed|monitor
              </span>{" "}
              appear here after desk-run Stage 0c. Display only — never invents
              tokens or writes edges.
            </>
          }
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-2xl border border-white/[0.08] bg-card overflow-hidden",
        className
      )}
    >
      <div className="px-4 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-2 tracking-tight">
            <GraduationCap className="h-4 w-4 text-primary" />
            learn= settle
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Stage 0c classifications · display only · no auto edge write
          </p>
        </div>
        <Badge variant="secondary" className="h-7 px-2.5 font-mono">
          {rows.length} row{rows.length === 1 ? "" : "s"}
        </Badge>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-white/[0.06]">
              <th className="text-left font-semibold px-3 py-2">Match</th>
              <th className="text-left font-semibold px-2 py-2">Selection</th>
              <th className="text-left font-semibold px-2 py-2">Result</th>
              <th className="text-right font-semibold px-2 py-2">P/L</th>
              <th className="text-left font-semibold px-2 py-2">learn=</th>
              <th className="text-left font-semibold px-2 py-2">Sources</th>
              <th className="text-left font-semibold px-2 py-2">Edge?</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={`${r.betId || r.match}-${r.learn}-${i}`}
                className="border-b border-white/[0.04] last:border-0"
              >
                <td className="px-3 py-2 max-w-[10rem] truncate" title={r.match}>
                  {r.match}
                </td>
                <td
                  className="px-2 py-2 max-w-[9rem] truncate text-muted-foreground"
                  title={r.selection}
                >
                  {r.selection}
                </td>
                <td className="px-2 py-2 font-mono text-[12px]">{r.result}</td>
                <td
                  className={cn(
                    "px-2 py-2 text-right font-mono text-[12px]",
                    plColor(r.pl)
                  )}
                >
                  {formatNokPlain(r.pl)}
                </td>
                <td className="px-2 py-2">
                  <Badge
                    variant={learnTokenBadgeVariant(r.learn)}
                    className="h-6 px-2 font-mono text-[10px]"
                  >
                    {r.learn}
                  </Badge>
                </td>
                <td className="px-2 py-2 text-[11px] text-muted-foreground font-mono">
                  {r.resultSources && r.resultSources.length > 0
                    ? `${r.resultSources.length} url`
                    : r.noWebResult
                      ? `NO_WEB=${r.noWebResult}`
                      : "—"}
                </td>
                <td className="px-2 py-2 text-[11px] font-mono">
                  {r.mayUpdateEdges ? "may" : "no"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
