import { describe, expect, it } from "vitest";
import {
  humanizeTag,
  pathBasename,
  scrubDebugText,
} from "./presentation";

describe("pathBasename", () => {
  it("handles Windows and Unix separators", () => {
    expect(pathBasename("C:\\Users\\me\\data\\bets.csv")).toBe("bets.csv");
    expect(pathBasename("/home/me/data/bets.csv")).toBe("bets.csv");
    expect(pathBasename("bets.csv")).toBe("bets.csv");
    expect(pathBasename("")).toBe("");
  });

  it("handles spaces in path segments", () => {
    expect(pathBasename("C:\\Users\\John Doe\\nt\\data\\bets.csv")).toBe(
      "bets.csv"
    );
    expect(
      pathBasename("C:\\Program Files\\nt-betting-tracker\\data\\edges.jsonl")
    ).toBe("edges.jsonl");
  });
});

describe("scrubDebugText", () => {
  it("replaces absolute paths with basename", () => {
    expect(
      scrubDebugText("Loaded C:\\Users\\me\\nt\\data\\edges.jsonl ok")
    ).toBe("Loaded edges.jsonl ok");
    expect(scrubDebugText("pack /Users/me/proj/data/evidence/pack.json")).toBe(
      "pack pack.json"
    );
  });

  it("replaces Windows paths that contain spaces", () => {
    expect(
      scrubDebugText("Loaded C:\\Users\\John Doe\\nt\\data\\bets.csv ok")
    ).toBe("Loaded bets.csv ok");
    expect(
      scrubDebugText(
        "open C:\\Program Files\\nt-betting-tracker\\data\\edges.jsonl"
      )
    ).toBe("open edges.jsonl");
  });

  it("replaces UNC paths with basename", () => {
    expect(scrubDebugText("read \\\\server\\share\\data\\bets.csv")).toBe(
      "read bets.csv"
    );
    expect(
      scrubDebugText("\\\\fileserver\\John Doe\\tracker\\pack.json loaded")
    ).toBe("pack.json loaded");
  });

  it("keeps paths when keepPaths is set", () => {
    const p = "C:\\Users\\me\\data\\bets.csv";
    expect(scrubDebugText(p, { keepPaths: true })).toBe(p);
    const spaced = "C:\\Users\\John Doe\\data\\bets.csv";
    expect(scrubDebugText(spaced, { keepPaths: true })).toBe(spaced);
  });

  it("collapses Traceback to a short command-failed message", () => {
    const tb = `Traceback (most recent call last):\n  File "run_nt.py", line 10\nValueError: bad odds`;
    expect(scrubDebugText(tb)).toMatch(/^Command failed/);
    expect(scrubDebugText(tb)).not.toMatch(/Traceback/);
    expect(scrubDebugText(tb)).toBe("Command failed: bad odds");
  });

  it("collapses agent Traceback to Agent error", () => {
    const tb = `Agent failed\nTraceback (most recent call last):\nRuntimeError: timeout`;
    expect(scrubDebugText(tb)).toBe("Agent error: timeout");
  });

  it("scrubs paths inside traceback one-liners", () => {
    const tb = `Traceback (most recent call last):\n  File "run_nt.py", line 10\nValueError: cannot open C:\\Users\\me\\data\\x.csv`;
    expect(scrubDebugText(tb)).toBe("Command failed: cannot open x.csv");
    expect(scrubDebugText(tb)).not.toMatch(/Users/);
    expect(scrubDebugText(tb)).not.toMatch(/Traceback/);
  });

  it("scrubs spaced Windows paths inside traceback messages", () => {
    const tb = `Traceback (most recent call last):\nValueError: cannot open C:\\Users\\John Doe\\nt\\data\\x.csv`;
    expect(scrubDebugText(tb)).toBe("Command failed: cannot open x.csv");
  });

  it("returns bare Agent error when no exception message body", () => {
    const tb = `Agent failed\nTraceback (most recent call last):\n  File "agent.py", line 1`;
    expect(scrubDebugText(tb)).toBe("Agent error");
    expect(scrubDebugText(tb)).not.toMatch(/Agent error:\s*$/);
  });

  it("returns bare Command failed when traceback has no Error line", () => {
    const tb = `Traceback (most recent call last):\n  File "run_nt.py", line 1`;
    expect(scrubDebugText(tb)).toBe("Command failed");
  });

  it("maps bare err=N to Command failed", () => {
    expect(scrubDebugText("err=1")).toBe("Command failed");
    expect(scrubDebugText("status err=1 done")).toContain("failed");
  });

  it('maps br_v2 tags to "Bankroll rules v2"', () => {
    expect(scrubDebugText("rules=br_v2.0.0")).toBe("Bankroll rules v2");
    expect(scrubDebugText("using br_v2.1.0")).toBe("using Bankroll rules v2");
  });

  it("humanizes explore market / virgin fragments", () => {
    expect(scrubDebugText("explore market:Handicap n=1")).toBe(
      "Explore · Handicap"
    );
    expect(scrubDebugText("explore virgin sport:Football")).toBe(
      "Explore · Football"
    );
    expect(scrubDebugText("explore virgin:Tennis")).toBe("Explore · Tennis");
  });

  it("does not invent content for clean operator copy", () => {
    expect(scrubDebugText("Coverage healthy · 3 packs")).toBe(
      "Coverage healthy · 3 packs"
    );
  });
});

describe("humanizeTag", () => {
  it("maps EXPLORE", () => {
    expect(humanizeTag("EXPLORE")).toEqual({
      label: "Explore",
      detail: "EXPLORE",
    });
    expect(humanizeTag("explore market:AH")).toEqual({
      label: "Explore · AH",
      detail: "explore market:AH",
    });
  });

  it("maps p_model values and bare token", () => {
    expect(humanizeTag("p_model=0.55").label).toBe("Model p 55%");
    expect(humanizeTag("p_model=55").label).toBe("Model p 55%");
    expect(humanizeTag("p_model")).toEqual({
      label: "Model p",
      detail: "No p_model on ticket",
    });
  });

  it("maps thin", () => {
    const t = humanizeTag("thin");
    expect(t.label).toBe("Thin sample");
    expect(t.detail).toMatch(/caution|Low sample/i);
  });

  it("maps br_v2", () => {
    expect(humanizeTag("br_v2.0.0")).toEqual({
      label: "Bankroll rules v2",
      detail: "br_v2.0.0",
    });
    expect(humanizeTag("rules=br_v2.0.0").label).toBe("Bankroll rules v2");
  });

  it("passes through unknown tags", () => {
    expect(humanizeTag("CUSTOM_FLAG")).toEqual({ label: "CUSTOM_FLAG" });
  });
});
