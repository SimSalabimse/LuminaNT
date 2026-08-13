import { describe, it, expect } from "vitest";
import {
  normalizePortfolioSim,
  formatEvOnStake,
  formatVar,
  expectedEquityDisplay,
  softWarnFlags,
  resolveProposedTicketsPath,
  isStale,
  hasUsableSim,
} from "./portfolioSim";

describe("normalizePortfolioSim", () => {
  it("returns null for missing / empty", () => {
    expect(normalizePortfolioSim(null)).toBeNull();
    expect(normalizePortfolioSim(undefined)).toBeNull();
    expect(normalizePortfolioSim({})).toBeNull();
  });

  it("parses sample-shaped payload", () => {
    const raw = {
      schema: "portfolio_sim_v1",
      generated_at: "2026-08-11T18:54:20Z",
      advisory: true,
      n_trials: 5000,
      seed: 11,
      bankroll_context: {
        equity_nok: 624.15,
        proposed_stake_sum: 30,
      },
      tickets: [
        {
          match: "A - B",
          selection: "BTTS Yes",
          odds: 1.95,
          stake: 10,
          p_model: 0.56,
        },
      ],
      model: {
        sum_expected_pl: 3.46,
        sum_stake: 30,
        portfolio_ev_on_stake: 0.115333,
      },
      sim: {
        var_5pct: -30,
        cvar_5pct: -30,
        p_loss: 0.3816,
        mean_pl: 3.68,
      },
      equity_fan: {
        p05: 594.15,
        p50: 629.15,
        p95: 653.15,
        mean: 627.83,
      },
      summary_text: "MC n=5000",
    };
    const sim = normalizePortfolioSim(raw);
    expect(sim).not.toBeNull();
    expect(sim!.schema).toBe("portfolio_sim_v1");
    expect(sim!.tickets).toHaveLength(1);
    expect(sim!.sim?.var_5pct).toBe(-30);
    expect(sim!.sim?.p_loss).toBeCloseTo(0.3816);
    expect(sim!.model?.portfolio_ev_on_stake).toBeCloseTo(0.115333);
  });

  it("keeps sim null path usable via summary", () => {
    const sim = normalizePortfolioSim({
      schema: "portfolio_sim_v1",
      summary_text: "empty tickets",
      tickets: [],
      sim: null,
    });
    expect(sim).not.toBeNull();
    expect(sim!.sim).toBeNull();
    expect(hasUsableSim(sim)).toBe(true);
  });
});

describe("format helpers", () => {
  it("formats EV on stake as percent from fraction", () => {
    expect(formatEvOnStake(0.05605)).toBe("5.6%");
    expect(formatEvOnStake(0.115333)).toBe("11.5%");
    expect(formatEvOnStake(null)).toBe("—");
  });

  it("formats VaR signed", () => {
    // nb-NO may use Unicode minus (−) vs ASCII -
    expect(formatVar(-20)).toMatch(/[-−]20/);
    expect(formatVar(null)).toBe("—");
  });

  it("E[eq] only from equity_fan.mean", () => {
    expect(expectedEquityDisplay(null)).toBeNull();
    expect(
      expectedEquityDisplay({
        bankroll_context: { equity_nok: 600 },
        sim: { mean_pl: 10 },
        equity_fan: null,
      })
    ).toBeNull();
    const eq = expectedEquityDisplay({
      equity_fan: { mean: 627.8348 },
    });
    expect(eq).not.toBeNull();
    expect(eq).toMatch(/627/);
  });
});

describe("softWarnFlags", () => {
  it("flags P(loss) >= 0.50", () => {
    const flags = softWarnFlags({
      sim: { p_loss: 0.507, var_5pct: -20 },
      bankroll_context: { proposed_stake_sum: 20 },
    });
    expect(flags.some((f) => f.id === "high_p_loss")).toBe(true);
  });

  it("does not flag below threshold", () => {
    const flags = softWarnFlags({
      sim: { p_loss: 0.38, var_5pct: -10 },
      bankroll_context: { proposed_stake_sum: 30 },
    });
    expect(flags.some((f) => f.id === "high_p_loss")).toBe(false);
  });

  it("flags VaR ≈ full stake when var_5pct <= -stakeSum", () => {
    const flags = softWarnFlags({
      sim: { p_loss: 0.2, var_5pct: -30 },
      bankroll_context: { proposed_stake_sum: 30 },
    });
    expect(flags.some((f) => f.id === "var_full_stake")).toBe(true);
  });

  it("does not flag VaR full stake when stakeSum <= 0", () => {
    const flags = softWarnFlags({
      sim: { p_loss: 0.2, var_5pct: -30 },
      bankroll_context: { proposed_stake_sum: 0 },
    });
    expect(flags.some((f) => f.id === "var_full_stake")).toBe(false);
  });

  it("flags tail vs liquid and same-match multi", () => {
    const flags = softWarnFlags({
      sim: {
        p_loss: 0.2,
        var_5pct: -5,
        p_loss_gt_25pct_liquid: 0.03,
      },
      bankroll_context: { proposed_stake_sum: 30 },
      correlation: {
        mode: "independent",
        same_match_multi: { "A - B": ["sel1", "sel2"] },
      },
    });
    expect(flags.some((f) => f.id === "tail_liquid")).toBe(true);
    expect(flags.some((f) => f.id === "same_match")).toBe(true);
  });
});

describe("resolveProposedTicketsPath", () => {
  it("picks newest mtime; unstamped is peer only", () => {
    const outbox = [
      {
        name: "portfolio_proposed.json",
        is_dir: false,
        modified: "2026-08-10T10:00:00Z",
      },
      {
        name: "portfolio_proposed_2026-08-11.json",
        is_dir: false,
        modified: "2026-08-11T12:00:00Z",
      },
      {
        name: "portfolio_proposed_demo.json",
        is_dir: false,
        modified: "2026-08-12T12:00:00Z",
      },
    ];
    const r = resolveProposedTicketsPath(outbox, false);
    expect(r?.name).toBe("portfolio_proposed_2026-08-11.json");
    expect(r?.relPath).toBe("outbox/portfolio_proposed_2026-08-11.json");
  });

  it("excludes demo unless demoMode", () => {
    const outbox = [
      {
        name: "portfolio_proposed_demo.json",
        is_dir: false,
        modified: "2026-08-12T12:00:00Z",
      },
    ];
    expect(resolveProposedTicketsPath(outbox, false)).toBeNull();
    expect(resolveProposedTicketsPath(outbox, true)?.name).toBe(
      "portfolio_proposed_demo.json"
    );
  });
});

describe("isStale", () => {
  it("true when proposed mtime is >1h after sim generated_at", () => {
    expect(
      isStale(
        { generated_at: "2026-08-11T10:00:00Z" },
        "2026-08-11T12:00:00Z"
      )
    ).toBe(true);
    expect(
      isStale(
        { generated_at: "2026-08-11T12:00:00Z" },
        "2026-08-11T12:30:00Z"
      )
    ).toBe(false);
  });
});
