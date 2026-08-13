import { describe, expect, it } from "vitest";
import {
  appliedGoldIntensity,
  GOLD_INTENSITY_DEFAULT,
  normalizeGoldTheme,
  OBSIDIAN_INTENSITY_CAP,
} from "./goldTheme";

describe("appliedGoldIntensity", () => {
  it("defaults stored missing to 75", () => {
    expect(appliedGoldIntensity(undefined, "imperial")).toBe(
      GOLD_INTENSITY_DEFAULT
    );
    expect(appliedGoldIntensity(undefined, undefined)).toBe(75);
  });

  it("clamps 0–100", () => {
    expect(appliedGoldIntensity(-10, "imperial")).toBe(0);
    expect(appliedGoldIntensity(140, "spectrum")).toBe(100);
  });

  it("caps Obsidian at 40 without raising a lower stored value", () => {
    expect(appliedGoldIntensity(90, "obsidian")).toBe(OBSIDIAN_INTENSITY_CAP);
    expect(appliedGoldIntensity(20, "obsidian")).toBe(20);
    expect(appliedGoldIntensity(40, "obsidian")).toBe(40);
  });

  it("does not cap Imperial or Night Spectrum", () => {
    expect(appliedGoldIntensity(90, "imperial")).toBe(90);
    expect(appliedGoldIntensity(90, "spectrum")).toBe(90);
  });
});

describe("normalizeGoldTheme", () => {
  it("falls back to imperial", () => {
    expect(normalizeGoldTheme("imperial")).toBe("imperial");
    expect(normalizeGoldTheme("obsidian")).toBe("obsidian");
    expect(normalizeGoldTheme("spectrum")).toBe("spectrum");
    expect(normalizeGoldTheme("light")).toBe("imperial");
    expect(normalizeGoldTheme(undefined)).toBe("imperial");
  });
});
