import type { ReactNode } from "react";
import { useEffect } from "react";
import {
  BarChart3,
  Crosshair,
  FileSearch,
  FlaskConical,
  GraduationCap,
  Layers,
} from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import { useScopeBets, useScopeMetrics } from "@/hooks/use-tracker-data";
import { useDataStore } from "@/stores/data-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PerformancePanel } from "@/views/Performance";
import { CalibrationPanel } from "@/views/Calibration";
import { FamiliesPanel } from "@/views/Families";
import { LearningsPanel } from "@/views/Learnings";
import { EvidencePanel } from "@/views/Evidence";
import { Simulator } from "@/views/Simulator";
import { hasUsableSim, normalizePortfolioSim } from "@/lib/portfolioSim";
import { hasUsableMatchSim, normalizeMatchSim } from "@/lib/matchSim";
import type { ViewId } from "@/types";

type ReviewTab =
  | "performance"
  | "families"
  | "calibration"
  | "learnings"
  | "evidence"
  | "simulator";

function hasCalibration(raw: unknown): boolean {
  return Array.isArray(raw) && raw.length > 0;
}

export function Review() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const filterScope = useAppStore((s) => s.filterScope);
  const setFilterScope = useAppStore((s) => s.setFilterScope);
  const setToast = useAppStore((s) => s.setToast);
  const snapshot = useDataStore((s) => s.snapshot);
  const scoped = useScopeBets();
  const metrics = useScopeMetrics();
  const allBets = useDataStore((s) => s.bets);
  const filters = useDataStore((s) => s.filters);
  const clearForensic = useDataStore((s) => s.clearForensic);

  const showCalibration = hasCalibration(snapshot?.calibration);
  const showSim =
    hasUsableSim(normalizePortfolioSim(snapshot?.simulator)) ||
    hasUsableMatchSim(normalizeMatchSim(snapshot?.match_sim));

  useEffect(() => {
    if (view === "calibration" && !showCalibration) setView("performance");
    if (view === "simulator" && !showSim) setView("performance");
  }, [view, showCalibration, showSim, setView]);

  const tab: ReviewTab =
    view === "families"
      ? "families"
      : view === "calibration"
        ? "calibration"
        : view === "learnings"
          ? "learnings"
          : view === "evidence"
            ? "evidence"
            : view === "simulator"
              ? "simulator"
              : "performance";

  const forensicActive =
    (filters.betIds?.length || 0) > 0 ||
    (filters.forensicTrail?.length || 0) > 0;
  const trailLabel = (filters.forensicTrail || [])
    .map((t) => t.label)
    .filter(Boolean)
    .join(" › ");
  const chartsNarrowed = forensicActive && filterScope === "filtered";
  const scopeLabel = filterScope === "full" ? "Full book" : "Filtered";

  const go = (v: ViewId) => setView(v);

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-y-auto bg-[#070C16]">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">Review</h1>
          <p className="page-subtitle">
            Performance · families · learnings
            {" · "}
            <span className={filterScope === "full" ? "text-primary" : ""}>
              {scopeLabel}
            </span>
            {" · "}
            {scoped.length} tickets
            {allBets.length !== scoped.length && (
              <span className="text-muted-foreground"> (of {allBets.length})</span>
            )}
            {" · "}
            <span className="text-muted-foreground">
              {metrics.settledCount} settled · {metrics.pendingCount} open
            </span>
          </p>
        </div>

        <div className="flex rounded-[10px] border border-[rgba(201,162,39,0.28)] bg-[#0B0E14] p-1 shrink-0 flex-wrap gap-0.5">
          <TabButton
            active={tab === "performance"}
            onClick={() => go("performance")}
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            label="Performance"
          />
          <TabButton
            active={tab === "families"}
            onClick={() => go("families")}
            icon={<Layers className="h-3.5 w-3.5" />}
            label="Families"
          />
          {showCalibration && (
            <TabButton
              active={tab === "calibration"}
              onClick={() => go("calibration")}
              icon={<Crosshair className="h-3.5 w-3.5" />}
              label="Calibration"
            />
          )}
          <TabButton
            active={tab === "learnings"}
            onClick={() => go("learnings")}
            icon={<GraduationCap className="h-3.5 w-3.5" />}
            label="Learnings"
          />
          <TabButton
            active={tab === "evidence"}
            onClick={() => go("evidence")}
            icon={<FileSearch className="h-3.5 w-3.5" />}
            label="Evidence"
          />
          {showSim && (
            <TabButton
              active={tab === "simulator"}
              onClick={() => go("simulator")}
              icon={<FlaskConical className="h-3.5 w-3.5" />}
              label="Sim"
            />
          )}
        </div>
      </div>

      {forensicActive && (
        <div
          className={cn(
            "rounded-[10px] border px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs",
            chartsNarrowed
              ? "border-[rgba(201,162,39,0.40)] bg-[rgba(201,162,39,0.10)] text-primary"
              : "border-[rgba(201,162,39,0.16)] bg-[#0B0E14] text-muted-foreground"
          )}
        >
          <span className="font-semibold shrink-0">
            {chartsNarrowed
              ? "Charts narrowed to forensic selection"
              : "Forensic selection stored (not applied)"}
          </span>
          {trailLabel && <span className="truncate max-w-[min(100%,480px)]">{trailLabel}</span>}
          <div className="flex flex-wrap gap-1.5 ml-auto">
            {filterScope === "full" && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setFilterScope("filtered")}
              >
                Apply filtered
              </Button>
            )}
            {chartsNarrowed && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => {
                  setFilterScope("full");
                  setToast("Showing full book (forensic trail kept)");
                }}
              >
                Show full book
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                clearForensic();
                setToast("Forensic filter cleared");
              }}
            >
              Clear forensic
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setView("bets")}
            >
              Open Book
            </Button>
          </div>
        </div>
      )}

      {tab === "performance" && <PerformancePanel />}
      {tab === "families" && <FamiliesPanel />}
      {tab === "calibration" && showCalibration && <CalibrationPanel />}
      {tab === "learnings" && <LearningsPanel />}
      {tab === "evidence" && <EvidencePanel />}
      {tab === "simulator" && showSim && <Simulator />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-[6px] px-3 py-2 text-sm font-medium transition-colors duration-150 min-h-[36px]",
        active
          ? "bg-primary text-ink"
          : "text-muted-foreground hover:text-foreground hover:bg-[rgba(201,162,39,0.08)]"
      )}
    >
      {icon}
      {label}
    </button>
  );
}
