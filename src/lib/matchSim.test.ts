import { describe, expect, it } from "vitest";
import {
  dataQualityBadge,
  formatProb,
  hasUsableMatchSim,
  normalizeMatchSim,
} from "./matchSim";

describe("matchSim", () => {
  it("normalize empty → null", () => {
    expect(normalizeMatchSim(null)).toBeNull();
    expect(normalizeMatchSim({})).toBeNull();
  });

  it("normalize v2 payload", () => {
    const ms = normalizeMatchSim({
      schema: "match_sim_v2",
      matches: [
        {
          match_id: "abc",
          match: "A vs B",
          data_quality: "full",
          goals: {
            lambda_home: 1.5,
            lambda_away: 1.1,
            markets: { "1x2": { home: 0.45, draw: 0.28, away: 0.27 } },
          },
          corners: null,
          cards: null,
          player_props: null,
        },
      ],
      n_ok: 1,
    });
    expect(ms).not.toBeNull();
    expect(hasUsableMatchSim(ms)).toBe(true);
    expect(ms!.matches![0].goals?.markets?.["1x2"]?.home).toBe(0.45);
  });

  it("quality badges", () => {
    expect(dataQualityBadge("full").tone).toBe("ok");
    expect(dataQualityBadge("prior_only").tone).toBe("bad");
    expect(formatProb(0.512)).toBe("51.2%");
    expect(formatProb(null)).toBe("—");
  });
});
