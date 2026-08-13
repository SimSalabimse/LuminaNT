import { describe, expect, it } from "vitest";
import { formatSlipEvPct } from "./slipRow";

describe("formatSlipEvPct", () => {
  it("formats EV as percent or em dash", () => {
    expect(formatSlipEvPct(0.0575)).toBe("+5.8%");
    expect(formatSlipEvPct(-0.02)).toBe("-2.0%");
    expect(formatSlipEvPct(null)).toBe("—");
  });
});
