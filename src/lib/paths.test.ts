import { describe, expect, it } from "vitest";
import {
  collapseDuplicateTrailingSegment,
  formatRepoPathLabel,
  truncatePathMiddle,
} from "./paths";

describe("collapseDuplicateTrailingSegment", () => {
  it("collapses equal trailing leaf (unix)", () => {
    expect(
      collapseDuplicateTrailingSegment(
        "/home/u/code/nt-betting-tracker/nt-betting-tracker"
      )
    ).toBe("/home/u/code/nt-betting-tracker");
  });

  it("collapses equal trailing leaf (windows backslash)", () => {
    expect(
      collapseDuplicateTrailingSegment(
        "C:\\Users\\Sander\\nt-betting-tracker\\nt-betting-tracker"
      )
    ).toBe("C:\\Users\\Sander\\nt-betting-tracker");
  });

  it("collapses equal trailing leaf (forward slashes on windows-style)", () => {
    expect(
      collapseDuplicateTrailingSegment(
        "C:/Users/Sander/nt-betting-tracker/nt-betting-tracker"
      )
    ).toBe("C:/Users/Sander/nt-betting-tracker");
  });

  it("collapses repeated equal trailing segments", () => {
    expect(collapseDuplicateTrailingSegment("a/b/b/b")).toBe("a/b");
  });

  it("leaves unique trailing segments alone", () => {
    expect(
      collapseDuplicateTrailingSegment("/home/u/code/nt-betting-tracker")
    ).toBe("/home/u/code/nt-betting-tracker");
    expect(
      collapseDuplicateTrailingSegment("C:\\Users\\Sander\\projects\\tracker")
    ).toBe("C:\\Users\\Sander\\projects\\tracker");
  });

  it("does not collapse non-adjacent equal segments", () => {
    expect(collapseDuplicateTrailingSegment("a/b/a")).toBe("a/b/a");
    expect(collapseDuplicateTrailingSegment("foo/bar/foo/baz")).toBe(
      "foo/bar/foo/baz"
    );
  });

  it("handles empty and short paths", () => {
    expect(collapseDuplicateTrailingSegment("")).toBe("");
    expect(collapseDuplicateTrailingSegment("solo")).toBe("solo");
    expect(collapseDuplicateTrailingSegment("same/same")).toBe("same");
  });
});

describe("formatRepoPathLabel", () => {
  it("returns last two segments by default", () => {
    expect(formatRepoPathLabel("C:/Users/Sander/code/nt-betting-tracker")).toBe(
      "code/nt-betting-tracker"
    );
  });

  it("collapses duplicate trailing before taking segments", () => {
    expect(
      formatRepoPathLabel(
        "C:/Users/Sander/nt-betting-tracker/nt-betting-tracker"
      )
    ).toBe("Sander/nt-betting-tracker");
  });

  it("does not show doubled leaf from slice(-2) bug", () => {
    const doubled =
      "C:\\Users\\Sander\\GitHub\\nt-betting-tracker\\nt-betting-tracker";
    const label = formatRepoPathLabel(doubled);
    expect(label).not.toBe("nt-betting-tracker/nt-betting-tracker");
    expect(label.endsWith("nt-betting-tracker")).toBe(true);
    expect(label.split("/").filter((s) => s === "nt-betting-tracker")).toHaveLength(
      1
    );
  });

  it("respects maxSegments", () => {
    expect(formatRepoPathLabel("/a/b/c/d", 1)).toBe("d");
    expect(formatRepoPathLabel("/a/b/c/d", 3)).toBe("b/c/d");
  });

  it("handles empty", () => {
    expect(formatRepoPathLabel("")).toBe("");
  });
});

describe("truncatePathMiddle", () => {
  it("returns path unchanged when within maxLen", () => {
    expect(truncatePathMiddle("short/path", 20)).toBe("short/path");
  });

  it("middle-truncates long paths keeping head and tail", () => {
    const long =
      "C:\\Users\\Sander\\Documents\\GitHub\\nt-betting-tracker";
    const out = truncatePathMiddle(long, 28);
    expect(out.length).toBeLessThanOrEqual(28);
    expect(out).toContain("…");
    expect(out.startsWith("C:")).toBe(true);
    expect(out.endsWith("tracker") || out.includes("tracker")).toBe(true);
  });

  it("handles empty and tiny budgets", () => {
    expect(truncatePathMiddle("", 10)).toBe("");
    expect(truncatePathMiddle("abcdefghij", 0)).toBe("");
    expect(truncatePathMiddle("abcdefghij", 1).length).toBeLessThanOrEqual(1);
  });
});
