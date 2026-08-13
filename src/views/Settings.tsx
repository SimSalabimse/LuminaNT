import { useEffect, useMemo, useRef, useState } from "react";
import {
  FolderOpen,
  Save,
  Info,
  Bell,
  CheckCircle2,
  Loader2,
  FileCode2,
  FlaskConical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MetricLabel } from "@/components/layout/MetricLabel";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import {
  defaultModelForProvider,
  modelsForProvider,
  resolveAllowedModel,
} from "@/lib/aiModels";
import { testAiConnection } from "@/lib/agent";
import {
  isTauri,
  pickFolder,
  pickFile,
  setPythonCmd,
  getPythonCmd,
  runNtCommand,
  validateRepo,
} from "@/lib/tauri";
import { ensureNotificationPermission } from "@/lib/osNotify";
import { formatPathDisplay } from "@/lib/paths";
import { scrubDebugText } from "@/lib/presentation";
import type { AiProvider, AppSettings } from "@/types";
import { Agent } from "@/views/Agent";

/** Stable fingerprint for dirty detection (local component state only). */
function settingsFingerprint(
  s: Pick<
    AppSettings,
    | "repoPath"
    | "pythonCmd"
    | "autoWatch"
    | "watchIntervalMs"
    | "aiProvider"
    | "aiApiKey"
    | "aiModel"
    | "demoMode"
    | "simpleMode"
    | "notifyCoverageCritical"
    | "notifyStaleRisk"
    | "showTopWorkspaceTabs"
    | "agentEnabled"
  >
): string {
  return JSON.stringify({
    repoPath: s.repoPath || "",
    pythonCmd: s.pythonCmd || "",
    autoWatch: !!s.autoWatch,
    watchIntervalMs: s.watchIntervalMs,
    aiProvider: s.aiProvider,
    aiApiKey: s.aiApiKey || "",
    aiModel: resolveAllowedModel(s.aiProvider, s.aiModel),
    demoMode: !!s.demoMode,
    simpleMode: s.simpleMode !== false,
    notifyCoverageCritical: s.notifyCoverageCritical === true,
    notifyStaleRisk: s.notifyStaleRisk === true,
    showTopWorkspaceTabs: s.showTopWorkspaceTabs === true,
    agentEnabled: s.agentEnabled === true,
  });
}

function formatError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const scrubbed = scrubDebugText(raw || "Something went wrong");
  return scrubbed || "Something went wrong";
}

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
  const [saving, setSaving] = useState(false);
  const [testingPython, setTestingPython] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [pythonStatus, setPythonStatus] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<string | null>(null);
  const [repoValid, setRepoValid] = useState<boolean | null>(null);

  const modelOptions = modelsForProvider(local.aiProvider);
  const selectedModel = resolveAllowedModel(local.aiProvider, local.aiModel);
  // Display-only collapse + middle-truncate; input/store keep full path
  const pathDisplayLabel = local.repoPath
    ? formatPathDisplay(local.repoPath)
    : "";
  const showPathDisplayLabel =
    Boolean(local.repoPath) && pathDisplayLabel !== local.repoPath;

  const isDirty = useMemo(
    () => settingsFingerprint(local) !== settingsFingerprint(settings),
    [local, settings]
  );

  // Keep a ref so unmount / beforeunload see the latest dirty flag
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (isDirtyRef.current) {
        // View unmounted (sidebar/workspace) — draft discarded with local state
        queueMicrotask(() => {
          useAppStore
            .getState()
            .setToast("Left Settings — unsaved changes discarded");
        });
      }
    };
  }, []);

  const intervalMs = local.watchIntervalMs || 4000;
  const intervalSec = (intervalMs / 1000).toFixed(intervalMs % 1000 === 0 ? 0 : 1);

  const reportError = (e: unknown) => {
    setError(formatError(e));
  };

  const save = async () => {
    const toSave = {
      ...local,
      aiModel: resolveAllowedModel(local.aiProvider, local.aiModel),
    };
    setSaving(true);
    try {
      patchSettings(toSave);
      if (isTauri() && local.pythonCmd) {
        try {
          await setPythonCmd(local.pythonCmd);
        } catch {
          /* ignore — path still persisted in settings */
        }
      }
      if (local.repoPath && isTauri() && local.repoPath !== settings.repoPath) {
        try {
          await connectRepo(local.repoPath);
        } catch (e) {
          reportError(e);
          return;
        }
      }
      setToast("Settings saved");
    } finally {
      setSaving(false);
    }
  };

  const browse = async () => {
    if (!isTauri()) {
      setError("Folder picker requires the desktop app.");
      return;
    }
    const path = await pickFolder();
    if (path) {
      setLocal((s) => ({ ...s, repoPath: path, demoMode: false }));
      setRepoValid(null);
      try {
        const ok = await validateRepo(path);
        setRepoValid(ok);
      } catch {
        setRepoValid(null);
      }
    }
  };

  const browsePython = async () => {
    if (!isTauri()) {
      setError("File picker requires the desktop app.");
      return;
    }
    const path = await pickFile({
      title: "Select Python executable",
      filters: [
        { name: "Python", extensions: ["exe", "bat", "cmd"] },
        { name: "All", extensions: ["*"] },
      ],
    });
    if (path) {
      setLocal((s) => ({ ...s, pythonCmd: path }));
      setPythonStatus(null);
    }
  };

  const testPython = async () => {
    const cmd = (local.pythonCmd || "").trim();
    if (!cmd) {
      setPythonStatus("Enter a Python executable first");
      setError("Enter a Python executable first");
      return;
    }
    if (!isTauri()) {
      setPythonStatus("Desktop app required to run Python");
      setToast("Python test requires the desktop app");
      return;
    }
    const root = local.repoPath || settings.repoPath;
    if (!root) {
      // Do not touch runtime python — draft only until Save
      setPythonStatus(
        "Draft only — connect a tracker to probe, then Save to apply"
      );
      setToast("Connect a tracker to verify Python; Save to apply path");
      return;
    }

    setTestingPython(true);
    setPythonStatus(null);
    // Issue 2: stash runtime python and always restore — Test must not leave
    // AppState diverged from persisted settings.pythonCmd until Save.
    let priorCmd = settings.pythonCmd || "python";
    try {
      try {
        priorCmd = (await getPythonCmd()) || priorCmd;
      } catch {
        /* fall back to settings */
      }
      await setPythonCmd(cmd);
      // Spawning the CLI proves the executable exists; exit code may be non-zero.
      const res = await runNtCommand(["status"]);
      if (res.ok) {
        setPythonStatus(`OK · ${cmd} (Save to apply)`);
        setToast(`Python OK · ${cmd} — Save to apply`);
      } else if (
        /not found|no such file|cannot find|is not recognized|failed to run/i.test(
          `${res.stderr} ${res.stdout} ${res.command}`
        )
      ) {
        const msg = scrubDebugText(
          res.stderr || res.stdout || "Python executable failed to run"
        );
        setPythonStatus(msg);
        setError(msg);
      } else {
        // Python launched; CLI returned a non-zero status (tracker/config).
        setPythonStatus(`Runnable · CLI exit ${res.exit_code} (Save to apply)`);
        setToast(`Python runnable · CLI exit ${res.exit_code} — Save to apply`);
      }
    } catch (e) {
      const msg = formatError(e);
      if (/no repo folder/i.test(msg)) {
        setPythonStatus(
          "Draft only — connect a tracker to probe, then Save to apply"
        );
        setToast("Connect a tracker to verify Python; Save to apply path");
      } else {
        setPythonStatus(msg);
        setError(msg);
      }
    } finally {
      // Always restore prior runtime binding (Save is the only apply path)
      try {
        await setPythonCmd(priorCmd);
      } catch {
        /* ignore restore failure */
      }
      setTestingPython(false);
    }
  };

  const testApi = async () => {
    setTestingApi(true);
    setApiStatus(null);
    try {
      const result = await testAiConnection(local.aiProvider, local.aiApiKey);
      setApiStatus(result.message);
      if (result.ok) {
        setToast(result.message);
      } else {
        setError(scrubDebugText(result.message));
      }
    } catch (e) {
      const msg = formatError(e);
      setApiStatus(msg);
      setError(msg);
    } finally {
      setTestingApi(false);
    }
  };

  const connectNow = async () => {
    if (!local.repoPath) return;
    const toConnect = { ...local, demoMode: false as const };
    patchSettings(toConnect);
    setLocal((s) => ({ ...s, demoMode: false }));
    try {
      if (isTauri()) {
        const ok = await validateRepo(local.repoPath);
        setRepoValid(ok);
        if (!ok) {
          setError(
            "Path does not look like a tracker root (need config.yaml and data/bets.csv or nt/)."
          );
          return;
        }
      }
      await connectRepo(local.repoPath);
      setToast("Connected");
    } catch (e) {
      reportError(e);
    }
  };

  return (
    <div className="space-y-6 p-1 max-w-2xl bg-[#07090e]">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Tracker path, Python CLI, file watching, and AI provider
          </p>
        </div>
        {isDirty && (
          <Badge variant="warning" className="shrink-0">
            Unsaved changes
          </Badge>
        )}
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
              onChange={(e) => {
                setLocal((s) => ({
                  ...s,
                  repoPath: e.target.value,
                  demoMode: false,
                }));
                setRepoValid(null);
              }}
              placeholder="C:\Users\...\nt-betting-export"
            />
            <Button variant="outline" onClick={browse}>
              Browse
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Select the <strong>nt-betting-export</strong> root (folder with{" "}
            <code>config.yaml</code>, <code>run_nt.py</code>, and <code>data/</code>
            ).
          </p>
          {repoValid === true && (
            <p className="text-xs text-profit flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Valid tracker root
            </p>
          )}
          {repoValid === false && (
            <p className="text-xs text-loss">
              Not a tracker root — need config.yaml and data/bets.csv (or nt/).
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={connectNow}>
            Connect now
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await loadDemo();
              setLocal((s) => ({ ...s, demoMode: true }));
              setRepoValid(null);
            }}
          >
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
                {scrubDebugText(r)}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <FileCode2 className="h-4 w-4 text-primary" />
          Python CLI
        </h2>
        <div className="space-y-2">
          <Label>Python executable</Label>
          <div className="flex gap-2 min-w-0">
            <Input
              className="font-mono text-xs min-w-0 truncate"
              value={local.pythonCmd}
              title={local.pythonCmd || undefined}
              onChange={(e) => {
                setLocal((s) => ({ ...s, pythonCmd: e.target.value }));
                setPythonStatus(null);
              }}
              placeholder="python or py or full path"
            />
            <Button variant="outline" onClick={browsePython}>
              Browse
            </Button>
            <Button
              variant="secondary"
              onClick={testPython}
              disabled={testingPython}
              className="shrink-0"
            >
              {testingPython ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Test
            </Button>
          </div>
          {pythonStatus && (
            <p
              className={`text-xs ${
                /OK|Runnable/i.test(pythonStatus)
                  ? "text-profit"
                  : "text-muted-foreground"
              }`}
            >
              {pythonStatus}
            </p>
          )}
          <div className="text-xs text-muted-foreground flex gap-2 leading-relaxed">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <p>
              On Windows, commands run as{" "}
              <code className="text-foreground/90">
                {local.pythonCmd || "python"} run_nt.py …
              </code>{" "}
              (not <code className="text-foreground/90">-m nt</code> — that hits
              the builtin Windows <code className="text-foreground/90">nt</code>{" "}
              module). Install tracker deps with{" "}
              <code className="text-foreground/90">
                pip install -r requirements.txt
              </code>
              .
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
            onCheckedChange={(autoWatch) =>
              setLocal((s) => ({ ...s, autoWatch }))
            }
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
          <p className="text-xs text-muted-foreground">
            {intervalMs} ms = {intervalSec} s between polls (minimum 2000 ms)
          </p>
        </div>
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1.5">
          <p className="text-xs font-medium text-foreground">
            Full reprocess of data on disk
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Auto-refresh only reloads when file fingerprints change — it does{" "}
            <strong className="text-foreground/90 font-medium">not</strong>{" "}
            re-run desk-run. Use Refresh or the CLI drawer (status / validate /
            settle). Settings never mutates ledger or risk files.
          </p>
        </div>
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Navigation &amp; Research
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Destinations: Home · Book · Odds · Review · Settings. Agent is a
          Settings toggle only — default off on export.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Enable Research Agent</Label>
            <p className="text-xs text-muted-foreground">
              Optional AI — not a Review peer. Off by default.
            </p>
          </div>
          <Switch
            checked={local.agentEnabled === true}
            onCheckedChange={(agentEnabled) => {
              setLocal((s) => ({ ...s, agentEnabled }));
              patchSettings({ agentEnabled });
            }}
          />
        </div>
        {local.agentEnabled === true && (
          <div className="rounded-[10px] border border-white/[0.08] overflow-hidden">
            <Agent embedded />
          </div>
        )}
      </section>

      <section className="glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Reasoning · Simple Mode
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Progressive disclosure for engine ReasoningChain SSOT. When on
          (default), Case File and Today cards show a one-line traffic-light
          verdict first; expand for the full chain. When off, full chain is
          always open.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <MetricLabel
              label={<Label className="cursor-help">Simple Mode</Label>}
              tooltip="When on (default): Case File and Today cards open with a one-line traffic-light verdict; expand for Why / full ReasoningChain. When off: full chain is always expanded. Display-only — does not change engine output."
            />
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
          details — only coverage critical / stale risk schema. Off by default;
          silent in demo mode. Uses the browser Notification API (WebView2 /
          desktop webview); grant permission when enabling.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <MetricLabel
              label={
                <Label className="cursor-help">
                  Notify when coverage critical
                </Label>
              }
              tooltip="Fires once per transition into COV CRITICAL (debounced). Short OS toast only — no match names, stakes, or bet IDs. Off by default; silent in demo mode."
            />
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
            <MetricLabel
              label={
                <Label className="cursor-help">Notify on stale risk</Label>
              }
              tooltip="Fires once when risk.json looks pre-package / stale schema (fields the desk expects are missing). Short OS toast only. Off by default; silent in demo mode."
            />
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
              setApiStatus(null);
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
          <div className="flex gap-2 min-w-0">
            <Input
              type="password"
              autoComplete="off"
              value={local.aiApiKey}
              onChange={(e) => {
                setLocal((s) => ({ ...s, aiApiKey: e.target.value }));
                setApiStatus(null);
              }}
              placeholder="Stored locally in browser/app storage"
              className="min-w-0"
            />
            <Button
              variant="secondary"
              onClick={testApi}
              disabled={testingApi}
              className="shrink-0"
            >
              {testingApi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Test
            </Button>
          </div>
          {apiStatus && (
            <p
              className={`text-xs ${
                /OK/i.test(apiStatus) ? "text-profit" : "text-muted-foreground"
              }`}
            >
              {scrubDebugText(apiStatus)}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Key is masked and never written to logs. Test pings the provider
            models endpoint only.
          </p>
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

      <section className="glass rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-foreground">
            About phases &amp; risk
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => useAppStore.getState().setHelpOpen(true)}
            >
              Desk flow help (?)
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground"
              onClick={() => {
                // Issue 4: honest Help control (not an external/doc file open)
                useAppStore.getState().setHelpOpen(true);
              }}
            >
              Help · Learn &amp; chain
            </Button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border/60 bg-muted/25 p-3 space-y-1">
            <p className="text-xs font-semibold text-foreground">Equity</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              baseline + sum(settled P/L in <code>data/bets.csv</code>).
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/25 p-3 space-y-1">
            <p className="text-xs font-semibold text-foreground">
              Daily risk cap
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              clamp(equity × phase.daily_risk_pct, floor, ceil) — recomputed by
              the Python engine.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/25 p-3 space-y-1 sm:col-span-2">
            <p className="text-xs font-semibold text-foreground">Risk gate</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground/90 font-medium">Can bet</strong>{" "}
              blocks new risk when daily/weekly hard stops fire, freeze is
              active, or remaining room is below the stake floor. Size mode
              (NORMAL / REDUCED / FROZEN) is separate sizing policy from
              drawdown. LuminaNT displays engine state; it does not override
              rules.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/25 p-3 space-y-1 sm:col-span-2">
            <p className="text-xs font-semibold text-foreground">High odds</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Odds &gt; 2.5 require grade{" "}
              <strong className="text-foreground">A</strong> evidence and
              elevated EV — see tracker README and{" "}
              <code className="text-[10px]">
                docs/PROFESSIONAL_STANDARDS_CHECKLIST.md
              </code>
              .
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 pb-2">
        <Button
          onClick={save}
          className="gap-2"
          disabled={saving || !isDirty}
          variant={isDirty ? "default" : "secondary"}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save settings
        </Button>
        {isDirty ? (
          <span className="text-xs text-pending">Unsaved changes</span>
        ) : (
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-profit" />
            All changes saved
          </span>
        )}
      </div>
    </div>
  );
}
