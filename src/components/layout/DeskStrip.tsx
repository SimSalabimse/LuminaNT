import { RefreshCw, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import { formatNokPlain, cn } from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import {
  deriveRiskStatus,
  hybridPhaseChip,
} from "@/lib/riskStatus";
import { isEngineHost, normalizeHostKind } from "@/lib/hostKind";

/**
 * Persistent strip — Equity · Liquid · Open risk · Remaining · Phase · Can bet
 * Engine-only chrome (regime / explore / MODE / EV) hidden on export.
 */
export function DeskStrip() {
  const snapshot = useDataStore((s) => s.snapshot);
  const refresh = useDataStore((s) => s.refresh);
  const refreshing = useDataStore((s) => s.refreshing);
  const setToast = useAppStore((s) => s.setToast);
  const demo = useAppStore((s) => s.settings.demoMode);

  if (!snapshot) return null;

  const host = normalizeHostKind(snapshot.host_kind);
  const engine = isEngineHost(host);
  const status = deriveRiskStatus(snapshot.risk, snapshot.bankroll, snapshot.phase);
  const phaseChip = hybridPhaseChip(snapshot.risk, snapshot.phase);
  const freezeSet =
    status.freezeManual ||
    status.sizeMode === "FROZEN" ||
    status.gate === "FROZEN";
  const showUnfreeze = freezeSet && status.v2;
  const showStaleBanner = status.staleRiskSchema && !demo && isTauri() && engine;

  const onRefresh = () => refresh({ runNtRefresh: !demo && isTauri() });

  const onUnfreeze = async () => {
    if (!isTauri() || demo) {
      setToast("Unfreeze requires live desktop session");
      return;
    }
    if (
      !window.confirm(
        "Clear capital freeze?\n\nOnly after reviewing DD / stop reasons."
      )
    )
      return;
    try {
      const { runNtCommand } = await import("@/lib/tauri");
      const res = await runNtCommand([
        "capital",
        "unfreeze",
        "--confirm",
        "--actor",
        "lumina",
        "--reason",
        "app_manual_unfreeze",
      ]);
      if (res?.ok === false || (typeof res?.exit_code === "number" && res.exit_code !== 0)) {
        setToast("Unfreeze failed — see CLI drawer");
      } else {
        setToast("Unfreeze applied");
        refresh({ runNtRefresh: true });
      }
    } catch (e) {
      setToast(`Unfreeze error: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="shrink-0 border-b chrome-bar relative z-10">
      {demo && (
        <div
          role="status"
          className="px-4 py-1.5 text-center text-[12px] font-semibold tracking-wide border-b bg-pending/12 border-pending/30 text-pending"
        >
          DEMO — not live money · mutators disabled
        </div>
      )}

      {showStaleBanner && (
        <div className="px-4 py-1.5 text-center text-[12px] font-semibold tracking-wide border-b bg-amber-500/15 border-amber-500/30 text-amber-100 flex flex-wrap items-center justify-center gap-2">
          <span>STALE RISK — refresh engine before betting.</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1.5"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      )}

      <div className="px-5 py-3.5 flex flex-wrap items-end gap-x-7 gap-y-3">
        <PrimaryMetric
          label="Equity"
          value={formatNokPlain(status.equity)}
          title="Engine bankroll equity"
        />
        <Divider />
        <PrimaryMetric
          label="Liquid"
          value={formatNokPlain(status.liquid)}
          title={status.v2 ? "Riskable liquid" : "Equity − open risk"}
        />
        <Divider />
        <PrimaryMetric
          label="Open risk"
          value={formatNokPlain(status.openRisk)}
          tone="pending"
        />
        <Divider />
        <PrimaryMetric
          label="Remaining"
          value={formatNokPlain(status.remaining)}
        />
        <Divider />
        <div
          className="flex flex-col gap-0.5 min-w-0"
          title={phaseChip.detail}
        >
          <span className="section-label">Phase</span>
          <span className="font-display text-[1.65rem] leading-none pt-0.5">
            {phaseChip.phaseId}
          </span>
        </div>

        <div className="flex-1 min-w-[8px]" />

        <div
          className={cn(
            "inline-flex items-center rounded-full border px-4 py-2 min-h-[40px]",
            status.canBet
              ? "border-primary/35 bg-primary text-primary-foreground shadow-[0_10px_28px_-12px_hsl(var(--primary)/0.9)]"
              : "border-loss/40 bg-loss/15"
          )}
          title={status.reason}
        >
          <span
            className={cn(
              "text-[10px] uppercase tracking-[0.18em] font-semibold mr-2",
              status.canBet ? "text-primary-foreground/70" : "text-muted-foreground"
            )}
          >
            Can bet
          </span>
          <span
            className={cn(
              "text-sm font-semibold tracking-wide",
              status.canBet ? "text-primary-foreground" : "text-loss"
            )}
          >
            {status.canBet ? "YES" : "NO"}
          </span>
        </div>

        {showUnfreeze && (
          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-2 border-amber-500/55 text-amber-50 bg-amber-500/15 hover:bg-amber-500/25"
            onClick={onUnfreeze}
          >
            <Unlock className="h-3.5 w-3.5" />
            Unfreeze
          </Button>
        )}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="hidden sm:block h-6 w-px bg-white/[0.08] shrink-0" />;
}

function PrimaryMetric({
  label,
  value,
  tone,
  title,
}: {
  label: string;
  value: string;
  tone?: "profit" | "loss" | "pending";
  title?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0" title={title}>
      <span className="section-label">{label}</span>
      <span
        className={cn(
          "font-display tabular-nums leading-none text-[1.85rem]",
          tone === "profit" && "text-profit",
          tone === "loss" && "text-loss",
          tone === "pending" && "text-pending",
          !tone && "text-foreground"
        )}
      >
        {value}
      </span>
    </div>
  );
}
