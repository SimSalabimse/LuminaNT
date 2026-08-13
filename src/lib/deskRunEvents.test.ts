import { describe, it, expect } from "vitest";
import {
  parseDeskRunEventsJsonl,
  lastRunEvents,
  currentStage,
  buildLastRunTimeline,
  extractNSeats,
  stageLabel,
  DESK_RUN_STAGE_ORDER,
} from "./deskRunEvents";

describe("deskRunEvents", () => {
  it("parses jsonl and groups last run", () => {
    const text = [
      JSON.stringify({
        ts: "t1",
        run_id: "run-a",
        stage: "start",
        status: "ok",
        detail: {},
      }),
      JSON.stringify({
        ts: "t2",
        run_id: "run-a",
        stage: "done",
        status: "ok",
        detail: {},
      }),
      JSON.stringify({
        ts: "t3",
        run_id: "run-b",
        stage: "start",
        status: "ok",
        detail: { from: "22:10" },
      }),
      JSON.stringify({
        ts: "t4",
        run_id: "run-b",
        stage: "collect",
        status: "ok",
        detail: { n_events: 19 },
        halt: false,
      }),
    ].join("\n");
    const all = parseDeskRunEventsJsonl(text);
    expect(all).toHaveLength(4);
    const last = lastRunEvents(all);
    expect(last).toHaveLength(2);
    expect(last[0].run_id).toBe("run-b");
    expect(currentStage(all)?.stage).toBe("collect");
    expect(currentStage(all)?.detail?.n_events).toBe(19);
  });

  it("empty and bad lines are safe", () => {
    expect(parseDeskRunEventsJsonl("")).toEqual([]);
    expect(parseDeskRunEventsJsonl("not-json\n")).toEqual([]);
    expect(currentStage([])).toBeNull();
  });

  it("builds last-run timeline with n_seats from research detail", () => {
    const all = parseDeskRunEventsJsonl(
      [
        JSON.stringify({
          ts: "t1",
          run_id: "r1",
          stage: "start",
          status: "ok",
          detail: {},
        }),
        JSON.stringify({
          ts: "t2",
          run_id: "r1",
          stage: "research",
          status: "ok",
          detail: { n_seats: 5, placeable: 2 },
        }),
        JSON.stringify({
          ts: "t3",
          run_id: "r1",
          stage: "done",
          status: "ok",
          detail: {},
        }),
      ].join("\n")
    );
    const tl = buildLastRunTimeline(all);
    expect(tl.runId).toBe("r1");
    expect(tl.nSeats).toBe(5);
    expect(tl.rows.map((r) => r.stage)).toEqual([
      "start",
      "research",
      "done",
    ]);
    expect(extractNSeats(all)).toBe(5);
    expect(stageLabel("place_these")).toBe("PLACE_THESE");
  });

  it("includes simulator stage between portfolio and auto_log", () => {
    const iPort = DESK_RUN_STAGE_ORDER.indexOf("portfolio");
    const iSim = DESK_RUN_STAGE_ORDER.indexOf("simulator");
    const iLog = DESK_RUN_STAGE_ORDER.indexOf("auto_log");
    expect(iSim).toBeGreaterThan(iPort);
    expect(iLog).toBeGreaterThan(iSim);
    expect(stageLabel("simulator")).toBe("Match simulator");
  });

  it("timeline shows simulator only when event present", () => {
    const all = parseDeskRunEventsJsonl(
      [
        JSON.stringify({
          ts: "t1",
          run_id: "r2",
          stage: "portfolio",
          status: "ok",
          detail: {},
        }),
        JSON.stringify({
          ts: "t2",
          run_id: "r2",
          stage: "simulator",
          status: "skipped",
          detail: { reason: "triggers_not_met" },
        }),
        JSON.stringify({
          ts: "t3",
          run_id: "r2",
          stage: "done",
          status: "ok",
          detail: {},
        }),
      ].join("\n")
    );
    const tl = buildLastRunTimeline(all);
    expect(tl.rows.map((r) => r.stage)).toEqual([
      "portfolio",
      "simulator",
      "done",
    ]);
    expect(tl.rows.find((r) => r.stage === "simulator")?.status).toBe(
      "skipped"
    );
  });
});
