import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  composeCrestRgba,
  isRefusedWikiThumb,
  isRefusedWikiTitle,
  parseWikiHits,
  resolveEntityArt,
  teamArtCacheKey,
  thumbnailFromWiki,
  wikiApiUrl,
  wikiCandidates,
  wikiSearchQuery,
} from "./teamArt";

const here = dirname(fileURLToPath(import.meta.url));

describe("wikiSearchQuery", () => {
  it("maps UCL shorthand to the UEFA title", () => {
    expect(wikiSearchQuery("league", "Champions League")).toBe(
      "UEFA Champions League"
    );
    expect(wikiSearchQuery("league", "Norge - Eliteserien")).toBe(
      "Eliteserien"
    );
  });

  it("aliases known clubs instead of a generic football suffix", () => {
    expect(wikiSearchQuery("team", "Bayern Munich")).toBe("FC Bayern Munich");
    expect(wikiSearchQuery("team", "Viking")).toBe("Viking FK");
  });

  it("appends football for unknown clubs", () => {
    expect(wikiSearchQuery("team", "Some Unknown United")).toBe(
      "Some Unknown United football"
    );
  });
});

describe("wikiCandidates", () => {
  it("adds F.C. / FK / raw when the primary ends with football", () => {
    expect(wikiCandidates("team", "Some Unknown United")).toEqual([
      "Some Unknown United football",
      "Some Unknown United F.C.",
      "Some Unknown United FK",
      "Some Unknown United",
    ]);
  });

  it("does not grow extras for aliased clubs", () => {
    expect(wikiCandidates("team", "Viking")).toEqual(["Viking FK"]);
  });

  it("adds a tennis suffix for players", () => {
    expect(wikiCandidates("player", "Ruud", "Tennis")).toEqual([
      "Ruud",
      "Ruud tennis",
    ]);
  });

  it("adds a UFC suffix for combat players", () => {
    expect(wikiCandidates("player", "Adesanya", "UFC")).toEqual([
      "Adesanya",
      "Adesanya UFC",
    ]);
  });
});

describe("wikiApiUrl", () => {
  it("requests three hits at 320px", () => {
    const url = wikiApiUrl("Viking FK");
    expect(url).toContain("gsrlimit=3");
    expect(url).toContain("pithumbsize=320");
  });
});

describe("thumbnailFromWiki", () => {
  it("returns the first https thumbnail", () => {
    expect(
      thumbnailFromWiki({
        query: {
          pages: {
            "1": {
              thumbnail: {
                source:
                  "https://upload.wikimedia.org/wikipedia/en/thumb/x/x.png",
              },
            },
          },
        },
      })
    ).toContain("upload.wikimedia.org");
  });

  it("returns null when missing", () => {
    expect(thumbnailFromWiki({})).toBeNull();
  });
});

describe("flag refuse", () => {
  it("refuses flag titles and Flag_of_ thumbs", () => {
    expect(isRefusedWikiTitle("Flag of Italy", "team")).toBe(true);
    expect(isRefusedWikiTitle("Flag of Italy", "league")).toBe(true);
    expect(isRefusedWikiTitle("List of Italian football clubs", "team")).toBe(
      true
    );
    expect(isRefusedWikiTitle("Eliteserien", "league")).toBe(false);
    expect(
      isRefusedWikiThumb(
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Flag_of_Italy.svg/320px-Flag_of_Italy.svg.png"
      )
    ).toBe(true);
    expect(
      isRefusedWikiThumb(
        "https://upload.wikimedia.org/wikipedia/en/thumb/x/x.png"
      )
    ).toBe(false);
  });

  it("returns no accepted hit for a flag-only wiki page", () => {
    const hits = parseWikiHits({
      query: {
        pages: {
          "12": {
            pageid: 12,
            index: 1,
            title: "Flag of Italy",
            thumbnail: {
              source:
                "https://upload.wikimedia.org/wikipedia/commons/0/03/Flag_of_Italy.svg",
            },
          },
        },
      },
    });
    const accepted = hits.filter(
      (h) =>
        !isRefusedWikiTitle(h.title, "team") && !isRefusedWikiThumb(h.thumbUrl)
    );
    expect(accepted).toEqual([]);
  });
});

describe("teamArtCacheKey", () => {
  it("starts with v3:", () => {
    expect(teamArtCacheKey("team", "Viking", "Football")).toMatch(/^v3:/);
    expect(teamArtCacheKey("league", "Eliteserien")).toBe(
      "v3:league:eliteserien||0"
    );
  });
});

describe("TeamMark chrome", () => {
  it("has no cream or white plate fills", () => {
    const src = readFileSync(
      join(here, "../components/gold/TeamMark.tsx"),
      "utf8"
    );
    expect(src).not.toMatch(/#F3EAD4/i);
    expect(src).not.toMatch(/#FFFFFF/i);
  });
});

function whiteBackedMark(
  w: number,
  h: number,
  mark: number
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 252;
    data[i * 4 + 1] = 250;
    data[i * 4 + 2] = 248;
    data[i * 4 + 3] = 255;
  }
  const x0 = Math.floor((w - mark) / 2);
  const y0 = Math.floor((h - mark) / 2);
  for (let y = y0; y < y0 + mark; y++) {
    for (let x = x0; x < x0 + mark; x++) {
      const i = (y * w + x) * 4;
      data[i] = 180;
      data[i + 1] = 24;
      data[i + 2] = 32;
      data[i + 3] = 255;
    }
  }
  return data;
}

describe("composeCrest", () => {
  it("accepts a white-backed mark after bbox crop when opaque ≥ 20%", () => {
    const w = 120;
    const h = 120;
    const mark = 28;
    const result = composeCrestRgba(whiteBackedMark(w, h, mark), w, h);
    expect(result).not.toBeNull();
    expect(result!.opaqueFraction).toBeGreaterThanOrEqual(0.2);
    expect(result!.dataUrl).toMatch(/^data:image\/png/);
    expect(result!.width).toBeLessThan(w);
    expect(result!.height).toBeLessThan(h);
  });

  it("refuses an all-white field", () => {
    const w = 32;
    const h = 32;
    const data = new Uint8ClampedArray(w * h * 4);
    data.fill(255);
    expect(composeCrestRgba(data, w, h)).toBeNull();
  });
});

describe("resolveEntityArt cascade", () => {
  const store = new Map<string, string>();

  afterEach(() => {
    vi.unstubAllGlobals();
    store.clear();
  });

  function stubLs(): void {
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  }

  it("tries later candidates after a thrown query and does not persist a miss", async () => {
    stubLs();
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string | URL) => {
      seen.push(String(url));
      if (seen.length === 1) throw new Error("flaky");
      return {
        ok: true,
        json: async () => ({ query: { pages: {} } }),
      };
    });
    const url = await resolveEntityArt("Some Unknown United", "team");
    expect(url).toBeNull();
    expect(seen.length).toBeGreaterThan(1);
    expect(store.get("luminant.teamArt.v3")).toBeUndefined();
  });

  it("keeps the in-session cache when localStorage setItem always throws", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("SecurityError");
      },
    });
    const seen: string[] = [];
    vi.stubGlobal("fetch", async () => {
      seen.push("q");
      return { ok: true, json: async () => ({ query: { pages: {} } }) };
    });
    const name = "Quota Club";
    await resolveEntityArt(name, "team", "Football");
    const afterFirst = seen.length;
    expect(afterFirst).toBeGreaterThan(0);
    await resolveEntityArt(name, "team", "Football");
    expect(seen.length).toBe(afterFirst);
  });

  it("persists a miss only after a clean empty cascade", async () => {
    stubLs();
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({ query: { pages: {} } }),
    }));
    const name = "Empty Club XYZ";
    await resolveEntityArt(name, "team", "Football");
    const raw = store.get("luminant.teamArt.v3");
    expect(raw).toBeTruthy();
    const obj = JSON.parse(raw!) as Record<string, { miss?: boolean }>;
    expect(obj[teamArtCacheKey("team", name, "Football")]?.miss).toBe(true);
  });
});
