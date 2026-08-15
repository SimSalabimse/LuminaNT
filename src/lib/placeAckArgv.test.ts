import { describe, expect, it } from "vitest";
import {
  formatArgvNumber,
  hasAtMost2Dp,
  isOverrideDirty,
  isValidOdds,
  isValidStake,
  parseInvariantNumber,
  placeAckArgv,
  placeAckConfirmCopy,
  placeAckHadOverrideFlags,
  placeAckStakeMax,
  seededAmount,
} from "./placeAckArgv";

describe("placeAckArgv", () => {
  it("is ids-only when odds and stake are omitted", () => {
    expect(placeAckArgv("b1")).toEqual(["place-ack", "--ids", "b1"]);
    expect(placeAckArgv("b1", null, null)).toEqual(["place-ack", "--ids", "b1"]);
    expect(placeAckArgv("b1", Number.NaN, Number.POSITIVE_INFINITY)).toEqual([
      "place-ack",
      "--ids",
      "b1",
    ]);
  });

  it("adds compact --odds / --stake after --ids when finite", () => {
    expect(placeAckArgv("b1", 1.35, 20)).toEqual([
      "place-ack",
      "--ids",
      "b1",
      "--odds",
      "1.35",
      "--stake",
      "20",
    ]);
    expect(placeAckArgv("b1", 1.3, null)).toEqual([
      "place-ack",
      "--ids",
      "b1",
      "--odds",
      "1.3",
    ]);
    expect(placeAckArgv("b1", null, 10)).toEqual([
      "place-ack",
      "--ids",
      "b1",
      "--stake",
      "10",
    ]);
  });
});

describe("formatArgvNumber", () => {
  it("strips trailing zeros after 2dp", () => {
    expect(formatArgvNumber(1.35)).toBe("1.35");
    expect(formatArgvNumber(1.3)).toBe("1.3");
    expect(formatArgvNumber(1)).toBe("1");
    expect(formatArgvNumber(20)).toBe("20");
  });
});

describe("parseInvariantNumber", () => {
  it("accepts dot decimals and rejects comma / empty", () => {
    expect(parseInvariantNumber("1.35")).toBe(1.35);
    expect(parseInvariantNumber(" 20 ")).toBe(20);
    expect(parseInvariantNumber("")).toBeNull();
    expect(parseInvariantNumber("1,35")).toBeNull();
    expect(parseInvariantNumber("abc")).toBeNull();
  });
});

describe("odds / stake bounds", () => {
  it("requires odds 1.01–1000 and at most 2 dp", () => {
    expect(isValidOdds(1.01)).toBe(true);
    expect(isValidOdds(1000)).toBe(true);
    expect(isValidOdds(1)).toBe(false);
    expect(isValidOdds(1000.01)).toBe(false);
    expect(hasAtMost2Dp("1.35")).toBe(true);
    expect(hasAtMost2Dp("1.234")).toBe(false);
  });

  it("caps stake at max(10×unit, logged, remaining) when remaining > 0", () => {
    expect(placeAckStakeMax(10, 10, 40)).toBe(100);
    expect(placeAckStakeMax(10, 10, 200)).toBe(200);
    expect(placeAckStakeMax(10, 150, 40)).toBe(150);
    expect(placeAckStakeMax(10, 10, 0)).toBe(100);
    expect(placeAckStakeMax(10, 10, null)).toBe(100);
    expect(isValidStake(10, 10, 10, 40)).toBe(true);
    expect(isValidStake(120, 10, 10, 40)).toBe(false);
    expect(isValidStake(120, 10, 10, 200)).toBe(true);
    expect(isValidStake(9, 10, 10, 40)).toBe(false);
  });
});

describe("isOverrideDirty", () => {
  it("treats the 2dp seed as clean even when ledger has extra decimals", () => {
    expect(seededAmount(1.289)).toBe(1.29);
    expect(isOverrideDirty(1.29, 1.289)).toBe(false);
    expect(isOverrideDirty(1.28, 1.289)).toBe(true);
    expect(isOverrideDirty(10, 10.004)).toBe(false);
    expect(isOverrideDirty(10.01, 10.004)).toBe(true);
  });
});

describe("placeAckHadOverrideFlags", () => {
  it("is true only for place-ack with --odds or --stake", () => {
    expect(placeAckHadOverrideFlags(["place-ack", "--ids", "b1"])).toBe(false);
    expect(
      placeAckHadOverrideFlags(["place-ack", "--ids", "b1", "--odds", "1.35"])
    ).toBe(true);
    expect(placeAckHadOverrideFlags(["abandon", "--ids", "b1"])).toBe(false);
  });
});

describe("placeAckConfirmCopy", () => {
  it("shows logged vs NT", () => {
    const msg = placeAckConfirmCopy({
      id: "b1",
      match: "Viking vs Sandefjord",
      selection: "Viking",
      loggedOdds: 1.28,
      loggedStake: 10,
      ntOdds: 1.35,
      ntStake: 20,
    });
    expect(msg).toContain("I placed this on NT.");
    expect(msg).toContain("Place-ack b1?");
    expect(msg).toContain("Viking vs Sandefjord · Viking");
    expect(msg).toContain("Logged 1.28 / 10 NOK");
    expect(msg).toContain("NT     1.35 / 20 NOK");
  });
});
