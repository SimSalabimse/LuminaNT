import { useMemo } from "react";
import {
  FolderOpen,
  GitBranch,
  GitPullRequestArrow,
  Command,
  HelpCircle,
  Loader2,
  RefreshCw,
  Terminal,
} from "lucide-react";
import { BrandMark } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import { isTauri, pickFolder } from "@/lib/tauri";
import { formatRepoPathLabel } from "@/lib/paths";
import { formatNokPlain, cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/layout/Kbd";
import { DestinationTabs } from "@/components/layout/DestinationTabs";
import { deriveRiskStatus } from "@/lib/riskStatus";
import { nextActionToday } from "@/lib/nextAction";
import { parsePlaceTheseMd } from "@/lib/capital";
import {
  parseCoverageLedger,
  isCoverageLedgerLoaded,
} from "@/lib/coverageLedger";
import {
  allPlaceRowsAcked,
  isPendingResult,
} from "@/lib/placeSlip";
import { fileDoneLabel, formatHeaderPl, formatSnapshotReasons } from "@/lib/headerStatus";

export function TopBar() {
  const settings = useAppStore((s) => s.settings);
  const setError = useAppStore((s) => s.setError);
  const toggleHelp = useAppStore((s) => s.toggleHelp);
  const toggleCommandPalette = useAppStore((s) => s.toggleCommandPalette);
  const setCliDrawerOpen = useAppStore((s) => s.setCliDrawerOpen);
  const snap = useDataStore((s) => s.snapshot);
  const allBets = useDataStore((s) => s.bets);
  const refreshing = useDataStore((s) => s.refreshing);
  const loading = useDataStore((s) => s.loading);
  const refresh = useDataStore((s) => s.refresh);
  const connectRepo = useDataStore((s) => s.connectRepo);
  const pullGit = useDataStore((s) => s.pullGit);
  const fetchGit = useDataStore((s) => s.fetchGit);
  const filters = useDataStore((s) => s.filters);
  const clearForensic = useDataStore((s) => s.clearForensic);

  const git = snap?.git;
  const busy = refreshing || loading;
  const demo = settings.demoMode;
  const forensicActive =
    (filters.betIds?.length || 0) > 0 || (filters.forensicTrail?.length || 0) > 0;

  const status = useMemo(
    () => deriveRiskStatus(snap?.risk, snap?.bankroll, snap?.phase),
    [snap]
  );

  const ledger = useMemo(
    () => parseCoverageLedger(snap?.coverage_ledger, snap?.coverage_ledger_path),
    [snap?.coverage_ledger, snap?.coverage_ledger_path]
  );
  const ledgerLoaded = isCoverageLedgerLoaded(snap?.coverage_ledger);

  const placeCards = useMemo(
    () => parsePlaceTheseMd(snap?.place_these || ""),
    [snap?.place_these]
  );

  const pendingUnacked = useMemo(
    () => allBets.filter((b) => isPendingResult(b.result)),
    [allBets]
  );

  const allAcked = useMemo(
    () => allPlaceRowsAcked(placeCards, allBets),
    [placeCards, allBets]
  );

  const next = useMemo(
    () =>
      nextActionToday({
        canBet: status.canBet,
        remaining: status.remaining,
        pendingUnacked: pendingUnacked.length,
        coverageLoaded: ledgerLoaded,
        coverageComplete: ledger.coverage_complete ?? null,
        nUnfinished: ledger.n_unfinished ?? null,
        placeRows: placeCards.length,
        allPlaceAcked: allAcked,
        fullCoverageEmpty: ledger.full_coverage_empty === true,
      }),
    [
      status.canBet,
      status.remaining,
      pendingUnacked.length,
      ledgerLoaded,
      ledger.coverage_complete,
      ledger.n_unfinished,
      ledger.full_coverage_empty,
      placeCards.length,
      allAcked,
    ]
  );

  const onPick = async () => {
    try {
      if (!isTauri()) {
        setError(
          "Folder picker requires the desktop app. Use Demo Mode or run `npm run tauri:dev`."
        );
        return;
      }
      const path = await pickFolder();
      if (path) await connectRepo(path);
    } catch (e) {
      setError(String(e));
    }
  };

  const pathLabel = demo
    ? "Demo mode"
    : settings.repoPath
      ? formatRepoPathLabel(settings.repoPath)
      : "No folder selected";

  const canBet = status.canBet;
  const reasonsNote = formatSnapshotReasons(snap?.meta.reasons);

  return (
    <header className="z-20 shrink-0 overflow-visible border-b border-[#1c2230] bg-[#0b0e14]">
      {demo && <div className="h-[4px] bg-primary" />}

      <div className="flex h-9 items-center gap-3 px-3">
        <BrandMark compact />
        <DestinationTabs />

        <div className="ml-auto flex min-w-0 items-center gap-3">
          {snap && (
            <div className="flex items-baseline gap-4 text-[15px] font-medium tabular-nums">
              <span>{formatNokPlain(status.equity)}</span>
              <span className="text-pending">
                {formatNokPlain(status.openRisk)} open
              </span>
              <span>{formatNokPlain(status.remaining)} room</span>
              <span
                className={
                  canBet
                    ? "rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground"
                    : "rounded-full border border-loss/50 px-2 py-0.5 text-[11px] text-loss"
                }
              >
                {canBet ? "YES" : "NO"}
              </span>
            </div>
          )}

          {forensicActive && (
            <button
              type="button"
              onClick={() => clearForensic()}
              className="forensic-banner !py-1 !px-2.5 text-xs max-w-[180px] truncate"
            >
              <span className="font-semibold">Forensic</span>
              <span className="opacity-80">· {filters.betIds?.length || 0} ids</span>
              <span className="opacity-60 ml-1">Esc</span>
            </button>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={onPick}
              className="shrink-0 h-7 min-h-0 px-2"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open</span>
            </Button>

            <div className="min-w-0 hidden xl:block">
              <div className="text-[11px] text-muted-foreground truncate font-mono max-w-[140px]">
                {pathLabel}
              </div>
            </div>

            {git?.is_repo && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "gap-1 font-mono text-[10px] max-w-[140px] truncate",
                      git.behind > 0 && "border-pending/40 text-pending"
                    )}
                  >
                    <GitBranch className="h-3 w-3 shrink-0" />
                    {git.branch}
                    {git.behind > 0 && ` ↓${git.behind}`}
                    {git.ahead > 0 && ` ↑${git.ahead}`}
                    {git.dirty && " · dirty"}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{git.summary}</p>
                  <p className="text-xs text-muted-foreground">{git.last_commit_msg}</p>
                </TooltipContent>
              </Tooltip>
            )}

            {isTauri() && git?.is_repo && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => fetchGit()}
                      className="h-7 min-h-0 hidden lg:inline-flex px-2"
                    >
                      Fetch
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>git fetch</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => pullGit()}
                      className="h-7 min-h-0 hidden lg:inline-flex px-2"
                    >
                      <GitPullRequestArrow className="h-3.5 w-3.5" />
                      Pull
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>git pull --ff-only</TooltipContent>
                </Tooltip>
              </>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 min-h-0"
                  onClick={() => setCliDrawerOpen(true)}
                >
                  <Terminal className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>CLI drawer</TooltipContent>
            </Tooltip>

            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 min-h-0"
              onClick={() => toggleCommandPalette()}
            >
              <Command className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 min-h-0"
              onClick={() => toggleHelp()}
            >
              <HelpCircle className="h-4 w-4" />
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="default"
                  size="sm"
                  disabled={busy || !snap}
                  onClick={() =>
                    refresh({ runNtRefresh: !demo && isTauri() })
                  }
                  className="min-w-[88px] h-7 min-h-0"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Refresh
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-1.5">
                Reload data <Kbd>Ctrl</Kbd>
                <Kbd>R</Kbd>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      {snap && (
        <div className="flex h-7 items-center gap-2 border-t border-[#1c2230] px-3 text-[13px]">
          <span className="text-[11px] uppercase tracking-widest text-primary">
            Now
          </span>
          <span
            className={cn(
              "font-semibold truncate min-w-0",
              next.urgent && "text-pending"
            )}
          >
            {next.title}
          </span>
          <span className="text-muted-foreground truncate hidden md:inline min-w-0">
            {next.detail}
          </span>
          {reasonsNote && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className="min-w-0 max-w-[36%] truncate text-[11px] text-pending"
                >
                  {reasonsNote}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm">{reasonsNote}</TooltipContent>
            </Tooltip>
          )}
          <span className="ml-auto shrink-0 font-mono text-[12px] text-muted-foreground">
            P/L {formatHeaderPl(status.todayPl)} · File{" "}
            {fileDoneLabel(ledger.coverage_complete)} · Wave{" "}
            {ledger.wave ?? "—"}
          </span>
          {demo && (
            <span className="shrink-0 text-[11px] text-primary">DEMO</span>
          )}
        </div>
      )}
    </header>
  );
}
