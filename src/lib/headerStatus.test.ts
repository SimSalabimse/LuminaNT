import { describe, expect, it } from "vitest";
import { formatHeaderPl, formatSnapshotReasons } from "./headerStatus";

describe("formatHeaderPl", () => {
  it("signs today P/L", () => {
    expect(formatHeaderPl(13)).toBe("+13.00");
    expect(formatHeaderPl(-10)).toBe("-10.00");
    expect(formatHeaderPl(null)).toBe("—");
  });
});

describe("formatSnapshotReasons", () => {
  it("joins snapshot.meta.reasons into one line", () => {
    expect(
      formatSnapshotReasons(["data/bets.csv not found", "missing config"])
    ).toBe("data/bets.csv not found · missing config");
    expect(formatSnapshotReasons([])).toBeNull();
    expect(formatSnapshotReasons(undefined)).toBeNull();
    expect(formatSnapshotReasons(["  ", "ok"])).toBe("ok");
  });
});
