import { describe, expect, it } from "vitest";
import {
  hasExploreFlag,
  mayUpdateEdgesFromLearn,
  parseCat,
  parseEvFromNotes,
  parseExplore,
  parseLearn,
  parseNoWebResult,
  parseResultSources,
  parseSources,
} from "./notesTokens";

describe("parseCat", () => {
  it("reads cat= token", () => {
    expect(parseCat("cat=HUB EV=0.04")).toBe("HUB");
    expect(parseCat("p_model=0.55; cat=TOTALS; explore=thin")).toBe("TOTALS");
    expect(parseCat("cat=BB_TOTALS")).toBe("BB_TOTALS");
  });

  it("is case-insensitive on key", () => {
    expect(parseCat("CAT=CS structure=single")).toBe("CS");
  });

  it("returns null when missing or empty", () => {
    expect(parseCat("")).toBeNull();
    expect(parseCat("EV=0.03 explore=zero")).toBeNull();
    expect(parseCat("cat= ")).toBeNull();
  });
});

describe("parseEvFromNotes", () => {
  it("reads fraction and percent forms", () => {
    expect(parseEvFromNotes("cat=HUB EV=0.04")).toBe(0.04);
    expect(parseEvFromNotes("EV=+4%")).toBe(0.04);
    expect(parseEvFromNotes("ev=-2.5")).toBe(-0.025);
  });

  it("returns null when missing", () => {
    expect(parseEvFromNotes("")).toBeNull();
    expect(parseEvFromNotes("cat=HUB")).toBeNull();
  });
});

describe("parseSources", () => {
  it("reads research sources pipe or comma URLs", () => {
    expect(
      parseSources(
        "sources=https://a.example/m1|https://b.example/m2; cat=HUB"
      )
    ).toEqual(["https://a.example/m1", "https://b.example/m2"]);
    expect(
      parseSources("sources=https://a.example/m1,https://b.example/m2")
    ).toEqual(["https://a.example/m1", "https://b.example/m2"]);
  });

  it("ignores result_sources and non-URLs", () => {
    expect(
      parseSources("result_sources=https://settle.example/m; learn=monitor")
    ).toEqual([]);
    expect(parseSources("sources=x")).toEqual([]);
    expect(parseSources("")).toEqual([]);
  });
});

describe("parseExplore", () => {
  it("reads zero and thin", () => {
    expect(parseExplore("explore=zero cat=HUB")).toBe("zero");
    expect(parseExplore("foo explore=thin bar")).toBe("thin");
  });

  it("ignores unknown values and bare EXPLORE", () => {
    expect(parseExplore("explore=maybe")).toBeNull();
    expect(parseExplore("EXPLORE stake_rec=1")).toBeNull();
  });

  it("hasExploreFlag catches bare EXPLORE", () => {
    expect(hasExploreFlag("EXPLORE cat=HUB")).toBe(true);
    expect(hasExploreFlag("explore=thin")).toBe(true);
    expect(hasExploreFlag("cat=HUB only")).toBe(false);
  });
});

describe("parseLearn / result_sources / NO_WEB_RESULT", () => {
  it("reads learn= tokens", () => {
    expect(parseLearn("learn=process_miss cat=HUB")).toBe("process_miss");
    expect(parseLearn("**learn=** | `unforeseeable`")).toBe("unforeseeable");
    expect(parseLearn("learn=mixed")).toBe("mixed");
    expect(parseLearn("learn=monitor")).toBe("monitor");
  });

  it("rejects unknown learn values", () => {
    expect(parseLearn("learn=maybe")).toBeNull();
    expect(parseLearn("EV=0.03")).toBeNull();
  });

  it("parses result_sources pipe URLs", () => {
    const s =
      "result_sources=https://a.example/m1|https://b.example/m2; learn=monitor";
    expect(parseResultSources(s)).toEqual([
      "https://a.example/m1",
      "https://b.example/m2",
    ]);
    expect(parseResultSources("no sources here")).toBeNull();
  });

  it("parses NO_WEB_RESULT", () => {
    expect(parseNoWebResult("NO_WEB_RESULT=timeout learn=monitor")).toBe(
      "timeout"
    );
    expect(parseNoWebResult("sources=https://x")).toBeNull();
  });

  it("mayUpdateEdges only process_miss and mixed", () => {
    expect(mayUpdateEdgesFromLearn("process_miss")).toBe(true);
    expect(mayUpdateEdgesFromLearn("mixed")).toBe(true);
    expect(mayUpdateEdgesFromLearn("unforeseeable")).toBe(false);
    expect(mayUpdateEdgesFromLearn("monitor")).toBe(false);
    expect(mayUpdateEdgesFromLearn(null)).toBe(false);
  });
});
