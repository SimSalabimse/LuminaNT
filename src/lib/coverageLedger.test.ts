import { describe, expect, it } from "vitest";
import {
  parseCoverageLedger,
  parseCoverageLastPointer,
  pickNewestCoverageLedgerFile,
  resolveCoverageLedgerPath,
} from "./coverageLedger";

describe("parseCoverageLedger", () => {
  it("reads pulse fields from disk", () => {
    const led = parseCoverageLedger({
      schema: "coverage_ledger_v1",
      coverage_complete: true,
      n_unfinished: 0,
      n_urgent: 1,
      n_later: 4,
      n_stale: 0,
      wave: "L",
      n_logged: 2,
      n_survivors: 3,
      full_coverage_empty: false,
      waveL_empty: false,
      reject_histogram: { no_honest_ev: 3 },
    });
    expect(led.coverage_complete).toBe(true);
    expect(led.n_unfinished).toBe(0);
    expect(led.n_urgent).toBe(1);
    expect(led.n_survivors).toBe(3);
    expect(led.reject_histogram?.no_honest_ev).toBe(3);
  });

  it("computes n_unfinished from events when the field is missing", () => {
    const led = parseCoverageLedger({
      events: [
        { status: "placed", reject_reason: "" },
        { status: "rejected", reject_reason: "no_honest_ev" },
        { status: "unassigned" },
        { status: "rejected", reject_reason: "invalid_row" },
      ],
    });
    expect(led.n_unfinished).toBe(2);
    expect(led.reject_histogram?.no_honest_ev).toBe(1);
    expect(led.reject_histogram?.invalid_row).toBe(1);
  });
});

describe("pickNewestCoverageLedgerFile", () => {
  it("picks newest by mtime then name", () => {
    const f = pickNewestCoverageLedgerFile([
      {
        name: "coverage_ledger_20260812_2008.json",
        path: "/o/coverage_ledger_20260812_2008.json",
        modified: "2026-08-12T20:00:00Z",
      },
      {
        name: "coverage_ledger_20260813_1314.json",
        path: "/o/coverage_ledger_20260813_1314.json",
        modified: "2026-08-13T11:14:00Z",
      },
      {
        name: "board_coverage_20260813.json",
        path: "/o/board_coverage_20260813.json",
        modified: "2026-08-13T12:00:00Z",
      },
    ]);
    expect(f?.name).toBe("coverage_ledger_20260813_1314.json");
  });

  it("returns null when none", () => {
    expect(pickNewestCoverageLedgerFile([])).toBeNull();
  });
});

describe("resolveCoverageLedgerPath", () => {
  const outbox = [
    {
      name: "coverage_ledger_20260813_0100.json",
      path: "/o/coverage_ledger_20260813_0100.json",
      modified: "2026-08-13T01:00:00Z",
    },
    {
      name: "coverage_ledger_20260813_1314.json",
      path: "/o/coverage_ledger_20260813_1314.json",
      modified: "2026-08-13T11:14:00Z",
    },
  ];

  it("uses coverage_last pointer when the path exists", () => {
    const p = resolveCoverageLedgerPath(
      { path: "D:/ledgers/coverage_ledger_old.json" },
      outbox,
      (path) => path.endsWith("coverage_ledger_old.json")
    );
    expect(p).toBe("D:/ledgers/coverage_ledger_old.json");
  });

  it("falls back to newest outbox file when pointer is missing or invalid", () => {
    expect(resolveCoverageLedgerPath(null, outbox)).toBe(
      "/o/coverage_ledger_20260813_1314.json"
    );
    expect(
      resolveCoverageLedgerPath(
        { path: "D:/gone.json" },
        outbox,
        () => false
      )
    ).toBe("/o/coverage_ledger_20260813_1314.json");
  });
});

describe("parseCoverageLastPointer", () => {
  it("requires a path", () => {
    expect(parseCoverageLastPointer({ schema: "coverage_last_v1" })).toBeNull();
    expect(
      parseCoverageLastPointer({ path: "outbox/coverage_ledger_x.json" })?.path
    ).toBe("outbox/coverage_ledger_x.json");
  });
});
