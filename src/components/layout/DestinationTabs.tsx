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
      className="h-full w-full min-w-0 overflow-x-auto"
      aria-label="Destinations"
    >
      <div className="flex h-full w-max min-w-full items-stretch justify-center">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.click}
            data-on={item.on ? "" : undefined}
            aria-current={item.on ? "page" : undefined}
            className={cn(
              "dest-tab relative flex h-full min-h-9 min-w-[72px] shrink-0 items-stretch justify-center gap-1.5 px-4 text-[15px] font-semibold tracking-[0.08em]",
              item.on
                ? "text-gold-bright"
                : "text-match-ink-muted opacity-[0.82] hover:opacity-100"
            )}
          >
            <span className="dest-tab-label relative flex h-full items-center">
              {item.label}
            </span>
            {item.key && (
              <span
                className={cn(
                  "hidden items-center font-mono text-[10px] opacity-40 2xl:inline-flex",
                  item.on && "opacity-70"
                )}
              >
                {item.key}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
