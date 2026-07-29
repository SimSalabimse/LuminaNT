import { describe, it, expect } from "vitest";
import {
  parseDeskRunEventsJsonl,
  lastRunEvents,
  currentStage,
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
});
