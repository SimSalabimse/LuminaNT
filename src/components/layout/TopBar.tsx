import { useEffect, useMemo, useState } from "react";
import {
  FolderOpen,
  Command,
  HelpCircle,
  Loader2,
  RefreshCw,
  Terminal,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import { isTauri, pickFolder } from "@/lib/tauri";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/layout/Kbd";
import { BrandMark } from "@/components/layout/BrandMark";
import { DestinationTabs } from "@/components/layout/DestinationTabs";
import { StatusPill } from "@/components/gold/StatusPill";
import { formatSnapshotReasons } from "@/lib/headerStatus";
import { parsePlaceTheseMd } from "@/lib/capital";
import { deriveRiskStatus } from "@/lib/riskStatus";
import { buildNextActionInput, nextActionToday } from "@/lib/nextAction";
import { formatNokPlain } from "@/lib/utils";

function formatOslo(date: Date, withSeconds: boolean): string {
  const parts = new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return withSeconds
    ? `${get("hour")}:${get("minute")}:${get("second")}`
    : `${get("hour")}:${get("minute")}`;
}

function OsloClock() {
  const [reduced, setReduced] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [reduced]);

  const time = new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    minute: "2-digit",
    second: reduced ? undefined : "2-digit",
    hourCycle: "h23",
  }).format(now);
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);

  return (
    <div className="min-w-[92px] shrink-0 text-right leading-tight" title="Europe/Oslo">
      <div className="font-mono text-[13px] font-semibold tabular-nums text-[#E0B83A]">
        {time}{" "}
        <span className="text-[9px] font-medium tracking-[0.12em] text-gold/70">
          CEST
        </span>
      </div>
      <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        {date}
      </div>
    </div>
  );
}

export function TopBar() {
  const demo = useAppStore((s) => s.settings.demoMode);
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
  const filters = useDataStore((s) => s.filters);
  const clearForensic = useDataStore((s) => s.clearForensic);

  const busy = refreshing || loading;
  const forensicActive =
    (filters.betIds?.length || 0) > 0 || (filters.forensicTrail?.length || 0) > 0;
  const reasonsNote = formatSnapshotReasons(snap?.meta.reasons);

  const status = useMemo(
    () => deriveRiskStatus(snap?.risk, snap?.bankroll, snap?.phase),
    [snap]
  );

  const placeCards = useMemo(
    () => parsePlaceTheseMd(snap?.place_these || ""),
    [snap?.place_these]
  );

  const nextInput = useMemo(
    () => buildNextActionInput(snap, placeCards, status, allBets),
    [snap, placeCards, status, allBets]
  );
  const next = useMemo(() => nextActionToday(nextInput), [nextInput]);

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

  return (
    <header className="z-20 shrink-0 overflow-visible border-b border-[rgba(201,162,39,0.22)] bg-[#05070B]/90">
      <div className="grid h-14 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(max-content,1fr)] items-stretch gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="hidden sm:flex shrink-0 items-center gap-2">
            <BrandMark />
            <div className="hidden xl:block leading-none">
              <div className="text-[9px] uppercase tracking-[0.18em] text-gold/70">
                Premium desk
              </div>
            </div>
          </div>
          {forensicActive && (
            <button
              type="button"
              onClick={() => clearForensic()}
              className="forensic-banner !py-0.5 !px-2 text-[11px] max-w-[200px] truncate"
            >
              <span className="font-semibold">Forensic</span>
              <span className="opacity-80"> · {filters.betIds?.length || 0}</span>
              <span className="opacity-60 ml-1">Esc</span>
            </button>
          )}
          {reasonsNote && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className="min-w-0 max-w-[40%] truncate text-[11px] text-pending"
                >
                  {reasonsNote}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm">{reasonsNote}</TooltipContent>
            </Tooltip>
          )}
        </div>

        <DestinationTabs />

        <div className="flex w-full items-center justify-end gap-2">
          <div className="hidden shrink-0 rounded-md border border-[rgba(201,162,39,0.35)] bg-[#16120a] px-2.5 py-1 sm:block">
            <div className="text-[8px] font-semibold uppercase tracking-[0.16em] text-gold/70">
              Balance
            </div>
            <div className="font-mono text-[12px] font-semibold tabular-nums text-[#E0B83A]">
              {formatNokPlain(status.equity)}
              <span className="ml-1 text-[9px] font-normal text-muted-foreground">
                NOK
              </span>
            </div>
          </div>
          <StatusPill
            result={status.gate}
            caption={status.betLabel}
            tone="chrome"
            className="min-h-7 min-w-[88px] shrink-0 px-2.5 text-[12px]"
          />
          <OsloClock />

          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onPick}
                  className="h-7 w-7 min-h-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open folder</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 min-h-0"
                  onClick={() => setCliDrawerOpen(true)}
                >
                  <Terminal className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>CLI drawer</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 min-h-0"
                  onClick={() => toggleCommandPalette()}
                >
                  <Command className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-1.5">
                Command <Kbd>Ctrl</Kbd>
                <Kbd>K</Kbd>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 min-h-0"
                  onClick={() => toggleHelp()}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Help <Kbd>?</Kbd>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="default"
                  size="icon"
                  disabled={busy || !snap}
                  onClick={() => refresh({ runNtRefresh: !demo && isTauri() })}
                  className="h-7 w-7 min-h-0 bg-[#C9A227] text-[#1a1408] hover:brightness-110"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-1.5">
                Refresh <Kbd>Ctrl</Kbd>
                <Kbd>R</Kbd>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="relative h-7 w-7 min-h-0">
                  <Bell className="h-3.5 w-3.5" />
                  {nextInput.pendingUnacked > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#C9A227] px-1 text-[8px] font-bold text-[#1a1408]">
                      {nextInput.pendingUnacked}
                    </span>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {nextInput.pendingUnacked} unacked PLACE_THESE
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
      {next.title ? (
        <div
          className="flex h-5 items-center justify-center overflow-hidden px-3 text-[12px] text-match-ink"
          title={next.detail}
        >
          <span className="min-w-0 truncate">{next.title}</span>
        </div>
      ) : null}
    </header>
  );
}
