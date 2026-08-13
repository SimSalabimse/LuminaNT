/**
 * Collect recent settled tickets that carry learn= classification tokens.
 * Display only — never invent learn= or write edges.
 */

import type { Bet } from "@/types";
import {
  mayUpdateEdgesFromLearn,
  parseLearn,
  parseNoWebResult,
  parseResultSources,
  type LearnToken,
} from "@/lib/notesTokens";
import { isSettled } from "@/lib/utils";

export type LearnSettleRow = {
  betId: string;
  match: string;
  selection: string;
  result: string;
  pl: number;
  sport: string;
  learn: LearnToken;
  mayUpdateEdges: boolean;
  resultSources: string[] | null;
  noWebResult: string | null;
  /** Settlement day / updated_at for sort */
  sortKey: string;
  notesSnippet: string;
};

function settlementSortKey(b: Bet): string {
  return String(b.updated_at || b.created_at || b.date || "");
}

/**
 * From ledger bets: settled rows whose notes include learn=.
 * Sorted newest first. Does not invent tokens when notes omit learn=.
 */
export function collectLearnSettleRows(
  bets: Bet[] | null | undefined,
  limit = 40
): LearnSettleRow[] {
  if (!bets?.length) return [];
  const rows: LearnSettleRow[] = [];
  for (const b of bets) {
    if (!isSettled(b.result)) continue;
    const learn = parseLearn(b.notes);
    if (!learn) continue;
    const sources = parseResultSources(b.notes);
    const noWeb = parseNoWebResult(b.notes);
    rows.push({
      betId: String(b.bet_id || ""),
      match: String(b.match || "—"),
      selection: String(b.selection || "—"),
      result: String(b.result || ""),
      pl: Number(b.p_l_nok) || 0,
      sport: String(b.sport || ""),
      learn,
      mayUpdateEdges: mayUpdateEdgesFromLearn(learn),
      resultSources: sources,
      noWebResult: noWeb,
      sortKey: settlementSortKey(b),
      notesSnippet: String(b.notes || "").slice(0, 200),
    });
  }
  rows.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  return rows.slice(0, Math.max(0, limit));
}

/**
 * Parse settle-learn markdown tables / fields for learn= rows
 * (outbox/settle_learn_*.md). Best-effort; never invent.
 */
export function parseSettleLearnMarkdown(
  text: string,
  sourcePath?: string
): LearnSettleRow[] {
  if (!text?.trim()) return [];
  const rows: LearnSettleRow[] = [];

  // Summary table rows: | Match | Selection | Result | P/L | Score | … | `unforeseeable` | …
  // Prefer field blocks: **learn=** | `token`
  const sections = text.split(/^##\s+/m).slice(1);
  for (const sec of sections) {
    const titleLine = sec.split(/\r?\n/)[0] || "";
    if (/^summary$/i.test(titleLine.trim())) {
      // Parse pipe table under Summary
      for (const ln of sec.split(/\r?\n/)) {
        if (!ln.includes("|") || ln.includes("---")) continue;
        const cells = ln.split("|").map((c) => c.trim()).filter(Boolean);
        if (cells.length < 6) continue;
        if (/^match$/i.test(cells[0])) continue;
        const joined = cells.join(" ");
        const learn = parseLearn(joined) || parseLearnFromCell(cells);
        if (!learn) continue;
        const plCell = cells.find((c) => /^-?\d+(?:[.,]\d+)?$/.test(c));
        rows.push({
          betId: "",
          match: cells[0] || "—",
          selection: cells[1] || "—",
          result: cells[2] || "",
          pl: plCell ? Number(plCell.replace(",", ".")) : 0,
          sport: "",
          learn,
          mayUpdateEdges: mayUpdateEdgesFromLearn(learn),
          resultSources: parseResultSources(text),
          noWebResult: parseNoWebResult(text),
          sortKey: sourcePath || "",
          notesSnippet: titleLine.slice(0, 120),
        });
      }
      continue;
    }

    const body = sec;
    const learn = parseLearn(body);
    if (!learn) continue;
    // Title often: Start vs Viking | Begge lag scorer: Ja @1.62 | Loss −10
    const bits = titleLine.split("|").map((s) => s.trim());
    rows.push({
      betId: "",
      match: bits[0] || titleLine.slice(0, 80) || "—",
      selection: bits[1] || "—",
      result: bits[2] || "",
      pl: 0,
      sport: "",
      learn,
      mayUpdateEdges: mayUpdateEdgesFromLearn(learn),
      resultSources: parseResultSources(body),
      noWebResult: parseNoWebResult(body),
      sortKey: sourcePath || "",
      notesSnippet: titleLine.slice(0, 120),
    });
  }

  return rows;
}

function parseLearnFromCell(cells: string[]): LearnToken | null {
  for (const c of cells) {
    const bare = c.replace(/`/g, "").trim().toLowerCase();
    if (
      bare === "process_miss" ||
      bare === "unforeseeable" ||
      bare === "mixed" ||
      bare === "monitor"
    ) {
      return bare;
    }
    const p = parseLearn(c);
    if (p) return p;
  }
  return null;
}

export function learnTokenBadgeVariant(
  learn: LearnToken
): "loss" | "warning" | "secondary" | "outline" {
  if (learn === "process_miss") return "loss";
  if (learn === "mixed") return "warning";
  if (learn === "unforeseeable") return "secondary";
  return "outline";
}
