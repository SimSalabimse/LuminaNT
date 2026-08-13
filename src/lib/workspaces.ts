/**
 * Day-shell destinations — five places, one nav.
 */
import type { ViewId } from "@/types";

export type WorkspaceId =
  | "desk"
  | "analyze"
  | "ledger"
  | "odds"
  | "ops"
  | "research"
  | "system";

export type FilterScope = "full" | "filtered";

export type WorkspaceDef = {
  id: WorkspaceId;
  label: string;
  blurb: string;
  defaultView: ViewId;
  views: ViewId[];
  key?: string;
};

export const WORKSPACES: WorkspaceDef[] = [
  {
    id: "desk",
    label: "Today",
    blurb: "Desk-run pulse · place-ack",
    defaultView: "dashboard",
    views: ["dashboard"],
    key: "1",
  },
  {
    id: "ledger",
    label: "Book",
    blurb: "Ledger · case files",
    defaultView: "bets",
    views: ["bets"],
    key: "2",
  },
  {
    id: "odds",
    label: "Odds",
    blurb: "This-run collection",
    defaultView: "odds",
    views: ["odds"],
    key: "3",
  },
  {
    id: "analyze",
    label: "Review",
    blurb: "Performance · families · learnings",
    defaultView: "performance",
    views: [
      "performance",
      "families",
      "calibration",
      "learnings",
      "evidence",
      "simulator",
    ],
    key: "4",
  },
];

export const SYSTEM_VIEWS: ViewId[] = ["settings"];

export const REVIEW_VIEWS: ViewId[] = [
  "performance",
  "families",
  "calibration",
  "learnings",
  "evidence",
  "simulator",
];

export const VIEW_META: Record<
  ViewId,
  { label: string; blurb: string; workspace: WorkspaceId }
> = {
  dashboard: { label: "Today", blurb: "Desk-run pulse · place-ack", workspace: "desk" },
  performance: {
    label: "Performance",
    blurb: "Charts · forensic drill",
    workspace: "analyze",
  },
  simulator: {
    label: "Sim",
    blurb: "Portfolio MC · match sim",
    workspace: "analyze",
  },
  calibration: {
    label: "Calibration",
    blurb: "p_model reliability",
    workspace: "analyze",
  },
  families: {
    label: "Families",
    blurb: "Family · sport · explore P/L",
    workspace: "analyze",
  },
  bets: { label: "Book", blurb: "Ledger · case files", workspace: "ledger" },
  odds: {
    label: "Odds",
    blurb: "This-run NT Oddsen collection",
    workspace: "odds",
  },
  workflow: { label: "Today", blurb: "CLI drawer", workspace: "desk" },
  plans: { label: "Today", blurb: "Bankroll rules", workspace: "desk" },
  capital: {
    label: "Today",
    blurb: "Bankroll · rooms",
    workspace: "desk",
  },
  shortlist: {
    label: "Today",
    blurb: "PLACE_THESE",
    workspace: "desk",
  },
  learnings: {
    label: "Learnings",
    blurb: "Multipliers · lessons",
    workspace: "analyze",
  },
  evidence: { label: "Evidence", blurb: "Research packs", workspace: "analyze" },
  agent: { label: "Settings", blurb: "AI analysis", workspace: "system" },
  settings: { label: "Settings", blurb: "Repo · preferences", workspace: "system" },
};

export function workspaceOfView(view: ViewId): WorkspaceId {
  return VIEW_META[view]?.workspace ?? "desk";
}

export function workspaceDef(id: WorkspaceId): WorkspaceDef | undefined {
  return WORKSPACES.find((w) => w.id === id);
}

export function defaultViewForWorkspace(id: WorkspaceId): ViewId {
  if (id === "system") return "settings";
  if (id === "ops" || id === "research") return "dashboard";
  return workspaceDef(id)?.defaultView ?? "dashboard";
}

export function isReviewView(view: ViewId): boolean {
  return REVIEW_VIEWS.includes(view);
}

/** Persist / keyboard: map retired destinations onto the day shell. */
export function normalizeDestinationView(view: ViewId): ViewId {
  if (view === "workflow" || view === "capital" || view === "plans" || view === "shortlist") {
    return "dashboard";
  }
  if (view === "agent") return "settings";
  return view;
}
