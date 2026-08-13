import {
  FolderOpen,
  Command,
  HelpCircle,
  Loader2,
  RefreshCw,
  Terminal,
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
import { formatSnapshotReasons } from "@/lib/headerStatus";

export function TopBar() {
  const settings = useAppStore((s) => s.settings);
  const setError = useAppStore((s) => s.setError);
  const toggleHelp = useAppStore((s) => s.toggleHelp);
  const toggleCommandPalette = useAppStore((s) => s.toggleCommandPalette);
  const setCliDrawerOpen = useAppStore((s) => s.setCliDrawerOpen);
  const snap = useDataStore((s) => s.snapshot);
  const refreshing = useDataStore((s) => s.refreshing);
  const loading = useDataStore((s) => s.loading);
  const refresh = useDataStore((s) => s.refresh);
  const connectRepo = useDataStore((s) => s.connectRepo);
  const filters = useDataStore((s) => s.filters);
  const clearForensic = useDataStore((s) => s.clearForensic);

  const busy = refreshing || loading;
  const demo = settings.demoMode;
  const forensicActive =
    (filters.betIds?.length || 0) > 0 || (filters.forensicTrail?.length || 0) > 0;
  const reasonsNote = formatSnapshotReasons(snap?.meta.reasons);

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
    <header className="z-20 h-9 shrink-0 overflow-visible border-b border-[#1c2230] bg-[#07090e]">
      <div className="flex h-9 items-center gap-2 px-2">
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

        <div className="ml-auto flex items-center gap-0.5 shrink-0">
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
        </div>
      </div>
    </header>
  );
}
