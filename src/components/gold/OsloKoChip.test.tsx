/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { extract1x2 } from "@/lib/odds";
import type { OddsLine } from "@/types";
import { InertOneXTwo } from "./FeaturedEventCard";
import { OsloKoChip } from "./OsloKoChip";

function makeLine(
  partial: Partial<OddsLine> &
    Pick<OddsLine, "event_id" | "market" | "selection">
): OddsLine {
  return {
    id:
      partial.id ??
      `${partial.event_id}|${partial.market}|${partial.selection}|${partial.decimal_odds ?? 2}`,
    event_id: partial.event_id,
    match: partial.match ?? "A vs B",
    home: partial.home ?? "A",
    away: partial.away ?? "B",
    sport: partial.sport ?? "Football",
    league: partial.league ?? "Test",
    kickoff: partial.kickoff ?? "",
    kickoff_iso: partial.kickoff_iso ?? "",
    market: partial.market,
    selection: partial.selection,
    selection_label:
      partial.selection_label ?? `${partial.market}: ${partial.selection}`,
    decimal_odds: partial.decimal_odds ?? 2.0,
    implied_prob: partial.implied_prob ?? 0.5,
  };
}

describe("InertOneXTwo fallback", () => {
  it("renders O/U kicker + odds when extract1x2 misses", () => {
    const line = makeLine({
      event_id: "e1",
      market: "Totalt antall mål - Over/Under 2.5",
      selection: "Over 2.5",
      decimal_odds: 1.85,
    });
    expect(extract1x2([line])).toEqual({});
    render(<InertOneXTwo oneXTwo={{}} fallback={line} />);
    expect(screen.getByText("Over 2.5")).toBeTruthy();
    expect(screen.getByText("1.85")).toBeTruthy();
    expect(screen.queryByText("1")).toBeNull();
    expect(screen.queryByText("X")).toBeNull();
    expect(screen.queryByText("2")).toBeNull();
  });

  it("renders 1/2 tiles for Vinner names, not the fallback kicker", () => {
    const lines = [
      makeLine({
        event_id: "e6",
        market: "Vinner",
        selection: "Sinner",
        home: "Sinner",
        away: "Alcaraz",
        sport: "Tennis",
        decimal_odds: 1.58,
      }),
      makeLine({
        event_id: "e6",
        market: "Vinner",
        selection: "Alcaraz",
        home: "Sinner",
        away: "Alcaraz",
        sport: "Tennis",
        decimal_odds: 2.38,
      }),
    ];
    render(
      <InertOneXTwo oneXTwo={extract1x2(lines)} fallback={lines[0]} />
    );
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("1.58")).toBeTruthy();
    expect(screen.getByText("2.38")).toBeTruthy();
    expect(screen.queryByText("Sinner")).toBeNull();
    expect(screen.queryByText("Alcaraz")).toBeNull();
  });
});

describe("OsloKoChip", () => {
  it("parses naive kickoff (no iso) as two-line TODAY / 18:00", () => {
    const { container } = render(
      <OsloKoChip
        kickoffIso="2026-08-14 18:00"
        now={new Date("2026-08-14T12:00:00+02:00")}
      />
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain("min-w-[96px]");
    expect(root.textContent).toContain("TODAY");
    expect((root.textContent || "").replace(".", ":")).toContain("18:00");
  });

  it("shows an unclipped em dash when kickoff is missing", () => {
    const { container } = render(<OsloKoChip kickoffIso="" />);
    expect(container.textContent).toBe("—");
    expect(container.querySelector(".truncate")).toBeNull();
  });
});
