import { describe, expect, it } from "vitest";
import { formatHeaderPl } from "./headerStatus";

describe("formatHeaderPl", () => {
  it("signs today P/L", () => {
    expect(formatHeaderPl(13)).toBe("+13.00");
    expect(formatHeaderPl(-10)).toBe("-10.00");
    expect(formatHeaderPl(null)).toBe("—");
  });
});
