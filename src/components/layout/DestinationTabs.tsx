import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import {
  WORKSPACES,
  workspaceOfView,
  type WorkspaceId,
} from "@/lib/workspaces";

export function DestinationTabs() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const active = workspaceOfView(view);
  const settingsOn = view === "settings";

  const items = [
    ...WORKSPACES.map((ws) => ({
      id: ws.id,
      label: ws.label,
      key: ws.key,
      on: !settingsOn && active === ws.id,
      click: () => setWorkspace(ws.id as WorkspaceId),
    })),
    {
      id: "settings",
      label: "Settings",
      key: "0",
      on: settingsOn,
      click: () => setView("settings"),
    },
  ];

  return (
    <nav className="nav-capsule overflow-x-auto min-w-0" aria-label="Destinations">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.click}
          className={cn(
            "relative px-3.5 py-1.5 text-[13px] font-medium tracking-tight rounded-full transition-all duration-300 ease-premium shrink-0",
            item.on
              ? "text-primary-foreground bg-primary shadow-[0_8px_24px_-10px_hsl(var(--primary)/0.85)]"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <span className="flex items-center gap-1.5">
            {item.label}
            {item.key && (
              <span
                className={cn(
                  "hidden md:inline text-[10px] font-mono opacity-40",
                  item.on && "opacity-70 text-primary-foreground"
                )}
              >
                {item.key}
              </span>
            )}
          </span>
        </button>
      ))}
    </nav>
  );
}
