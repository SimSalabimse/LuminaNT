/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { emptyOddsCollection } from "@/lib/odds";
import { useAppStore } from "@/stores/app-store";
import { useDataStore } from "@/stores/data-store";
import type { Bet, CommandResult, OddsLine, TrackerSnapshot } from "@/types";
import { Dashboard } from "./Dashboard";

vi.mock("@/lib/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tauri")>();
  return { ...actual, isTauri: () => true };
});

vi.mock("echarts-for-react", () => ({
  default: () => <div data-testid="home-equity-chart">era-chart</div>,
}));

const here = dirname(fileURLToPath(import.meta.url));

const PLACE_MD = `| # | bet_id | Match | Selection | Odds | Stake NOK | EV | Grade |
|---|--------|-------|-----------|------|-----------|----|-------|
| 1 | b1 | Viking vs Sandefjord | Viking | 1.28 | 10 | 0.04 | B |

## Notes
- Viking vs Sandefjord / Viking: bet_id=b1; p_model=0.62
`;

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "match" | "result">
): Bet {
  return {
    bet_id: partial.bet_id,
    date: partial.date ?? "2026-08-13",
    match: partial.match,
    selection: partial.selection ?? "Viking",
    decimal_odds: partial.decimal_odds ?? 1.28,
    stake_nok: partial.stake_nok ?? 10,
    result: partial.result,
    p_l_nok: partial.p_l_nok ?? 0,
    payout_nok: partial.payout_nok ?? 0,
    sport: partial.sport ?? "Football",
    market_type: partial.market_type ?? "Vinner",
    odds_band: partial.odds_band ?? "",
    research_grade: partial.research_grade ?? "",
    phase: partial.phase ?? "",
    notes: partial.notes ?? "",
    source: partial.source ?? "",
    created_at: partial.created_at ?? "",
    updated_at: partial.updated_at ?? "",
    event_id: partial.event_id,
  };
}

function line(
  partial: Partial<OddsLine> & Pick<OddsLine, "event_id" | "market" | "selection">
): OddsLine {
  return {
    id:
      partial.id ??
      `${partial.event_id}|${partial.market}|${partial.selection}|${partial.decimal_odds ?? 2}`,
    event_id: partial.event_id,
    match: partial.match ?? "Viking vs Sandefjord",
    home: partial.home ?? "Viking",
    away: partial.away ?? "Sandefjord",
    sport: partial.sport ?? "Football",
    league: partial.league ?? "Eliteserien",
    kickoff: partial.kickoff ?? "2026-08-13 18:00",
    kickoff_iso: partial.kickoff_iso ?? "2026-08-13T18:00:00+02:00",
    market: partial.market,
    selection: partial.selection,
    selection_label:
      partial.selection_label ?? `${partial.market}: ${partial.selection}`,
    decimal_odds: partial.decimal_odds ?? 2,
    implied_prob: partial.implied_prob ?? 0.5,
  };
}

function snapshot(partial: Partial<TrackerSnapshot> = {}): TrackerSnapshot {
  return {
    meta: {
      repo_root: "D:/tracker",
      valid: true,
      reasons: [],
      bets_path: "data/bets.csv",
      loaded_at: "2026-08-13T12:00:00Z",
    },
    host_kind: "export",
    bankroll: { equity_nok: 512, baseline_nok: 500 },
    phase: { phase_id: "1A" },
    risk: {
      equity_nok: 512,
      can_bet: true,
      unit_size_nok: 10,
      open_pending_risk_nok: 10,
      remaining_risk_nok: 40,
      regime_open_risk_cap_nok: 50,
    },
    status_md: "",
    config_raw: "",
    bets_csv: "",
    edges: [],
    learning: {},
    learning_history: [],
    edges_summary_md: "",
    phase_plan_md: "",
    bankroll_plan_md: "",
    evidence: [],
    inbox: [],
    outbox: [],
    place_these: PLACE_MD,
    git: {
      is_repo: true,
      branch: "main",
      dirty: false,
      ahead: 0,
      behind: 0,
      remote: "",
      last_commit: "",
      last_commit_msg: "",
      summary: "main · clean",
    },
    ...partial,
  };
}

const vikingLines = [
  line({ event_id: "demo-1", market: "Vinner", selection: "Viking", decimal_odds: 1.28 }),
  line({
    event_id: "demo-1",
    market: "Vinner",
    selection: "Uavgjort",
    decimal_odds: 5.2,
  }),
  line({
    event_id: "demo-1",
    market: "Vinner",
    selection: "Sandefjord",
    decimal_odds: 8.1,
  }),
];

function okResult(args: string[]): CommandResult {
  return {
    ok: true,
    exit_code: 0,
    stdout: "",
    stderr: "",
    command: args.join(" "),
  };
}

function assertMutatorArgv(args: string[]) {
  expect(args[0] === "place-ack" || args[0] === "abandon").toBe(true);
  expect(args.join(" ")).not.toMatch(/append_pending|recommend/);
  if (args[0] !== "place-ack") return;
  expect(args[1]).toBe("--ids");
  expect(args[2]).toBeTruthy();
  const rest = args.slice(3);
  for (let i = 0; i < rest.length; i += 2) {
    expect(rest[i] === "--odds" || rest[i] === "--stake").toBe(true);
    expect(rest[i + 1]).toBeTruthy();
    expect(String(rest[i + 1]).startsWith("--")).toBe(false);
  }
}

function seed(opts?: {
  placeThese?: string;
  bets?: Bet[];
  lines?: OddsLine[];
  overridesEnabled?: boolean;
}) {
  const runNt = vi.fn(async (args: string[]) => okResult(args));
  const probeNtHelp = vi.fn(async () => opts?.overridesEnabled ?? false);
  useAppStore.getState().patchSettings({ demoMode: false, autoWatch: false });
  useDataStore.setState({
    snapshot: snapshot({
      place_these: opts?.placeThese ?? PLACE_MD,
    }),
    bets:
      opts?.bets ?? [
        bet({
          bet_id: "b1",
          match: "Viking vs Sandefjord",
          selection: "Viking",
          result: "Pending",
          event_id: "demo-1",
        }),
      ],
    odds: {
      ...emptyOddsCollection(),
      lines: opts?.lines ?? vikingLines,
      n_lines: (opts?.lines ?? vikingLines).length,
      n_events: 1,
    },
    refreshing: false,
    ntOverridesEnabled: opts?.overridesEnabled ?? false,
    runNt,
    probeNtHelp,
  });
  return runNt;
}

function renderHome() {
  return render(
    <TooltipProvider delayDuration={0}>
      <Dashboard />
    </TooltipProvider>
  );
}

describe("Dashboard Home mutators", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (q: string) => ({
        matches: false,
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(window, "prompt").mockReturnValue("not_placed");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useDataStore.setState({ snapshot: null, bets: [], refreshing: false });
  });

  it("Home source + tree have no append_pending / recommend", () => {
    const files = [
      resolve(here, "Dashboard.tsx"),
      resolve(here, "../components/gold/FeaturedEventCard.tsx"),
      resolve(here, "../components/gold/PlaceAckConsole.tsx"),
      resolve(here, "../components/gold/TicketReasoningCard.tsx"),
      resolve(here, "../components/gold/PlaceAckOverrideDialog.tsx"),
      resolve(here, "../lib/placeAckArgv.ts"),
    ];
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      expect(src).not.toMatch(/append_pending/);
      expect(src).not.toMatch(/\brecommend\b/);
    }
    const dash = readFileSync(resolve(here, "Dashboard.tsx"), "utf8");
    expect(dash).not.toMatch(/simEv/);
    expect(dash).not.toMatch(/buildDeskInsights/);
    expect(dash).not.toMatch(/DeskInsightStrip/);

    seed();
    const { container } = renderHome();
    const html = container.innerHTML.toLowerCase();
    expect(html).not.toContain("append_pending");
    expect(html).not.toMatch(/\brecommend\b/);
    expect(html).not.toContain("sim ev");
    expect(html).not.toContain("confirm stake");
    expect(screen.queryByText(/confirm stake/i)).toBeNull();
    expect(screen.queryByText(/deposit/i)).toBeNull();
    expect(screen.queryByText(/vip/i)).toBeNull();
  });

  it("runNt is only place-ack / abandon", async () => {
    const runNt = seed();
    renderHome();

    const ackButtons = screen.getAllByRole("button", { name: "Place-ack" });
    expect(ackButtons.length).toBeGreaterThan(0);
    fireEvent.click(ackButtons[0]);
    expect(window.confirm).not.toHaveBeenCalled();
    const dlg = await screen.findByTestId("place-ack-override-dialog");
    fireEvent.click(within(dlg).getByRole("button", { name: "Place-ack" }));
    expect(window.confirm).toHaveBeenCalled();
    const confirmMsg = String(vi.mocked(window.confirm).mock.calls[0]?.[0] ?? "");
    expect(confirmMsg).toContain("I placed this on NT.");
    expect(confirmMsg).toContain("Place-ack b1?");
    expect(confirmMsg).toContain("Logged 1.28 / 10 NOK");
    expect(confirmMsg).toContain("NT     1.28 / 10 NOK");

    await vi.waitFor(() => expect(runNt).toHaveBeenCalled());
    expect(runNt).toHaveBeenCalledWith(["place-ack", "--ids", "b1"], {
      skipConfirm: true,
    });

    await vi.waitFor(() => {
      const drop = screen.getAllByRole("button", { name: "Drop" })[0] as HTMLButtonElement;
      expect(drop.disabled).toBe(false);
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Drop" })[0]);
    await vi.waitFor(() => expect(runNt).toHaveBeenCalledTimes(2));
    expect(runNt).toHaveBeenCalledWith(
      ["abandon", "--ids", "b1", "--reason", "not_placed"],
      { skipConfirm: true }
    );

    for (const [args] of runNt.mock.calls) {
      assertMutatorArgv(args);
    }
  });

  it("WHY THESE empty copy has no recommend and omits the count", () => {
    seed({ placeThese: "# PLACE_THESE\n\nNO BETS\n", bets: [], lines: [] });
    renderHome();
    expect(screen.getByText(/why these/i)).toBeTruthy();
    expect(
      screen.getByText(
        "No PLACE_THESE, Pending, or today's Confirmed tickets on this snapshot."
      ).textContent
    ).not.toMatch(/\brecommend/i);
    expect(screen.queryByTestId("ticket-reasoning-count")).toBeNull();
    expect(screen.queryByText("1 of 1")).toBeNull();
    expect(screen.queryByText(/desk-run insights/i)).toBeNull();
  });

  it("WHY THESE header is n of 4", () => {
    seed();
    renderHome();
    expect(screen.getByTestId("ticket-reasoning-count").textContent).toBe(
      "1 of 4"
    );
    expect(screen.queryByText("1 of 1")).toBeNull();
    expect(screen.queryByText("3 of 4")).toBeNull();
  });

  it("adds --odds / --stake after --ids only when dirty", async () => {
    const runNt = seed({ overridesEnabled: true });
    renderHome();
    fireEvent.click(screen.getAllByRole("button", { name: "Place-ack" })[0]);
    const dlg = await screen.findByTestId("place-ack-override-dialog");
    fireEvent.change(within(dlg).getByLabelText("NT odds"), {
      target: { value: "1.35" },
    });
    fireEvent.change(within(dlg).getByLabelText("NT stake NOK"), {
      target: { value: "20" },
    });
    fireEvent.click(within(dlg).getByRole("button", { name: "Place-ack" }));
    const confirmMsg = String(vi.mocked(window.confirm).mock.calls[0]?.[0] ?? "");
    expect(confirmMsg).toContain("Logged 1.28 / 10 NOK");
    expect(confirmMsg).toContain("NT     1.35 / 20 NOK");
    await vi.waitFor(() => expect(runNt).toHaveBeenCalled());
    expect(runNt).toHaveBeenCalledWith(
      ["place-ack", "--ids", "b1", "--odds", "1.35", "--stake", "20"],
      { skipConfirm: true }
    );
    assertMutatorArgv(runNt.mock.calls[0][0]);
  });

  it("does not add flags when extra-dp ledger values match the 2dp seed", async () => {
    const runNt = seed({
      overridesEnabled: true,
      bets: [
        bet({
          bet_id: "b1",
          match: "Viking vs Sandefjord",
          selection: "Viking",
          result: "Pending",
          event_id: "demo-1",
          decimal_odds: 1.289,
          stake_nok: 10.004,
        }),
      ],
    });
    renderHome();
    fireEvent.click(screen.getAllByRole("button", { name: "Place-ack" })[0]);
    const dlg = await screen.findByTestId("place-ack-override-dialog");
    fireEvent.click(within(dlg).getByRole("button", { name: "Place-ack" }));
    await vi.waitFor(() => expect(runNt).toHaveBeenCalled());
    expect(runNt).toHaveBeenCalledWith(["place-ack", "--ids", "b1"], {
      skipConfirm: true,
    });
    assertMutatorArgv(runNt.mock.calls[0][0]);
  });

  it("disables primary when NT odds/stake are empty", async () => {
    seed({ overridesEnabled: true });
    renderHome();
    fireEvent.click(screen.getAllByRole("button", { name: "Place-ack" })[0]);
    const dlg = await screen.findByTestId("place-ack-override-dialog");
    fireEvent.change(within(dlg).getByLabelText("NT odds"), {
      target: { value: "" },
    });
    expect(
      (within(dlg).getByRole("button", { name: "Place-ack" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(useDataStore.getState().runNt).not.toHaveBeenCalled();
  });

  it("Featured Place-ack opens the same dialog (no id-only path)", async () => {
    const runNt = seed({
      placeThese: "# PLACE_THESE\n\nNO BETS\n",
      lines: [],
      bets: [
        bet({
          bet_id: "b1",
          match: "Viking vs Sandefjord",
          selection: "Viking",
          result: "Pending",
          event_id: "demo-1",
        }),
      ],
    });
    renderHome();
    expect(screen.queryByTestId("place-ack-console")).toBeNull();
    const feat = screen.getByTestId("featured-event");
    fireEvent.click(within(feat).getByRole("button", { name: "Place-ack" }));
    expect(await screen.findByTestId("place-ack-override-dialog")).toBeTruthy();
    expect(runNt).not.toHaveBeenCalled();
  });

  it("does not render the console when PLACE_THESE is empty", () => {
    seed({ placeThese: "# PLACE_THESE\n\nNO BETS\n", bets: [], lines: [] });
    renderHome();
    expect(screen.queryByTestId("place-ack-console")).toBeNull();
    expect(screen.queryByLabelText("Place-ack console")).toBeNull();
  });

  it("1X2 tiles are inert and stake chips are display-only", () => {
    seed();
    renderHome();

    const feat = screen.getByTestId("featured-event");
    expect(feat.textContent).not.toMatch(/EV\s|ev\s0/);
    for (const btn of within(feat).queryAllByRole("button")) {
      expect(["1", "X", "2"]).not.toContain((btn.textContent || "").trim());
    }

    const consoleEl = screen.getByTestId("place-ack-console");
    const chips = consoleEl.querySelector("[aria-disabled='true']");
    expect(chips).toBeTruthy();
    expect(chips?.className).toContain("pointer-events-none");
  });
});
