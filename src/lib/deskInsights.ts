import type { TrackerSnapshot } from "@/types";
import { normalizeDeskRunEvents, stageLabel } from "./deskRunEvents";
import type { ShortlistCard } from "./capital";

export type DeskInsight = {
  id: string;
  kicker: string;
  title: string;
  body: string;
  artName?: string;
  sport?: string;
};

function lessonText(row: unknown): string {
  if (typeof row === "string") return row.trim();
  if (row && typeof row === "object") {
    const o = row as { text?: string; message?: string };
    return String(o.text || o.message || "").trim();
  }
  return "";
}

function homeFromMatch(match: string): string {
  const parts = (match || "").split(/\s+vs\s+|\s+[–—-]\s+/i);
  return (parts[0] || match || "").trim();
}

/** Desk-run + learning + PLACE_THESE — no invented market tape. */
export function buildDeskInsights(
  snapshot: TrackerSnapshot | null | undefined,
  placeCards: ShortlistCard[]
): DeskInsight[] {
  const out: DeskInsight[] = [];

  const events = normalizeDeskRunEvents(snapshot?.desk_run_events);
  for (const ev of events.slice(-6).reverse()) {
    const detail = ev.detail || {};
    const bits = Object.entries(detail)
      .slice(0, 3)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(" · ");
    out.push({
      id: `run-${ev.run_id}-${ev.stage}-${ev.ts}`,
      kicker: "DESK-RUN",
      title: `${stageLabel(ev.stage)} · ${ev.status}`,
      body: bits || ev.ts || "stage closed",
    });
  }

  const lessons = snapshot?.learning?.lessons;
  if (Array.isArray(lessons)) {
    for (const row of lessons.slice(0, 4)) {
      const text = lessonText(row);
      if (!text) continue;
      out.push({
        id: `lesson-${text.slice(0, 40)}`,
        kicker: "LEARNING",
        title: text.slice(0, 72),
        body: text.length > 72 ? text.slice(72, 180) : "from learning.json",
      });
    }
  }

  for (const c of placeCards.slice(0, 4)) {
    const ev =
      c.ev != null && Number.isFinite(c.ev)
        ? `EV ${(c.ev * 100).toFixed(1)}%`
        : "no EV on card";
    out.push({
      id: `place-${c.betId || c.id}`,
      kicker: "PLACE_THESE",
      title: `${c.match} · ${c.selection}`,
      body: `${c.odds.toFixed(2)} · ${ev}`,
      artName: homeFromMatch(c.match),
      sport: c.sport,
    });
  }

  return out.slice(0, 8);
}
