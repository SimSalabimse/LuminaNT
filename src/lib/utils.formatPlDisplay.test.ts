/**
 * Presentation-only P/L: open-risk shows em dash, not 0,00.
 */
import { describe, expect, it } from "vitest";
import { formatNokPlain, formatPlDisplay, plColor } from "./utils";

describe("formatPlDisplay", () => {
  it("Pending shows em dash, not 0,00", () => {
    const d = formatPlDisplay("Pending", 0);
    expect(d.text).toBe("—");
    expect(d.className).toBe("text-muted-foreground");
    expect(d.pending).toBe(true);
  });

  it("ConfirmedPlaced shows em dash even if pl is non-zero in ledger", () => {
    const d = formatPlDisplay("ConfirmedPlaced", 12.5);
    expect(d.text).toBe("—");
    expect(d.pending).toBe(true);
  });

  it("normalizes result key (spaces / case)", () => {
    expect(formatPlDisplay("confirmed placed", 0).pending).toBe(true);
    expect(formatPlDisplay("CONFIRMED_PLACED", null).text).toBe("—");
  });

  it("Abandoned shows real P/L (not open-risk)", () => {
    const d = formatPlDisplay("Abandoned", -50);
    expect(d.pending).toBe(false);
    expect(d.text).toBe(formatNokPlain(-50));
    expect(d.className).toBe(plColor(-50));
  });

  it("Win shows signed positive P/L", () => {
    const d = formatPlDisplay("Win", 100);
    expect(d.pending).toBe(false);
    expect(d.text).toBe(`+${formatNokPlain(100)}`);
    expect(d.className).toBe("text-profit");
  });

  it("Loss shows negative P/L without plus sign", () => {
    const d = formatPlDisplay("Loss", -25.5);
    expect(d.pending).toBe(false);
    expect(d.text).toBe(`${formatNokPlain(-25.5)}`);
    expect(d.className).toBe("text-loss");
  });

  it("null/undefined pl treats as 0 for settled results", () => {
    const d = formatPlDisplay("Refunded", null);
    expect(d.pending).toBe(false);
    expect(d.text).toBe(formatNokPlain(0));
    expect(d.className).toBe("text-muted-foreground");
  });
});
