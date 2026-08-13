import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FolderOpen,
  Save,
  Info,
  Bell,
  CheckCircle2,
  Loader2,
  FileCode2,
  FlaskConical,
  Palette,
  Wallet,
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
import { GoldCard } from "@/components/gold/GoldCard";
import { BankrollOrb } from "@/components/gold/BankrollOrb";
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
import { deriveRiskStatus } from "@/lib/riskStatus";
import {
  appliedGoldIntensity,
  GOLD_INTENSITY_DEFAULT,
  normalizeGoldTheme,
  OBSIDIAN_INTENSITY_CAP,
} from "@/lib/goldTheme";
import { cn, formatNokPlain } from "@/lib/utils";
import type { AiProvider, AppSettings, GoldTheme } from "@/types";
import { Agent } from "@/views/Agent";

type SettingsSection =
  | "general"
  | "bankroll"
  | "notifications"
  | "appearance"
  | "ai"
  | "system";

const SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: "general", label: "General" },
  { id: "bankroll", label: "Bankroll & risk" },
  { id: "notifications", label: "Notifications" },
  { id: "appearance", label: "Appearance" },
  { id: "ai", label: "AI" },
  { id: "system", label: "System" },
];

const THEMES: { id: GoldTheme; label: string; hint: string }[] = [
  { id: "imperial", label: "Gold Imperial", hint: "Default gold desk" },
  {
    id: "obsidian",
    label: "Obsidian",
    hint: `Visual cap ${OBSIDIAN_INTENSITY_CAP} — stored value unchanged`,
  },
  { id: "spectrum", label: "Night Spectrum", hint: "Gold + indigo" },
];

function clampGoldIntensity(n: number | undefined): number {
  const v = Number(n);
  return Number.isFinite(v)
    ? Math.max(0, Math.min(100, v))
    : GOLD_INTENSITY_DEFAULT;
}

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
    | "goldTheme"
    | "goldIntensity"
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
    goldTheme: normalizeGoldTheme(s.goldTheme),
    goldIntensity: clampGoldIntensity(s.goldIntensity),
  });
}

function formatError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const scrubbed = scrubDebugText(raw || "Something went wrong");
  return scrubbed || "Something went wrong";
}

function SettingsCard({
  title,
  icon,
  className,
  children,
}: {
  title: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <GoldCard className={cn("space-y-4 p-5", className)}>
      <h2 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
        {icon}
        {title}
      </h2>
      {children}
    </GoldCard>
  );
}

function Readout({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold/70">
        {label}
      </div>
      <div
        className={cn(
          "mt-1 text-[13px] text-foreground",
          mono && "font-mono tabular-nums"
        )}
      >
        {value}
      </div>
    </div>
  );
}

export function Settings() {
  const settings = useAppStore((s) => s.settings);
  const patchSettings = useAppStore((s) => s.patchSettings);
  const setToast = useAppStore((s) => s.setToast);
  const setError = useAppStore((s) => s.setError);
  const connectRepo = useDataStore((s) => s.connectRepo);
  const loadDemo = useDataStore((s) => s.loadDemo);
  const snapshot = useDataStore((s) => s.snapshot);

  const [section, setSection] = useState<SettingsSection>("general");
  const [local, setLocal] = useState(() => ({
    ...settings,
    aiModel: resolveAllowedModel(settings.aiProvider, settings.aiModel),
    goldTheme: normalizeGoldTheme(settings.goldTheme),
    goldIntensity: clampGoldIntensity(settings.goldIntensity),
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

  const status = useMemo(
    () => deriveRiskStatus(snapshot?.risk, snapshot?.bankroll, snapshot?.phase),
    [snapshot]
  );

  const previewIntensity = appliedGoldIntensity(
    local.goldIntensity,
    local.goldTheme
  );
  const storedIntensity = clampGoldIntensity(local.goldIntensity);
  const obsidianCapped =
    normalizeGoldTheme(local.goldTheme) === "obsidian" &&
    storedIntensity > previewIntensity;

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
      goldTheme: normalizeGoldTheme(local.goldTheme),
      goldIntensity: clampGoldIntensity(local.goldIntensity),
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
    <div className="flex h-full min-h-0 flex-col bg-[#07090e]">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-[rgba(201,162,39,0.16)] bg-[#05070B] px-2 py-2 lg:w-[200px] lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
          aria-label="Settings sections"
        >
          {SECTIONS.map((item) => {
            const on = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-2 text-left text-[12px] font-medium transition-colors duration-200",
                  on
                    ? "bg-[#C9A227] text-[#1A1408]"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
              {SECTIONS.find((s) => s.id === section)?.label}
            </div>
            {isDirty && (
              <Badge variant="warning" className="shrink-0">
                Unsaved changes
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {section === "general" && (
              <>
                <SettingsCard
                  title="Tracker repository"
                  icon={<FolderOpen className="h-3.5 w-3.5" />}
                >
                  <div className="space-y-2">
                    <Label>Root folder path</Label>
                    {showPathDisplayLabel && (
                      <p
                        className="truncate font-mono text-[11px] text-muted-foreground"
                        title={local.repoPath}
                      >
                        {pathDisplayLabel}
                      </p>
                    )}
                    <div className="flex min-w-0 gap-2">
                      <Input
                        className="min-w-0 truncate font-mono text-xs"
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
                      Select the <strong>nt-betting-export</strong> root (folder
                      with <code>config.yaml</code>, <code>run_nt.py</code>, and{" "}
                      <code>data/</code>).
                    </p>
                    {repoValid === true && (
                      <p className="flex items-center gap-1.5 text-xs text-profit">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Valid tracker root
                      </p>
                    )}
                    {repoValid === false && (
                      <p className="text-xs text-loss">
                        Not a tracker root — need config.yaml and data/bets.csv
                        (or nt/).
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
                    <div className="space-y-1 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3 font-mono text-xs">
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
                </SettingsCard>

                <SettingsCard
                  title="Python CLI"
                  icon={<FileCode2 className="h-3.5 w-3.5" />}
                >
                  <div className="space-y-2">
                    <Label>Python executable</Label>
                    <div className="flex min-w-0 gap-2">
                      <Input
                        className="min-w-0 truncate font-mono text-xs"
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
                    <div className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <p>
                        On Windows, commands run as{" "}
                        <code className="text-foreground/90">
                          {local.pythonCmd || "python"} run_nt.py …
                        </code>{" "}
                        (not <code className="text-foreground/90">-m nt</code>{" "}
                        — that hits the builtin Windows{" "}
                        <code className="text-foreground/90">nt</code> module).
                        Install tracker deps with{" "}
                        <code className="text-foreground/90">
                          pip install -r requirements.txt
                        </code>
                        .
                      </p>
                    </div>
                  </div>
                </SettingsCard>
              </>
            )}

            {section === "bankroll" && (
              <SettingsCard
                title="Bankroll & risk"
                icon={<Wallet className="h-3.5 w-3.5" />}
                className="xl:col-span-2"
              >
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Engine writes <code>bankroll.json</code> /{" "}
                  <code>risk.json</code>. LuminaNT does not edit them.
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Readout
                    label="Equity"
                    value={`${formatNokPlain(status.equity)} NOK`}
                    mono
                  />
                  <Readout
                    label="Open risk"
                    value={`${formatNokPlain(status.openRisk)} NOK`}
                    mono
                  />
                  <Readout
                    label="Remaining"
                    value={`${formatNokPlain(status.remaining)} NOK`}
                    mono
                  />
                  <Readout
                    label="Liquid"
                    value={`${formatNokPlain(status.liquid)} NOK`}
                    mono
                  />
                  <Readout
                    label="Unit"
                    value={`${formatNokPlain(status.unit)} NOK`}
                    mono
                  />
                  <Readout label="Phase" value={status.phaseId || "—"} />
                  <Readout
                    label="Can bet"
                    value={status.canBet ? "YES" : "NO"}
                  />
                  <Readout label="Size mode" value={status.sizeMode} />
                </div>
              </SettingsCard>
            )}

            {section === "notifications" && (
              <SettingsCard
                title="OS notifications"
                icon={<Bell className="h-3.5 w-3.5" />}
                className="xl:col-span-2"
              >
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Opt-in short system toasts when the desk may be backgrounded.
                  No bet details — only coverage critical / stale risk schema.
                  Off by default; silent in demo mode. Uses the browser
                  Notification API (WebView2 / desktop webview); grant
                  permission when enabling.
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
              </SettingsCard>
            )}

            {section === "appearance" && (
              <SettingsCard
                title="Appearance"
                icon={<Palette className="h-3.5 w-3.5" />}
                className="xl:col-span-2"
              >
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-4">
                    <div className="space-y-2">
                      <Label>Theme</Label>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {THEMES.map((theme) => {
                          const on =
                            normalizeGoldTheme(local.goldTheme) === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() =>
                                setLocal((s) => ({
                                  ...s,
                                  goldTheme: theme.id,
                                }))
                              }
                              className={cn(
                                "rounded-[8px] border px-3 py-2.5 text-left transition-colors duration-200",
                                on
                                  ? theme.id === "spectrum"
                                    ? "border-[#8B95FF]/55 bg-[#8B95FF]/10"
                                    : "border-[#C9A227] bg-[#C9A227]/12"
                                  : "border-[rgba(201,162,39,0.16)] bg-[#10141C] hover:border-[rgba(201,162,39,0.34)]"
                              )}
                            >
                              <div className="text-[13px] font-medium text-foreground">
                                {theme.label}
                              </div>
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {theme.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <Label htmlFor="gold-intensity">Gold intensity</Label>
                        <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                          {storedIntensity}
                          {obsidianCapped
                            ? ` · applied ${previewIntensity}`
                            : ""}
                        </span>
                      </div>
                      <input
                        id="gold-intensity"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={storedIntensity}
                        onChange={(e) =>
                          setLocal((s) => ({
                            ...s,
                            goldIntensity: clampGoldIntensity(
                              Number(e.target.value)
                            ),
                          }))
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#1c2230] accent-[#C9A227]"
                      />
                      {obsidianCapped && (
                        <p className="text-xs text-muted-foreground">
                          Obsidian visual cap {OBSIDIAN_INTENSITY_CAP} — stored
                          value unchanged.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-center">
                    <BankrollOrb
                      equity={status.equity}
                      todayPl={status.todayPl}
                      intensity={previewIntensity}
                      size={160}
                    />
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Live preview · snapshot equity
                    </p>
                  </div>
                </div>
              </SettingsCard>
            )}

            {section === "ai" && (
              <>
                <SettingsCard title="AI Agent" className="xl:col-span-2">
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
                    <div className="flex min-w-0 gap-2">
                      <Input
                        type="password"
                        autoComplete="off"
                        value={local.aiApiKey}
                        onChange={(e) => {
                          setLocal((s) => ({
                            ...s,
                            aiApiKey: e.target.value,
                          }));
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
                          /OK/i.test(apiStatus)
                            ? "text-profit"
                            : "text-muted-foreground"
                        }`}
                      >
                        {scrubDebugText(apiStatus)}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Key is masked and never written to logs. Test pings the
                      provider models endpoint only.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Model</Label>
                    <Select
                      value={selectedModel}
                      onValueChange={(aiModel) =>
                        setLocal((s) => ({ ...s, aiModel }))
                      }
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
                      Closed allowlist only (D20) — free-form model IDs are
                      rejected.
                    </p>
                  </div>
                </SettingsCard>

                <SettingsCard
                  title="Research Agent"
                  icon={<Info className="h-3.5 w-3.5" />}
                  className="xl:col-span-2"
                >
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Destinations: Home · Book · Odds · Review · Settings. Agent
                    is a Settings toggle only — default off on export.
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
                    <div className="overflow-hidden rounded-[10px] border border-[rgba(201,162,39,0.16)]">
                      <Agent embedded />
                    </div>
                  )}
                </SettingsCard>
              </>
            )}

            {section === "system" && (
              <>
                <SettingsCard title="Auto refresh">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label>Watch data files</Label>
                      <p className="text-xs text-muted-foreground">
                        Poll fingerprint of bets.csv / state and reload when
                        changed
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
                          watchIntervalMs: Math.max(
                            2000,
                            Number(e.target.value) || 4000
                          ),
                        }))
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      {intervalMs} ms = {intervalSec} s between polls (minimum
                      2000 ms)
                    </p>
                  </div>
                  <div className="space-y-1.5 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3">
                    <p className="text-xs font-medium text-foreground">
                      Full reprocess of data on disk
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Auto-refresh only reloads when file fingerprints change —
                      it does{" "}
                      <strong className="font-medium text-foreground/90">
                        not
                      </strong>{" "}
                      re-run desk-run. Use Refresh or the CLI drawer (status /
                      validate / settle). Settings never mutates ledger or risk
                      files.
                    </p>
                  </div>
                </SettingsCard>

                <SettingsCard
                  title="Reasoning · Simple Mode"
                  icon={<Info className="h-3.5 w-3.5" />}
                >
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Progressive disclosure for engine ReasoningChain SSOT. When
                    on (default), Case File and Today cards show a one-line
                    traffic-light verdict first; expand for the full chain. When
                    off, full chain is always open.
                  </p>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <MetricLabel
                        label={
                          <Label className="cursor-help">Simple Mode</Label>
                        }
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
                </SettingsCard>

                <SettingsCard
                  title="About phases & risk"
                  className="xl:col-span-2"
                >
                  <div className="flex flex-wrap items-center justify-end gap-2">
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
                        useAppStore.getState().setHelpOpen(true);
                      }}
                    >
                      Help · Learn &amp; chain
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3">
                      <p className="text-xs font-semibold text-foreground">
                        Equity
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        baseline + sum(settled P/L in{" "}
                        <code>data/bets.csv</code>).
                      </p>
                    </div>
                    <div className="space-y-1 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3">
                      <p className="text-xs font-semibold text-foreground">
                        Daily risk cap
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        clamp(equity × phase.daily_risk_pct, floor, ceil) —
                        recomputed by the Python engine.
                      </p>
                    </div>
                    <div className="space-y-1 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3 sm:col-span-2">
                      <p className="text-xs font-semibold text-foreground">
                        Risk gate
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        <strong className="font-medium text-foreground/90">
                          Can bet
                        </strong>{" "}
                        blocks new risk when daily/weekly hard stops fire,
                        freeze is active, or remaining room is below the stake
                        floor. Size mode (NORMAL / REDUCED / FROZEN) is separate
                        sizing policy from drawdown. LuminaNT displays engine
                        state; it does not override rules.
                      </p>
                    </div>
                    <div className="space-y-1 rounded-[8px] border border-[rgba(201,162,39,0.16)] bg-[#10141C] p-3 sm:col-span-2">
                      <p className="text-xs font-semibold text-foreground">
                        High odds
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Odds &gt; 2.5 require grade{" "}
                        <strong className="text-foreground">A</strong> evidence
                        and elevated EV — see tracker README and{" "}
                        <code className="text-[10px]">
                          docs/PROFESSIONAL_STANDARDS_CHECKLIST.md
                        </code>
                        .
                      </p>
                    </div>
                  </div>
                </SettingsCard>
              </>
            )}
          </div>
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-[rgba(201,162,39,0.16)] bg-[#05070B] px-4 py-3">
        <Button
          onClick={save}
          className="gap-2"
          disabled={saving || !isDirty}
          variant={isDirty ? "gold" : "secondary"}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save settings
        </Button>
        {isDirty ? (
          <Badge variant="warning">Unsaved changes</Badge>
        ) : (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-profit" />
            All changes saved
          </span>
        )}
      </footer>
    </div>
  );
}
