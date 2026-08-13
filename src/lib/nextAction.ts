/**
 * Today next-action sentence — export /desk-run, not engine FEH.
 * Numbers come from snapshot fields already loaded.
 */
export type NextActionTodayInput = {
  canBet: boolean;
  remaining: number;
  pendingUnacked: number;
  coverageLoaded: boolean;
  coverageComplete: boolean | null;
  nUnfinished: number | null;
  placeRows: number;
  allPlaceAcked: boolean;
  fullCoverageEmpty: boolean;
};

export type NextActionToday = {
  title: string;
  detail: string;
  urgent: boolean;
};

export function nextActionToday(input: NextActionTodayInput): NextActionToday {
  const rem = Number(input.remaining);
  const remaining = Number.isFinite(rem) ? rem : 0;

  if (!input.canBet && remaining < 10) {
    return {
      title: "Daily room closed — settle or wait.",
      detail: `Remaining ${remaining.toFixed(0)} NOK · can_bet is false.`,
      urgent: true,
    };
  }

  if (input.pendingUnacked > 0) {
    return {
      title: `Place on NT, then place-ack (${input.pendingUnacked}).`,
      detail: "Pending rows stay open risk until place-ack or abandon.",
      urgent: true,
    };
  }

  if (input.coverageLoaded && input.coverageComplete === false) {
    const n =
      input.nUnfinished != null && Number.isFinite(input.nUnfinished)
        ? input.nUnfinished
        : null;
    return {
      title:
        n != null
          ? `Desk-run file unfinished — n_unfinished=${n}.`
          : "Desk-run file unfinished.",
      detail: "Coverage ledger is not complete. Empty slip is not success.",
      urgent: true,
    };
  }

  if (input.placeRows > 0 && input.allPlaceAcked) {
    return {
      title: "Slip logged — waiting for results.",
      detail: "PLACE_THESE rows are acked. Settle when matches finish.",
      urgent: false,
    };
  }

  if (input.fullCoverageEmpty) {
    return {
      title: "Coverage complete, 0 survivors — not a failed night.",
      detail: "Ledger finished honestly empty.",
      urgent: false,
    };
  }

  if (input.canBet && remaining >= 10) {
    return {
      title: "Clear to size new risk",
      detail: `Remaining ${remaining.toFixed(0)} NOK · can_bet is true.`,
      urgent: false,
    };
  }

  if (!input.canBet) {
    return {
      title: "Daily room closed — settle or wait.",
      detail: `can_bet is false · remaining ${remaining.toFixed(0)} NOK.`,
      urgent: true,
    };
  }

  return {
    title: "Wait for room",
    detail: `Remaining ${remaining.toFixed(0)} NOK under a new seat.`,
    urgent: false,
  };
}
