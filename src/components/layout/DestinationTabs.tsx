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
    <nav
      className="flex h-full min-w-0 items-stretch overflow-x-auto"
      aria-label="Destinations"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.click}
          data-on={item.on ? "" : undefined}
          className={cn(
            "dest-tab relative flex h-full min-h-9 min-w-[72px] shrink-0 items-center justify-center px-4 text-[15px] font-semibold tracking-[0.08em]",
            item.on
              ? "text-gold-bright"
              : "text-match-ink-muted opacity-[0.82] hover:opacity-100"
          )}
        >
          <span className="flex items-center gap-1.5">
            {item.label}
            {item.key && (
              <span
                className={cn(
                  "hidden font-mono text-[10px] opacity-40 md:inline",
                  item.on && "opacity-70"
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
