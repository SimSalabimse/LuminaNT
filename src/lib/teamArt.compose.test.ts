import { describe, expect, it } from "vitest";
import { composeCrestRgba, MIN_REMAIN_OPAQUE } from "./teamArt";

function fillRgba(
  w: number,
  h: number,
  rgba: [number, number, number, number]
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = rgba[0];
    data[i * 4 + 1] = rgba[1];
    data[i * 4 + 2] = rgba[2];
    data[i * 4 + 3] = rgba[3];
  }
  return data;
}

function paintRect(
  data: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  rgba: [number, number, number, number]
): void {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      const i = (y * w + x) * 4;
      data[i] = rgba[0];
      data[i + 1] = rgba[1];
      data[i + 2] = rgba[2];
      data[i + 3] = rgba[3];
    }
  }
}

describe("composeCrest bbox crop", () => {
  it("accepts a small crest on a large near-white JPEG once cropped", () => {
    const w = 200;
    const h = 160;
    const data = fillRgba(w, h, [255, 255, 255, 255]);
    paintRect(data, w, 80, 60, 24, 24, [20, 40, 140, 255]);
    const rawShare = (24 * 24) / (w * h);
    expect(rawShare).toBeLessThan(MIN_REMAIN_OPAQUE);

    const result = composeCrestRgba(data, w, h);
    expect(result).not.toBeNull();
    expect(result!.opaqueFraction).toBeGreaterThanOrEqual(MIN_REMAIN_OPAQUE);
    expect(result!.dataUrl.startsWith("data:image/png")).toBe(true);
  });

  it("caps a large uncropped mark at 128", () => {
    const w = 200;
    const h = 180;
    const data = fillRgba(w, h, [20, 40, 140, 255]);
    const result = composeCrestRgba(data, w, h);
    expect(result).not.toBeNull();
    expect(Math.max(result!.width, result!.height)).toBeLessThanOrEqual(128);
  });
});
