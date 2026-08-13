import { motion } from "framer-motion";
import {
  BarChart3,
  BookMarked,
  Dices,
  LayoutDashboard,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { workspaceOfView, type WorkspaceId } from "@/lib/workspaces";
import type { ViewId } from "@/types";
import { BrandMark } from "@/components/layout/BrandMark";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const MAIN: {
  id: WorkspaceId;
  label: string;
  key: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "desk", label: "Home", key: "1", icon: LayoutDashboard },
  { id: "ledger", label: "Book", key: "2", icon: BookMarked },
  { id: "odds", label: "Odds", key: "3", icon: Dices },
  { id: "analyze", label: "Rev", key: "4", icon: BarChart3 },
];

export function AppRail() {
  const view = useAppStore((s) => s.view);
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const setView = useAppStore((s) => s.setView);
  const demo = useAppStore((s) => s.settings.demoMode);
  const settingsOn = view === "settings";
  const activeWs = workspaceOfView(view);

  return (
    <aside
      className="relative z-20 flex h-full w-[80px] shrink-0 flex-col border-r border-[rgba(201,162,39,0.22)] bg-[#05070B]"
      aria-label="Destinations"
    >
      {demo && (
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-[4px] bg-[#C9A227]"
          aria-hidden
        />
      )}
      {demo && (
        <div className="shrink-0 pt-2 text-center text-[11px] font-medium tracking-[0.18em] text-[#C9A227]">
          DEMO
        </div>
      )}

      <div className="flex justify-center px-1 pt-2 pb-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex justify-center">
              <BrandMark compact />
            </div>
          </TooltipTrigger>
          <TooltipContent>LuminaNT</TooltipContent>
        </Tooltip>
      </div>

      <nav className="flex flex-1 flex-col items-stretch gap-1 px-1.5 pt-2 pb-2">
        {MAIN.map((item) => {
          const on = !settingsOn && activeWs === item.id;
          return (
            <RailBtn
              key={item.id}
              label={item.label}
              kbd={item.key}
              icon={item.icon}
              on={on}
              onClick={() => setWorkspace(item.id)}
            />
          );
        })}
        <div className="flex-1 min-h-2" />
        <RailBtn
          label="Set"
          kbd="0"
          icon={Settings}
          on={settingsOn}
          quiet
          onClick={() => setView("settings" as ViewId)}
        />
      </nav>
    </aside>
  );
}

function RailBtn({
  label,
  kbd,
  icon: Icon,
  on,
  quiet,
  onClick,
}: {
  label: string;
  kbd: string;
  icon: typeof LayoutDashboard;
  on: boolean;
  quiet?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-current={on ? "page" : undefined}
          className={cn(
            "relative flex flex-col items-center justify-center gap-0.5 rounded-md py-2 tracking-tight transition-colors",
            quiet ? "text-[10px] font-normal" : "text-[11px] font-medium",
            on
              ? "text-[#1A1408]"
              : quiet
                ? "text-muted-foreground/55 hover:text-muted-foreground"
                : "text-muted-foreground hover:text-foreground"
          )}
        >
          {on && (
            <motion.span
              layoutId="rail-active"
              className="absolute inset-0 rounded-md bg-[#C9A227]"
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            />
          )}
          <Icon
            className={cn("relative z-10", quiet ? "h-3.5 w-3.5" : "h-4 w-4")}
            strokeWidth={on ? 2.2 : quiet ? 1.4 : 1.7}
          />
          <span className="relative z-10 leading-none">{label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {label === "Rev" ? "Review" : label === "Set" ? "Settings" : label}{" "}
        <span className="font-mono opacity-60">{kbd}</span>
      </TooltipContent>
    </Tooltip>
  );
}
