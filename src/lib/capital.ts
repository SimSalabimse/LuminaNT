/**
 * capital_v2 display helpers — pure parse/format for Plan + Shortlist views.
 */
import type { Bet, TrackerSnapshot } from "@/types";
import { isOpenRisk, isSettled } from "@/lib/utils";

export type SizeMode = "NORMAL" | "REDUCED" | "FROZEN" | string;

export type ShortlistCard = {
  id: string;
  match: string;
  selection: string;
  odds: number;
  stake: number;
  ev: number | null;
  grade: string;
  band: string;
  pModel: number | null;
  sizeMode: string | null;
  unit: number | null;
  rules: string | null;
  betId: string | null;
  result: string | null;
  status: "open" | "win" | "loss" | "refunded" | "abandoned" | "planned" | "unknown";
  statusReason: string;
  notes: string;
  sport?: string;
};

function splitMdRow(line: string): string[] {
  return line
    .split("|")
    .map((p) => p.trim())
    .filter((p, i, arr) => !(p === "" && (i === 0 || i === arr.length - 1)));
}

function headerIndex(headers: string[], ...names: string[]): number {
  const lower = headers.map((h) => h.toLowerCase().replace(/\s+/g, " "));
  for (const n of names) {
    const target = n.toLowerCase();
    const i = lower.findIndex(
      (h) => h === target || h.replace(/[_-]/g, " ") === target
    );
    if (i >= 0) return i;
  }
  return -1;
}

function cleanBetId(raw: string | null | undefined): string | null {
  const s = String(raw || "").trim();
  if (!s || s === "—" || s === "-" || s === "–") return null;
  if (/^bet_id$/i.test(s)) return null;
  return s;
}

function betIdFromNotes(notes: string): string | null {
  const m = notes.match(/bet_id\s*[:=]\s*([A-Za-z0-9_-]+)/i);
  return m ? cleanBetId(m[1]) : null;
}

/** True when PLACE_THESE is a structured empty slip (NO BETS / header-only), not a parse miss. */
export function isStructuredEmptyPlaceThese(md: string): boolean {
  const t = (md || "").trim();
  if (!t) return true;
  if (/NO BETS/i.test(t)) return true;
  const rows = t.split(/\r?\n/).filter((l) => l.trim().startsWith("|"));
  if (!rows.length) return false;
  const data = rows.filter(
    (l) =>
      !l.includes("---") &&
      !(l.includes("Match") && l.includes("Selection"))
  );
  return data.length === 0;
}

export function parsePlaceTheseMd(md: string): ShortlistCard[] {
  if (!md?.trim()) return [];
  const lines = md.split(/\r?\n/);
  const cards: ShortlistCard[] = [];
  const noteMap = new Map<string, string>();

  let inNotes = false;
  for (const line of lines) {
    if (line.startsWith("## Notes")) {
      inNotes = true;
      continue;
    }
    if (inNotes && line.startsWith("- ")) {
      const body = line.slice(2);
      const sep = body.indexOf(":");
      if (sep > 0) {
        const key = body.slice(0, sep).trim().toLowerCase();
        noteMap.set(key, body.slice(sep + 1).trim());
      }
    }
  }

  let cols = {
    n: 0,
    betId: -1,
    match: 1,
    selection: 2,
    odds: 3,
    stake: 4,
    ev: 5,
    grade: 6,
    band: 7,
  };

  for (const line of lines) {
    if (!line.startsWith("|")) continue;
    const parts = splitMdRow(line);
    if (!parts.length) continue;
    if (line.includes("---")) continue;
    if (line.includes("NO BETS")) continue;
    const headerish =
      parts.some((p) => /^match$/i.test(p)) &&
      parts.some((p) => /^selection$/i.test(p));
    if (headerish) {
      cols = {
        n: headerIndex(parts, "#", "n"),
        betId: headerIndex(parts, "bet_id", "bet id"),
        match: headerIndex(parts, "match"),
        selection: headerIndex(parts, "selection"),
        odds: headerIndex(parts, "odds"),
        stake: headerIndex(parts, "stake nok", "stake"),
        ev: headerIndex(parts, "ev"),
        grade: headerIndex(parts, "grade"),
        band: headerIndex(parts, "band", "odds band"),
      };
      if (cols.match < 0) cols.match = 1;
      if (cols.selection < 0) cols.selection = 2;
      continue;
    }
    const match = parts[cols.match] || "";
    const selection = parts[cols.selection] || "";
    if (!match || !selection) continue;
    const nRaw = cols.n >= 0 ? parts[cols.n] : "";
    let n = Number(nRaw);
    if (!Number.isFinite(n)) n = cards.length + 1;
    const odds = Number(parts[cols.odds]);
    const stake = Number(parts[cols.stake]);
    const ev = Number(parts[cols.ev]);
    const grade = parts[cols.grade] || "";
    const band = parts[cols.band] || "";
    const noteKey = `${match} / ${selection}`.toLowerCase();
    const notes =
      noteMap.get(noteKey) ||
      [...noteMap.entries()].find(([k]) =>
        k.includes(match.toLowerCase().slice(0, 18))
      )?.[1] ||
      "";
    const pm = notes.match(/p_model\s*=\s*([0-9.]+)/i);
    const sm = notes.match(/size_mode\s*=\s*([A-Za-z_]+)/i);
    const un = notes.match(/unit\s*=\s*([0-9.]+)/i);
    const rules = notes.match(/rules\s*=\s*([^\s;]+)/i);
    const betId =
      (cols.betId >= 0 ? cleanBetId(parts[cols.betId]) : null) ||
      betIdFromNotes(notes);
    cards.push({
      id: betId || `place-${n}-${match.slice(0, 20)}`,
      match,
      selection,
      odds: Number.isFinite(odds) ? odds : 0,
      stake: Number.isFinite(stake) ? stake : 0,
      ev: Number.isFinite(ev) ? ev : null,
      grade,
      band,
      pModel: pm ? Number(pm[1]) : null,
      sizeMode: sm ? sm[1].toUpperCase() : null,
      unit: un ? Number(un[1]) : null,
      rules: rules ? rules[1] : null,
      betId,
      result: null,
      status: "planned",
      statusReason: "On place slip — not yet matched to ledger",
      notes,
    });
  }
  return cards;
}

/** Merge place-slip shortlist with live ledger outcomes + stake decisions. */
export function buildShortlistCards(
  snapshot: TrackerSnapshot | null,
  bets: Bet[]
): ShortlistCard[] {
  if (!snapshot) return [];
  const fromPlace = parsePlaceTheseMd(snapshot.place_these || "");
  const decisions = snapshot.stake_decisions || [];
  const byId = new Map<string, Bet>();
  const byMatchSel = new Map<string, Bet>();
  for (const b of bets) {
    if (b.bet_id) byId.set(String(b.bet_id), b);
    const k = `${(b.match || "").toLowerCase()}|${(b.selection || "").toLowerCase()}`;
    byMatchSel.set(k, b);
  }

  // Also surface recent open + recent settled with stake_rec notes
  const extras: ShortlistCard[] = [];
  const recent = [...bets]
    .filter(
      (b) =>
        isOpenRisk(b.result) ||
        (isSettled(b.result) && /stake_rec|size_mode|rules=br_v2/i.test(b.notes || ""))
    )
    .slice(-24)
    .reverse();

  for (const b of recent) {
    const notes = b.notes || "";
    const pm = notes.match(/p_model\s*=\s*([0-9.]+)/i);
    const ev = notes.match(/EV\s*=\s*([+-]?[0-9.]+)/i);
    const sm = notes.match(/size_mode\s*=\s*([A-Za-z_]+)/i);
    const un = notes.match(/unit\s*=\s*([0-9.]+)/i);
    const rules = notes.match(/rules\s*=\s*([^\s;]+)/i);
    const { status, statusReason } = outcomeStatus(b, snapshot);
    extras.push({
      id: b.bet_id,
      match: b.match,
      selection: b.selection,
      odds: b.decimal_odds,
      stake: b.stake_nok,
      ev: ev ? Number(ev[1]) : null,
      grade: b.research_grade || "",
      band: b.odds_band || "",
      pModel: pm ? Number(pm[1]) : null,
      sizeMode: sm ? sm[1].toUpperCase() : null,
      unit: un ? Number(un[1]) : null,
      rules: rules ? rules[1] : null,
      betId: b.bet_id,
      result: b.result,
      status,
      statusReason,
      notes,
      sport: b.sport || "",
    });
  }

  const merged: ShortlistCard[] = [];
  const seen = new Set<string>();

  for (const c of fromPlace) {
    const k = `${c.match.toLowerCase()}|${c.selection.toLowerCase()}`;
    const bet = (c.betId && byId.get(c.betId)) || byMatchSel.get(k);
    if (bet) {
      const { status, statusReason } = outcomeStatus(bet, snapshot);
      merged.push({
        ...c,
        id: bet.bet_id,
        betId: c.betId || bet.bet_id,
        result: bet.result,
        stake: bet.stake_nok || c.stake,
        status,
        statusReason,
        sport: bet.sport || c.sport || "",
      });
      seen.add(bet.bet_id);
    } else {
      merged.push(c);
    }
  }

  for (const e of extras) {
    if (e.betId && seen.has(e.betId)) continue;
    if (e.betId) seen.add(e.betId);
    // avoid duplicate planned+open
    const dup = merged.some(
      (m) =>
        m.match.toLowerCase() === e.match.toLowerCase() &&
        m.selection.toLowerCase() === e.selection.toLowerCase()
    );
    if (!dup) merged.push(e);
  }

  // Attach latest stake decision by bet_id
  for (const c of merged) {
    if (!c.betId) continue;
    const dec = [...decisions]
      .reverse()
      .find((d) => String(d.bet_id || "") === String(c.betId));
    if (dec) {
      if (c.sizeMode == null && dec.size_mode) c.sizeMode = String(dec.size_mode);
      if (c.unit == null && dec.active_unit_nok != null)
        c.unit = Number(dec.active_unit_nok);
      if (c.rules == null && dec.rule_bundle_version)
        c.rules = String(dec.rule_bundle_version);
    }
  }

  return merged.slice(0, 36);
}

function outcomeStatus(
  b: Bet,
  snapshot: TrackerSnapshot
): { status: ShortlistCard["status"]; statusReason: string } {
  const r = (b.result || "").toLowerCase();
  const risk = snapshot.risk || {};
  if (isOpenRisk(b.result)) {
    const mode = String(risk.size_mode || "NORMAL");
    if (mode === "FROZEN" || risk.stopped)
      return {
        status: "open",
        statusReason: "Open — book frozen/stopped after placement; ticket still live",
      };
    return {
      status: "open",
      statusReason: `Open — ${mode} · within open risk / remaining room at place time`,
    };
  }
  if (r === "win")
    return { status: "win", statusReason: "Passed — settled Win (process ok if stake_rec present)" };
  if (r === "loss")
    return { status: "loss", statusReason: "Settled Loss — edge process separate from outcome" };
  if (r === "refunded")
    return { status: "refunded", statusReason: "Refunded — P/L 0, sample counts" };
  if (r === "abandoned")
    return {
      status: "abandoned",
      statusReason: "Failed to place — Abandoned (risk freed, P/L 0)",
    };
  if (isSettled(b.result))
    return { status: "unknown", statusReason: `Settled ${b.result}` };
  return { status: "unknown", statusReason: b.result || "Unknown" };
}

export function sizeModeTone(mode: string | null | undefined): "profit" | "loss" | "pending" | "neutral" {
  const m = (mode || "").toUpperCase();
  if (m === "FROZEN") return "loss";
  if (m === "REDUCED") return "pending";
  if (m === "NORMAL") return "profit";
  return "neutral";
}

export function ddProgress(dd: number): { reducePct: number; freezePct: number; label: string } {
  const reduceAt = 0.15;
  const freezeAt = 0.25;
  const reducePct = Math.min(100, (dd / reduceAt) * 100);
  const freezePct = Math.min(100, (dd / freezeAt) * 100);
  let label = "Clear of soft DD";
  if (dd >= freezeAt) label = "At/above FREEZE (25%)";
  else if (dd >= reduceAt) label = `${((freezeAt - dd) * 100).toFixed(1)}pp to FREEZE`;
  else label = `${((reduceAt - dd) * 100).toFixed(1)}pp to REDUCED`;
  return { reducePct, freezePct, label };
}
