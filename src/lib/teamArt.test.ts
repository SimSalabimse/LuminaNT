import { describe, expect, it } from "vitest";
import { thumbnailFromWiki, wikiSearchQuery } from "./teamArt";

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
