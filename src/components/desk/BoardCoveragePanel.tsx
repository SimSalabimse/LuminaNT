/**
 * Latest outbox/board_coverage_* browser (Stage 1b map).
 * Tauri: read from snapshot.outbox + readTextFile.
 * Demo: labeled stub only when no outbox artifact — never invent numbers for a real path.
 */
import { useEffect, useMemo, useState } from "react";
import { Map as MapIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/layout/EmptyState";
import { FileLink } from "@/components/layout/FileLink";
import { useDataStore } from "@/stores/data-store";
import { useAppStore } from "@/stores/app-store";
import { isTauri, readTextFile } from "@/lib/tauri";
import {
  emptyBoardCoverage,
  parseBoardCoverageText,
  pickLatestBoardCoverageFile,
  topFamilyEntries,
  type BoardCoverage,
} from "@/lib/boardCoverage";
import { cn } from "@/lib/utils";

/** Sentinel path — only set on DEMO_STUB; never overwrite with a real outbox path. */
const DEMO_STUB_PATH = "demo:board_coverage_stub";

/**
 * Optional demo stub when demo mode and **no** outbox board_coverage_* artifact.
 * Numbers are training chrome only — must not be attributed to a real file path.
 */
const DEMO_STUB: BoardCoverage = {
  n_events: 12,
  n_research_seats: 3,
  rich_board: true,
  family_counts: { HUB: 4, TOTALS: 3, BTTS: 2, ExactSets: 1 },
  sport_counts: { Football: 6, Tennis: 4, Baseball: 2 },
  seats: [
    { id: "A", role: "structure_balance", n_events: 4 },
    { id: "B", role: "football", n_events: 4 },
    { id: "C", role: "specialty_explore", n_events: 4 },
  ],
  has_football: true,
  has_specialty: true,
  path: DEMO_STUB_PATH,
  source: "json",
};

export type BoardCoveragePanelProps = {
  className?: string;
};

export function BoardCoveragePanel({ className }: BoardCoveragePanelProps) {
  const snapshot = useDataStore((s) => s.snapshot);
  const demo = useAppStore((s) => s.settings.demoMode);
  const [cov, setCov] = useState<BoardCoverage | null>(null);
  /** Explicit flag so stub numbers never hide behind a real path. */
  const [isDemoStub, setIsDemoStub] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = useMemo(
    () => pickLatestBoardCoverageFile(snapshot?.outbox),
    [snapshot?.outbox]
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      setIsDemoStub(false);

      // No artifact: demo may show labeled stub; live → honest empty
      if (!pick) {
        if (demo) {
          setCov(DEMO_STUB);
          setIsDemoStub(true);
        } else {
          setCov(null);
        }
        return;
      }

      // Browser without Tauri: listing may know a path but body is unreadable.
      // Never attach DEMO_STUB numbers to that real path (honesty law).
      if (!isTauri()) {
        setCov(emptyBoardCoverage(pick.path || pick.name));
        setError(
          "Cannot read outbox board_coverage in browser — connect the desktop app (UI never invents n_events from the listing alone)."
        );
        return;
      }

      setLoading(true);
      try {
        const text = await readTextFile(pick.path);
        if (cancelled) return;
        setCov(parseBoardCoverageText(text, pick.path));
        setIsDemoStub(false);
      } catch (e) {
        if (cancelled) return;
        setCov(emptyBoardCoverage(pick.path));
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [pick, demo, snapshot?.meta?.loaded_at]);

  if (loading && !cov) {
    return (
      <p className={cn("text-[11px] text-muted-foreground px-1", className)}>
        Loading board coverage…
      </p>
    );
  }

  if (!cov || (cov.source === "none" && !isDemoStub && !pick)) {
    return (
      <div className={cn(className)}>
        <EmptyState
          compact
          tone="neutral"
          icon={MapIcon}
          title="No board coverage map"
          description={
            <>
              No{" "}
              <span className="font-mono">outbox/board_coverage_*</span> on this
              snapshot. Skills{" "}
              <span className="font-mono">/desk-run</span> Stage 1b writes the
              map after collect — UI never invents coverage.
            </>
          }
        />
      </div>
    );
  }

  const empty =
    !isDemoStub &&
    cov.n_events == null &&
    cov.n_research_seats == null &&
    !Object.keys(cov.family_counts).length &&
    !cov.seats.length;

  if (empty) {
    return (
      <div className={cn(className)}>
        <EmptyState
          compact
          tone="warn"
          icon={MapIcon}
          title="Board coverage unreadable"
          description={
            error ||
            "Artifact present but could not parse n_events / seats. Path shown below."
          }
        />
        {(cov.path || pick?.path) && (
          <p className="mt-2 px-1">
            <FileLink path={cov.path || pick?.path || ""} />
          </p>
        )}
      </div>
    );
  }

  const families = topFamilyEntries(cov.family_counts, 10);
  const showDemoStubLabel =
    isDemoStub || cov.path === DEMO_STUB_PATH;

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
            <MapIcon className="h-4 w-4 text-primary" />
            Board coverage
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Stage 1b map · mid-band research seats
            {showDemoStubLabel ? " · demo stub (not a live outbox file)" : ""}
            {!showDemoStubLabel && cov.source === "md" ? " · from markdown" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {cov.n_events != null && (
            <Badge variant="secondary" className="h-7 px-2.5 font-mono">
              n_events={cov.n_events}
            </Badge>
          )}
          {cov.n_research_seats != null && (
            <Badge variant="secondary" className="h-7 px-2.5 font-mono">
              seats={cov.n_research_seats}
            </Badge>
          )}
          {cov.rich_board != null && (
            <Badge
              variant={cov.rich_board ? "success" : "outline"}
              className="h-7 px-2.5 font-mono"
            >
              rich={cov.rich_board ? "yes" : "no"}
            </Badge>
          )}
        </div>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* Never FileLink a real path next to stub numbers */}
        {!showDemoStubLabel && (cov.path || pick?.path) && (
          <FileLink path={cov.path || pick?.path || ""} />
        )}

        {families.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5">
              Family counts
            </p>
            <div className="flex flex-wrap gap-1.5">
              {families.map(([fam, n]) => (
                <Badge
                  key={fam}
                  variant="outline"
                  className="h-6 px-2 font-mono text-[11px]"
                >
                  {fam} {n}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {cov.seats.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5">
              Seat roles
            </p>
            <ul className="space-y-1">
              {cov.seats.map((s) => (
                <li
                  key={`${s.id}-${s.role}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <Badge variant="secondary" className="h-6 px-2 font-mono">
                    Seat {s.id}
                  </Badge>
                  <span className="font-mono text-[12px] text-primary">
                    {s.role}
                  </span>
                  {s.n_events != null && (
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {s.n_events} events
                    </span>
                  )}
                  {s.sports?.length ? (
                    <span className="text-[11px] text-muted-foreground truncate">
                      {s.sports.join(", ")}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(cov.has_football != null || cov.has_specialty != null) && (
          <p className="text-[11px] text-muted-foreground font-mono">
            {cov.has_football != null
              ? `football=${cov.has_football ? "yes" : "no"}`
              : ""}
            {cov.has_football != null && cov.has_specialty != null
              ? " · "
              : ""}
            {cov.has_specialty != null
              ? `specialty=${cov.has_specialty ? "yes" : "no"}`
              : ""}
          </p>
        )}
      </div>
    </div>
  );
}
