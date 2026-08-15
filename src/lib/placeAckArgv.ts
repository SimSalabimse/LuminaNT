/** place-ack argv + NT override parse. Flags only when the field is dirty. */

export const MIN_STAKE_NOK = 10;
export const MIN_ODDS = 1.01;
export const MAX_ODDS = 1000;

export function formatArgvNumber(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, "");
}

/** Invariant `.` decimal. Empty / comma / NaN → null. */
export function parseInvariantNumber(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number.parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

export function hasAtMost2Dp(raw: string): boolean {
  const t = raw.trim();
  return /^\d+(\.\d{1,2})?$/.test(t);
}

export function isValidOdds(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_ODDS && n <= MAX_ODDS;
}

export function placeAckStakeMax(
  unit: number,
  loggedStake: number,
  remaining: number | null | undefined
): number {
  const u = Number.isFinite(unit) && unit > 0 ? unit : MIN_STAKE_NOK;
  const tenUnit = 10 * u;
  const logged = Number.isFinite(loggedStake) ? loggedStake : 0;
  if (remaining != null && Number.isFinite(remaining) && remaining > 0) {
    return Math.max(tenUnit, logged, remaining);
  }
  return Math.max(tenUnit, logged);
}

export function isValidStake(
  n: number,
  unit: number,
  loggedStake: number,
  remaining: number | null | undefined
): boolean {
  if (!Number.isFinite(n) || n < MIN_STAKE_NOK) return false;
  return n <= placeAckStakeMax(unit, loggedStake, remaining);
}

export function amountsEqual(a: number, b: number): boolean {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-9;
}

/** Logged value as shown/seeded (2 dp compact). Untouched dialog must match this. */
export function seededAmount(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  return parseInvariantNumber(formatArgvNumber(n));
}

export function isOverrideDirty(parsed: number, logged: number): boolean {
  const seed = seededAmount(logged);
  if (seed == null) return true;
  return !amountsEqual(parsed, seed);
}

export function placeAckHadOverrideFlags(args: string[]): boolean {
  if ((args[0] || "").toLowerCase() !== "place-ack") return false;
  return args.includes("--odds") || args.includes("--stake");
}

export function placeAckArgv(
  id: string,
  odds?: number | null,
  stake?: number | null
): string[] {
  const args = ["place-ack", "--ids", id];
  if (odds != null && Number.isFinite(odds)) {
    args.push("--odds", formatArgvNumber(odds));
  }
  if (stake != null && Number.isFinite(stake)) {
    args.push("--stake", formatArgvNumber(stake));
  }
  return args;
}

export function placeAckConfirmCopy(opts: {
  id: string;
  match: string;
  selection: string;
  loggedOdds: number;
  loggedStake: number;
  ntOdds: number;
  ntStake: number;
}): string {
  return [
    "I placed this on NT.",
    "",
    `Place-ack ${opts.id}?`,
    `${opts.match} · ${opts.selection}`,
    `Logged ${formatArgvNumber(opts.loggedOdds)} / ${formatArgvNumber(opts.loggedStake)} NOK`,
    `NT     ${formatArgvNumber(opts.ntOdds)} / ${formatArgvNumber(opts.ntStake)} NOK`,
  ].join("\n");
}
