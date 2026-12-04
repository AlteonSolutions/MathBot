import { describe, expect, it } from "vitest";
import {
  defaultFrame,
  FRAME_MARGIN,
  frameToSource,
  MIN_FRAME,
  resizeFrame,
} from "../../src/lib/viewfinder";

describe("frameToSource", () => {
  it("maps 1:1 when the video exactly fills the view", () => {
    const view = { x: 0, y: 0, w: 400, h: 800 };
    const frame = { x: 100, y: 300, w: 200, h: 100 };
    expect(frameToSource(frame, view, 400, 800)).toEqual({ x: 100, y: 300, w: 200, h: 100 });
  });

  it("undoes the cover scale and the cropped-off sides", () => {
    // A 1000x1000 video in a 400x800 view is scaled by 0.8 to 800x800, and 200 px are cut off
    // each side. The middle of the view is the middle of the video.
    const view = { x: 0, y: 0, w: 400, h: 800 };
    const frame = { x: 100, y: 350, w: 200, h: 100 };
    expect(frameToSource(frame, view, 1000, 1000)).toEqual({ x: 375, y: 438, w: 250, h: 125 });
  });

  it("accounts for where the view sits on the page", () => {
    const view = { x: 50, y: 20, w: 400, h: 800 };
    const frame = { x: 150, y: 320, w: 200, h: 100 };
    expect(frameToSource(frame, view, 400, 800)).toEqual({ x: 100, y: 300, w: 200, h: 100 });
  });

  it("clamps a box that runs past the video's edge", () => {
    const view = { x: 0, y: 0, w: 400, h: 800 };
    const frame = { x: -50, y: 700, w: 200, h: 200 };
    expect(frameToSource(frame, view, 400, 800)).toEqual({ x: 0, y: 700, w: 150, h: 100 });
  });

  it("returns an empty rect before the video has a size", () => {
    expect(frameToSource({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: 10 }, 0, 0).w).toBe(
      0,
    );
  });
});

describe("resizeFrame", () => {
  const area = { w: 400, h: 800 };

  it("resizes symmetrically around the centre from any corner", () => {
    expect(resizeFrame(350, 500, area)).toEqual({ w: 300, h: 200 });
    expect(resizeFrame(50, 300, area)).toEqual({ w: 300, h: 200 });
  });

  it("never shrinks below the minimum", () => {
    expect(resizeFrame(201, 401, area)).toEqual({ w: MIN_FRAME, h: MIN_FRAME });
  });

  it("keeps a margin from the screen edge", () => {
    expect(resizeFrame(1000, -500, area)).toEqual({
      w: area.w - 2 * FRAME_MARGIN,
      h: area.h - 2 * FRAME_MARGIN,
    });
  });
});

describe("defaultFrame", () => {
  it("starts wide and short, the shape of one problem", () => {
    const f = defaultFrame({ w: 400, h: 800 });
    expect(f.w).toBeGreaterThan(f.h);
    expect(f.w).toBeLessThanOrEqual(400 - 2 * FRAME_MARGIN);
  });
});
