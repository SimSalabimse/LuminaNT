import { describe, expect, it } from "vitest";
import {
  classifyEmptySlip,
  emptySlipInputFromLedger,
  emptySlipTodayCta,
  type EmptySlipInput,
} from "./emptySlip";

function base(over: Partial<EmptySlipInput>): EmptySlipInput {
  return {
    placeEmpty: true,
    coverageLoaded: true,
    coverage_complete: true,
    n_unfinished: 0,
    full_coverage_empty: false,
    n_survivors: 0,
    waveL_empty: false,
    ...over,
  };
}

describe("classifyEmptySlip", () => {
  it("has_picks when PLACE_THESE has rows", () => {
    const r = classifyEmptySlip(base({ placeEmpty: false }));
    expect(r.kind).toBe("has_picks");
    expect(r.isSuccess).toBe(false);
  });

  it("coverage_unavailable when no ledger", () => {
    const r = classifyEmptySlip(
      base({ coverageLoaded: false, coverage_complete: null })
    );
    expect(r.kind).toBe("coverage_unavailable");
    expect(r.isSuccess).toBe(false);
  });

  it("process_miss when coverage is unfinished", () => {
    const r = classifyEmptySlip(
      base({ coverage_complete: false, n_unfinished: 4 })
    );
    expect(r.kind).toBe("process_miss");
    expect(r.isSuccess).toBe(false);
    expect(r.detail).toMatch(/n_unfinished=4/);
  });

  it("process_miss when wave2 should have run but did not", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        n_unfinished: 0,
        n_survivors: 2,
        wave2_should_run: true,
        wave2_ran: false,
      })
    );
    expect(r.kind).toBe("process_miss");
    expect(r.isSuccess).toBe(false);
  });

  it("honest_empty when complete and 0 survivors", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        full_coverage_empty: true,
        n_survivors: 0,
      })
    );
    expect(r.kind).toBe("honest_empty");
    expect(r.isSuccess).toBe(true);
    expect(r.title).toMatch(/0 survivors/i);
  });

  it("honest_empty when complete and n_survivors=0 without the flag", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        full_coverage_empty: false,
        n_survivors: 0,
      })
    );
    expect(r.kind).toBe("honest_empty");
    expect(r.isSuccess).toBe(true);
  });

  it("waveL_empty after U logged and L completed empty", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        n_survivors: 2,
        waveL_empty: true,
        n_logged_u: 2,
      })
    );
    expect(r.kind).toBe("waveL_empty");
    expect(r.isSuccess).toBe(false);
  });

  it("process_miss when complete with survivors but empty slip", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        n_survivors: 3,
        full_coverage_empty: false,
      })
    );
    expect(r.kind).toBe("process_miss");
    expect(r.isSuccess).toBe(false);
  });
});

describe("emptySlipTodayCta", () => {
  it("uses Odds when primary is Open Today", () => {
    const r = classifyEmptySlip(
      base({ coverageLoaded: false, coverage_complete: null })
    );
    expect(r.primaryCta.view).toBe("dashboard");
    expect(emptySlipTodayCta(r).view).toBe("odds");
    expect(r.detail.length).toBeGreaterThan(0);
  });

  it("keeps Odds when primary is already Odds", () => {
    const r = classifyEmptySlip(
      base({
        coverage_complete: true,
        full_coverage_empty: true,
        n_survivors: 0,
      })
    );
    expect(r.primaryCta.view).toBe("odds");
    expect(emptySlipTodayCta(r).view).toBe("odds");
  });
});

describe("emptySlipInputFromLedger", () => {
  it("loads flags from a ledger payload", () => {
    const input = emptySlipInputFromLedger(true, {
      coverage_complete: false,
      n_unfinished: 2,
      n_survivors: 0,
    });
    expect(input.coverageLoaded).toBe(true);
    expect(input.coverage_complete).toBe(false);
    expect(input.n_unfinished).toBe(2);
  });

  it("is not loaded on empty object", () => {
    const input = emptySlipInputFromLedger(true, {});
    expect(input.coverageLoaded).toBe(false);
  });
});
