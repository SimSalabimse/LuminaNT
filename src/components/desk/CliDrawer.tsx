import { useState } from "react";
import { Loader2, Terminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import { isTauri } from "@/lib/tauri";
import { isExportHost } from "@/lib/hostKind";
import { SettleDesk } from "@/components/ops/SettleDesk";
import { cn } from "@/lib/utils";
import { scrubDebugText } from "@/lib/presentation";

/**
 * Status / validate / last stdout. Board · Ready · Recommend stay off on export.
 */
export function CliDrawer() {
  const open = useAppStore((s) => s.cliDrawerOpen);
  const setOpen = useAppStore((s) => s.setCliDrawerOpen);
  const demo = useAppStore((s) => s.settings.demoMode);
  const commandLog = useAppStore((s) => s.commandLog);
  const snapshot = useDataStore((s) => s.snapshot);
  const runNt = useDataStore((s) => s.runNt);
  const lastCli = useDataStore((s) => s.lastCli);
  const refreshing = useDataStore((s) => s.refreshing);
  const [busy, setBusy] = useState<string | null>(null);

  if (!open) return null;

  const exportHost = isExportHost(snapshot?.host_kind);
  const blocked = demo || !isTauri();

  const run = async (id: string, args: string[]) => {
    if (blocked) return;
    setBusy(id);
    try {
      await runNt(args);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[180] flex items-end justify-center sm:items-center p-3">
      <button
        type="button"
        className="absolute inset-0 bg-background/70"
        aria-label="Close CLI drawer"
        onClick={() => setOpen(false)}
      />
      <div className="relative w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-[10px] border border-white/[0.08] bg-card shadow-glass-lg">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.06]">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Terminal className="h-4 w-4 text-primary" />
            CLI
          </div>
          <button
            type="button"
            className="p-1.5 rounded-[6px] text-muted-foreground hover:bg-white/[0.06]"
            onClick={() => setOpen(false)}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {blocked && (
            <p className="text-xs text-pending">
              Demo / browser — CLI mutators disabled.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={blocked || refreshing || busy != null}
              onClick={() => run("status", ["status"])}
            >
              {busy === "status" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Status
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={blocked || refreshing || busy != null}
              onClick={() => run("validate", ["validate"])}
            >
              {busy === "validate" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Validate
            </Button>
            {exportHost ? null : (
              <span className="text-[11px] text-muted-foreground self-center">
                Engine host — pick commands stay in CLI, not as a day engine.
              </span>
            )}
          </div>

          <div>
            <div className="section-label mb-1.5">Last stdout</div>
            <pre
              className={cn(
                "text-[11px] font-mono whitespace-pre-wrap break-words rounded-[6px] border border-white/[0.06] bg-black/40 p-3 max-h-40 overflow-y-auto",
                lastCli && !lastCli.ok && "border-loss/30 text-loss"
              )}
            >
              {lastCli
                ? scrubDebugText(
                    [lastCli.command, lastCli.stdout, lastCli.stderr]
                      .filter(Boolean)
                      .join("\n")
                  ) || "—"
                : commandLog[0] || "No CLI output yet."}
            </pre>
          </div>

          <div>
            <div className="section-label mb-2">Settle</div>
            <SettleDesk />
          </div>
        </div>
      </div>
    </div>
  );
}
