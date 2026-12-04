import { describe, expect, it } from "vitest";
import { fitWithin } from "../../src/lib/imageSize";

describe("fitWithin", () => {
  it("scales a portrait phone photo so the long edge fits", () => {
    expect(fitWithin(3024, 4032, 2048)).toEqual({ w: 1536, h: 2048 });
  });
  it("never scales up", () => {
    expect(fitWithin(800, 600, 2048)).toEqual({ w: 800, h: 600 });
  });
  it("returns zero for an empty image", () => {
    expect(fitWithin(0, 100, 2048)).toEqual({ w: 0, h: 0 });
  });
});
