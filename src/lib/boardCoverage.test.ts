import { describe, expect, it } from "vitest";
import {
  parseBoardCoverageJson,
  parseBoardCoverageMd,
  pickLatestBoardCoverageFile,
  topFamilyEntries,
} from "./boardCoverage";

describe("boardCoverage", () => {
  it("parses JSON coverage shape", () => {
    const cov = parseBoardCoverageJson(
      JSON.stringify({
        n_events: 40,
        n_research_seats: 6,
        rich_board: true,
        family_counts: { TOTALS: 59, HUB: 10, ExactSets: 8 },
        seat_plan: [
          { id: "A", role: "structure_balance", n_events: 7 },
          { id: "B", role: "football", n_events: 7 },
        ],
        has_football: true,
      }),
      "outbox/board_coverage_x.json"
    );
    expect(cov.source).toBe("json");
    expect(cov.n_events).toBe(40);
    expect(cov.n_research_seats).toBe(6);
    expect(cov.rich_board).toBe(true);
    expect(cov.seats).toHaveLength(2);
    expect(cov.seats[0].role).toBe("structure_balance");
    expect(topFamilyEntries(cov.family_counts, 2)[0][0]).toBe("TOTALS");
  });

  it("parses markdown bullets and seat plan", () => {
    const md = `
# Board Coverage Map
- **n_events:** 12
- **rich_board:** True
- **n_research_seats (N):** 3
- **has_football:** True

## Seat plan
- **Seat A** \`structure_balance\` — 4 events — sports=['Football']
- **Seat B** \`football\` — 4 events
- **Seat C** \`general\` — 4 events
`;
    const cov = parseBoardCoverageMd(md, "outbox/board_coverage_x.md");
    expect(cov.n_events).toBe(12);
    expect(cov.n_research_seats).toBe(3);
    expect(cov.rich_board).toBe(true);
    expect(cov.seats.map((s) => s.id)).toEqual(["A", "B", "C"]);
  });

  it("picks latest json over md", () => {
    const f = pickLatestBoardCoverageFile([
      {
        name: "board_coverage_20260806_1000.md",
        path: "/o/board_coverage_20260806_1000.md",
        modified: "2026-08-06T10:00:00Z",
      },
      {
        name: "board_coverage_20260806_1000.json",
        path: "/o/board_coverage_20260806_1000.json",
        modified: "2026-08-06T10:00:00Z",
      },
      {
        name: "PLACE_THESE.md",
        path: "/o/PLACE_THESE.md",
        modified: "2026-08-06T11:00:00Z",
      },
    ]);
    expect(f?.name).toBe("board_coverage_20260806_1000.json");
  });

  it("empty when no coverage files", () => {
    expect(pickLatestBoardCoverageFile([])).toBeNull();
    expect(parseBoardCoverageJson("").source).toBe("none");
  });
});
