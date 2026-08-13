import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TopBar } from "@/components/layout/TopBar";
import { AppRail } from "@/components/layout/AppRail";
import { Onboarding } from "@/components/layout/Onboarding";
import { HelpOverlay } from "@/components/layout/HelpOverlay";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { CliDrawer } from "@/components/desk/CliDrawer";
import { Dashboard } from "@/views/Dashboard";
import { Review } from "@/views/Review";
import { BetsExplorer } from "@/views/BetsExplorer";
import { Odds } from "@/views/Odds";
import { Settings } from "@/views/Settings";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import { isTauri } from "@/lib/tauri";
import { attachGlobalKeyboard } from "@/lib/keyboard";
import { useOsNotifications } from "@/hooks/use-os-notifications";
import { scrubDebugText } from "@/lib/presentation";
import { isReviewView } from "@/lib/workspaces";
import { cn } from "@/lib/utils";
import { appliedGoldIntensity, normalizeGoldTheme } from "@/lib/goldTheme";
import { palette } from "@/lib/palette";
import { GoldParticleLayer } from "@/components/gold/GoldParticleLayer";
import { X, Loader2 } from "lucide-react";

function ToastHost() {
  const toast = useAppStore((s) => s.toast);
  const setToast = useAppStore((s) => s.setToast);
  const lastError = useAppStore((s) => s.lastError);
  const setError = useAppStore((s) => s.setError);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast, setToast]);

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-auto glass-strong rounded-[10px] px-4 py-3 text-sm border-primary/30"
          >
            {toast}
          </motion.div>
        )}
        {lastError && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-auto glass-strong rounded-[10px] px-4 py-3 text-sm border-loss/40 text-loss flex gap-2"
          >
            <span className="flex-1 break-words">
              {scrubDebugText(lastError)}
            </span>
            <button type="button" onClick={() => setError(null)} className="shrink-0">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ViewRouter() {
  const view = useAppStore((s) => s.view);
  if (view === "dashboard") return <Dashboard />;
  if (view === "bets") return <BetsExplorer />;
  if (view === "odds") return <Odds />;
  if (isReviewView(view)) return <Review />;
  if (view === "settings") return <Settings />;
  return <Dashboard />;
}

export default function App() {
  const snapshot = useDataStore((s) => s.snapshot);
  const connectRepo = useDataStore((s) => s.connectRepo);
  const checkFingerprint = useDataStore((s) => s.checkFingerprint);
  const settings = useAppStore((s) => s.settings);
  const view = useAppStore((s) => s.view);
  const loading = useDataStore((s) => s.loading);

  useOsNotifications();

  useEffect(() => {
    const theme = normalizeGoldTheme(settings.goldTheme);
    const applied = appliedGoldIntensity(settings.goldIntensity, theme);
    const root = document.documentElement;
    root.dataset.goldTheme = theme;
    root.style.setProperty("--gold-intensity", String(applied / 100));
    if (theme === "spectrum") {
      root.style.setProperty("--accent-secondary", palette.indigo);
    } else {
      root.style.removeProperty("--accent-secondary");
    }
  }, [settings.goldTheme, settings.goldIntensity]);

  useEffect(() => {
    if (!isTauri()) return;
    if (snapshot) return;
    if (settings.demoMode) {
      useDataStore.getState().loadDemo();
      return;
    }
    if (settings.repoPath) {
      connectRepo(settings.repoPath).catch(() => {
        /* onboarding will show */
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!settings.autoWatch || !snapshot || settings.demoMode || !isTauri()) return;
    const id = window.setInterval(() => {
      checkFingerprint().catch(() => undefined);
    }, settings.watchIntervalMs || 4000);
    return () => clearInterval(id);
  }, [
    settings.autoWatch,
    settings.watchIntervalMs,
    settings.demoMode,
    snapshot,
    checkFingerprint,
  ]);

  useEffect(() => attachGlobalKeyboard(), []);

  if (!snapshot) {
    return (
      <div className="h-full w-full min-h-screen bg-background relative">
        <GoldParticleLayer />
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 text-sm text-muted-foreground relative z-10">
            <div className="h-12 w-12 rounded-[10px] brand-orb flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-slate-950" />
            </div>
            <span className="tracking-wide">Loading desk…</span>
          </div>
        ) : (
          <div className="relative z-10 h-full">
            <Onboarding />
          </div>
        )}
        <ToastHost />
        <HelpOverlay />
        <CommandPalette />
      </div>
    );
  }

  const fullBleed =
    view === "bets" ||
    view === "odds" ||
    view === "dashboard" ||
    view === "settings" ||
    isReviewView(view);

  return (
    <div className="h-full w-full min-h-screen flex overflow-hidden bg-[#07090e] relative">
      <GoldParticleLayer />
      <AppRail />
      <div className="relative z-10 flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <TopBar />
        <main
          className={cn(
            "flex-1 min-h-0",
            fullBleed ? "overflow-hidden" : "overflow-y-auto"
          )}
        >
          <div
            className={cn(
              fullBleed ? "h-full min-h-0 p-2 flex flex-col" : "p-4"
            )}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={isReviewView(view) ? "review" : view}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={cn("min-h-0", fullBleed && "flex-1 flex flex-col h-full")}
              >
                <ViewRouter />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
      <ToastHost />
      <HelpOverlay />
      <CommandPalette />
      <CliDrawer />
    </div>
  );
}
