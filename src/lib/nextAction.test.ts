import { describe, expect, it } from "vitest";
import { nextActionToday } from "./nextAction";

const clear = {
  canBet: true,
  remaining: 30,
  pendingUnacked: 0,
  coverageLoaded: true,
  coverageComplete: true,
  nUnfinished: 0,
  placeRows: 0,
  allPlaceAcked: false,
  fullCoverageEmpty: false,
};

describe("nextActionToday", () => {
  it("closes the day when can_bet is false and remaining < 10", () => {
    const r = nextActionToday({ ...clear, canBet: false, remaining: 8 });
    expect(r.title).toMatch(/Daily room closed/);
    expect(r.urgent).toBe(true);
  });

  it("asks for place-ack when Pending rows exist", () => {
    const r = nextActionToday({ ...clear, pendingUnacked: 3 });
    expect(r.title).toBe("Place on NT, then place-ack (3).");
  });

  it("reports unfinished coverage", () => {
    const r = nextActionToday({
      ...clear,
      coverageComplete: false,
      nUnfinished: 5,
    });
    expect(r.title).toBe("Desk-run file unfinished — n_unfinished=5.");
  });

  it("waits for results when slip is logged and acked", () => {
    const r = nextActionToday({
      ...clear,
      placeRows: 2,
      allPlaceAcked: true,
    });
    expect(r.title).toMatch(/Slip logged/);
  });

  it("treats full_coverage_empty as not a failed night", () => {
    const r = nextActionToday({ ...clear, fullCoverageEmpty: true });
    expect(r.title).toMatch(/0 survivors/);
  });

  it("is clear only when can_bet and remaining ≥ 10", () => {
    expect(nextActionToday(clear).title).toBe("Clear to size new risk");
    expect(nextActionToday({ ...clear, remaining: 9 }).title).not.toBe(
      "Clear to size new risk"
    );
  });
});
