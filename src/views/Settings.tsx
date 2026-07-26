import { useState } from "react";
import { FolderOpen, Save, Info, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import {
  defaultModelForProvider,
  modelsForProvider,
  resolveAllowedModel,
} from "@/lib/aiModels";
import { isTauri, pickFolder, setPythonCmd } from "@/lib/tauri";
import { ensureNotificationPermission } from "@/lib/osNotify";
import { formatPathDisplay } from "@/lib/paths";
import type { AiProvider } from "@/types";

export function Settings() {
  const settings = useAppStore((s) => s.settings);
  const patchSettings = useAppStore((s) => s.patchSettings);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const connectRepo = useDataStore((s) => s.connectRepo);
  const loadDemo = useDataStore((s) => s.loadDemo);
  const snapshot = useDataStore((s) => s.snapshot);

  const [local, setLocal] = useState(() => ({
    ...settings,
    aiModel: resolveAllowedModel(settings.aiProvider, settings.aiModel),
  }));

  const modelOptions = modelsForProvider(local.aiProvider);
  const selectedModel = resolveAllowedModel(local.aiProvider, local.aiModel);
  // Display-only collapse + middle-truncate; input/store keep full path
  const pathDisplayLabel = local.repoPath
    ? formatPathDisplay(local.repoPath)
    : "";
  const showPathDisplayLabel =
    Boolean(local.repoPath) && pathDisplayLabel !== local.repoPath;

  const save = async () => {
    const toSave = {
      ...local,
      aiModel: resolveAllowedModel(local.aiProvider, local.aiModel),
    };
    patchSettings(toSave);
    if (isTauri() && local.pythonCmd) {
      try {
        await setPythonCmd(local.pythonCmd);
      } catch {
        /* ignore */
      }
    }
    if (local.repoPath && isTauri() && local.repoPath !== settings.repoPath) {
      try {
        await connectRepo(local.repoPath);
      } catch (e) {
        setError(String(e));
        return;
      }
    }
    setToast("Settings saved");
  };

  const browse = async () => {
    if (!isTauri()) {
      setError("Folder picker requires the desktop app.");
      return;
    }
    const path = await pickFolder();
    if (path) setLocal((s) => ({ ...s, repoPath: path, demoMode: false }));
  };

  return (
    <div className="space-y-6 p-1 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Tracker path, Python CLI, file watching, and AI provider
        </p>
      </div>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-primary" />
          Tracker repository
        </h2>
        <div className="space-y-2">
          <Label>Root folder path</Label>
          {showPathDisplayLabel && (
            <p
              className="text-[11px] font-mono text-muted-foreground truncate"
              title={local.repoPath}
            >
              {pathDisplayLabel}
            </p>
          )}
          <div className="flex gap-2 min-w-0">
            <Input
              className="font-mono text-xs min-w-0 truncate"
              value={local.repoPath}
              title={local.repoPath || undefined}
              onChange={(e) =>
                setLocal((s) => ({ ...s, repoPath: e.target.value, demoMode: false }))
              }
              placeholder="C:\Users\...\nt-betting-tracker"
            />
            <Button variant="outline" onClick={browse}>
              Browse
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Must contain <code>config.yaml</code> and <code>data/bets.csv</code> (or{" "}
            <code>nt/</code>).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={async () => {
              if (!local.repoPath) return;
              patchSettings({ ...local, demoMode: false });
              try {
                await connectRepo(local.repoPath);
                setToast("Connected");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Connect now
          </Button>
          <Button size="sm" variant="outline" onClick={() => loadDemo()}>
            Load demo data
          </Button>
        </div>
        {snapshot && (
          <div className="rounded-lg bg-muted/40 border border-border p-3 text-xs font-mono space-y-1">
            <div>valid: {String(snapshot.meta.valid)}</div>
            <div>bets mtime: {snapshot.meta.bets_mtime || "—"}</div>
            <div>git: {snapshot.git.summary}</div>
            {snapshot.meta.reasons?.map((r, i) => (
              <div key={i} className="text-pending">
                {r}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold">Python CLI</h2>
        <div className="space-y-2">
          <Label>Python executable</Label>
          <Input
            className="font-mono text-xs"
            value={local.pythonCmd}
            onChange={(e) => setLocal((s) => ({ ...s, pythonCmd: e.target.value }))}
            placeholder="python or py or full path"
          />
          <div className="text-xs text-muted-foreground flex gap-2 leading-relaxed">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <p>
              On Windows, commands run as{" "}
              <code className="text-foreground/90">{local.pythonCmd || "python"} run_nt.py …</code>
              {" "}(not <code className="text-foreground/90">-m nt</code> — that hits the builtin
              Windows <code className="text-foreground/90">nt</code> module). Install tracker deps
              with <code className="text-foreground/90">pip install -r requirements.txt</code>.
            </p>
          </div>
        </div>
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold">Auto refresh</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Watch data files</Label>
            <p className="text-xs text-muted-foreground">
              Poll fingerprint of bets.csv / state and reload when changed
            </p>
          </div>
          <Switch
            checked={local.autoWatch}
            onCheckedChange={(autoWatch) => setLocal((s) => ({ ...s, autoWatch }))}
          />
        </div>
        <div className="space-y-2">
          <Label>Interval (ms)</Label>
          <Input
            type="number"
            min={2000}
            step={500}
            value={local.watchIntervalMs}
            onChange={(e) =>
              setLocal((s) => ({
                ...s,
                watchIntervalMs: Math.max(2000, Number(e.target.value) || 4000),
              }))
            }
          />
        </div>
      </section>


      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Reasoning · Simple Mode
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Progressive disclosure for engine ReasoningChain SSOT. When on
          (default), Case File and Shortlist show a one-line traffic-light
          verdict first; expand for the full chain. When off, full chain is
          always open.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Simple Mode</Label>
            <p className="text-xs text-muted-foreground">
              One sentence + light → Why / full chain
            </p>
          </div>
          <Switch
            checked={local.simpleMode !== false}
            onCheckedChange={(simpleMode) =>
              setLocal((s) => ({ ...s, simpleMode }))
            }
          />
        </div>
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" />
          OS notifications
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Opt-in short system toasts when the desk may be backgrounded. No bet
          details � only coverage critical / stale risk schema. Off by default;
          silent in demo mode. Uses the browser Notification API (WebView2 /
          desktop webview); grant permission when enabling.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Notify when coverage critical</Label>
            <p className="text-xs text-muted-foreground">
              Once per transition to COV CRITICAL (debounced)
            </p>
          </div>
          <Switch
            checked={local.notifyCoverageCritical === true}
            onCheckedChange={async (notifyCoverageCritical) => {
              setLocal((s) => ({ ...s, notifyCoverageCritical }));
              if (notifyCoverageCritical) {
                await ensureNotificationPermission();
              }
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Notify on stale risk</Label>
            <p className="text-xs text-muted-foreground">
              Once when risk.json looks pre-package / stale schema
            </p>
          </div>
          <Switch
            checked={local.notifyStaleRisk === true}
            onCheckedChange={async (notifyStaleRisk) => {
              setLocal((s) => ({ ...s, notifyStaleRisk }));
              if (notifyStaleRisk) {
                await ensureNotificationPermission();
              }
            }}
          />
        </div>
      </section>
      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold">AI Agent</h2>
        <div className="space-y-2">
          <Label>Provider</Label>
          <Select
            value={local.aiProvider}
            onValueChange={(v) => {
              const aiProvider = v as AiProvider;
              setLocal((s) => ({
                ...s,
                aiProvider,
                aiModel: defaultModelForProvider(aiProvider),
              }));
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="xai">xAI / Grok</SelectItem>
              <SelectItem value="openai">OpenAI</SelectItem>
              <SelectItem value="anthropic">Anthropic</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>API key</Label>
          <Input
            type="password"
            value={local.aiApiKey}
            onChange={(e) => setLocal((s) => ({ ...s, aiApiKey: e.target.value }))}
            placeholder="Stored locally in browser/app storage"
          />
        </div>
        <div className="space-y-2">
          <Label>Model</Label>
          <Select
            value={selectedModel}
            onValueChange={(aiModel) => setLocal((s) => ({ ...s, aiModel }))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modelOptions.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                  <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                    {m.id}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Closed allowlist only (D20) — free-form model IDs are rejected.
          </p>
        </div>
      </section>

      <section className="glass rounded-xl p-5 space-y-2 text-sm text-muted-foreground">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-foreground">About phases & risk</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => useAppStore.getState().setHelpOpen(true)}
          >
            Desk flow help (?)
          </Button>
        </div>
        <p>
          <strong className="text-foreground">Equity</strong> = baseline + sum(settled P/L in{" "}
          <code>data/bets.csv</code>).
        </p>
        <p>
          <strong className="text-foreground">Daily risk cap</strong> = clamp(equity × phase.daily_risk_pct,
          floor, ceil) — recomputed by the Python engine.
        </p>
        <p>
          <strong className="text-foreground">Risk gate</strong> (Can bet) blocks new risk when daily/weekly
          hard stops fire, freeze is active, or remaining room is below the stake floor. Size mode
          (NORMAL / REDUCED / FROZEN) is separate sizing policy from drawdown. LuminaNT displays engine
          state; it does not override rules.
        </p>
        <p>
          High odds (&gt; 2.5) require grade <strong className="text-foreground">A</strong> evidence and
          elevated EV — see tracker README.
        </p>
      </section>

      <Button onClick={save} className="gap-2">
        <Save className="h-4 w-4" />
        Save settings
      </Button>
    </div>
  );
}
