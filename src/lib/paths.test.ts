import { describe, expect, it } from "vitest";
import {
  collapseDuplicateTrailingSegment,
  formatPathDisplay,
  formatRepoPathLabel,
  resolveUnderRepoRoot,
  SETTINGS_PATH_DISPLAY_MAX_LEN,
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
    expect(
      label.split("/").filter((s) => s === "nt-betting-tracker")
    ).toHaveLength(1);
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

  it("middle-truncates long paths with fixed head/tail split", () => {
    const long = "C:\\Users\\Sander\\Documents\\GitHub\\nt-betting-tracker";
    // maxLen 28, ellipsis 1 → budget 27 → tail ceil(27*0.55)=15, head 12
    expect(truncatePathMiddle(long, 28)).toBe("C:\\Users\\San…betting-tracker");
    expect(truncatePathMiddle(long, 28).length).toBe(28);

    // maxLen 40 → budget 39 → tail ceil(39*0.55)=22, head 17
    expect(truncatePathMiddle(long, 40)).toBe(
      "C:\\Users\\Sander\\D…Hub\\nt-betting-tracker"
    );
    expect(truncatePathMiddle(long, 40).length).toBe(40);
  });

  it("handles empty and tiny budgets", () => {
    expect(truncatePathMiddle("", 10)).toBe("");
    expect(truncatePathMiddle("abcdefghij", 0)).toBe("");
    expect(truncatePathMiddle("abcdefghij", 1)).toBe("…");
  });
});

describe("formatPathDisplay", () => {
  it("collapses doubled leaf then middle-truncates", () => {
    const doubled =
      "C:\\Users\\Sander\\Documents\\GitHub\\nt-betting-tracker\\nt-betting-tracker";
    const out = formatPathDisplay(doubled, 40);
    expect(out).not.toMatch(/nt-betting-tracker[/\\]nt-betting-tracker/);
    expect(out).toContain("…");
    expect(out.length).toBeLessThanOrEqual(40);
    // collapsed path is shorter; after collapse no double leaf in result
    expect(collapseDuplicateTrailingSegment(doubled)).toBe(
      "C:\\Users\\Sander\\Documents\\GitHub\\nt-betting-tracker"
    );
  });

  it("uses SETTINGS_PATH_DISPLAY_MAX_LEN by default", () => {
    expect(SETTINGS_PATH_DISPLAY_MAX_LEN).toBe(56);
    const long = "x".repeat(80);
    expect(formatPathDisplay(long).length).toBe(56);
  });
});

describe("resolveUnderRepoRoot", () => {
  it("joins a relative path onto the repo root", () => {
    expect(
      resolveUnderRepoRoot(
        "C:\\Users\\Sander\\export",
        "outbox\\coverage_ledger.json"
      )
    ).toBe("C:\\Users\\Sander\\export\\outbox\\coverage_ledger.json");
  });

  it("strips Windows verbatim prefixes before the under-root check", () => {
    expect(
      resolveUnderRepoRoot("C:\\export", "\\\\?\\C:\\export\\outbox\\x.json")
    ).toBe("C:\\export\\outbox\\x.json");
    expect(
      resolveUnderRepoRoot("\\\\?\\C:\\export", "outbox\\x.json")
    ).toBe("C:\\export\\outbox\\x.json");
  });

  it("accepts an absolute path still under the root", () => {
    expect(
      resolveUnderRepoRoot(
        "C:\\Users\\Sander\\export",
        "C:\\Users\\Sander\\export\\outbox\\x.json"
      )
    ).toBe("C:\\Users\\Sander\\export\\outbox\\x.json");
  });

  it("rejects escape and virtual/demo roots", () => {
    expect(
      resolveUnderRepoRoot(
        "C:\\Users\\Sander\\export",
        "C:\\Windows\\x.json"
      )
    ).toBeNull();
    expect(
      resolveUnderRepoRoot("C:\\Users\\Sander\\export", "..\\outside.txt")
    ).toBeNull();
    expect(resolveUnderRepoRoot("(demo mode)", "demo-data/x.json")).toBeNull();
  });
});
