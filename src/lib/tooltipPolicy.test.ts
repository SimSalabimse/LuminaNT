import { describe, expect, it } from "vitest";
import {
  TOOLTIP_COLLISION_PADDING,
  TOOLTIP_DELAY_MS,
  TOOLTIP_SIDE,
  TOOLTIP_Z_CLASS,
} from "./tooltipPolicy";

describe("tooltipPolicy", () => {
  it("delays 400ms and opens below chrome", () => {
    expect(TOOLTIP_DELAY_MS).toBe(400);
    expect(TOOLTIP_SIDE).toBe("bottom");
    expect(TOOLTIP_COLLISION_PADDING).toBe(8);
    expect(TOOLTIP_Z_CLASS).toBe("z-[80]");
  });
});
