import { describe, expect, it } from "vitest";
import { continuousFocus, hasAutofocus, tapFocus, tapPoint } from "../../src/lib/cameraFocus";

describe("hasAutofocus", () => {
  it("tells a fixed-focus camera from one that focuses", () => {
    expect(hasAutofocus({})).toBe(false);
    expect(hasAutofocus({ focusMode: ["manual", "none"] })).toBe(false);
    expect(hasAutofocus({ focusMode: ["continuous"] })).toBe(true);
    expect(hasAutofocus({ focusMode: ["single-shot"] })).toBe(true);
  });
});

describe("continuousFocus", () => {
  it("asks for continuous focus only where the camera has it", () => {
    expect(continuousFocus({ focusMode: ["manual", "continuous"] })).toEqual({
      focusMode: "continuous",
    });
    expect(continuousFocus({ focusMode: ["single-shot"] })).toBeNull();
    expect(continuousFocus({})).toBeNull();
  });
});

describe("tapFocus", () => {
  const p = { x: 0.5, y: 0.25 };
  it("focuses once on the tapped point where it can", () => {
    expect(tapFocus({ focusMode: ["continuous", "single-shot"] }, p)).toEqual({
      focusMode: "single-shot",
      pointsOfInterest: [p],
    });
  });
  it("falls back to continuous focus with the point as a hint", () => {
    expect(tapFocus({ focusMode: ["continuous"] }, p)).toEqual({
      focusMode: "continuous",
      pointsOfInterest: [p],
    });
  });
  it("does nothing on a fixed-focus camera", () => {
    expect(tapFocus({}, p)).toBeNull();
  });
});

describe("tapPoint", () => {
  // A 1080x1440 portrait video shown with object-fit: cover on a 412x915 screen: scaled by
  // 915/1440, so 343 px of picture width hang off each side.
  const view = { x: 0, y: 0, w: 412, h: 915 };
  it("maps the centre of the screen to the centre of the picture", () => {
    const pt = tapPoint(206, 457.5, view, 1080, 1440)!;
    expect(pt.x).toBeCloseTo(0.5);
    expect(pt.y).toBeCloseTo(0.5);
  });
  it("accounts for the picture cut off at the sides", () => {
    // The screen's left edge is 343/(1080*915/1440) of the way into the picture, not 0.
    const pt = tapPoint(0, 0, view, 1080, 1440)!;
    expect(pt.x).toBeCloseTo((1080 - 412 / (915 / 1440)) / 2 / 1080);
    expect(pt.y).toBeCloseTo(0);
  });
  it("returns nothing before the video has a size", () => {
    expect(tapPoint(10, 10, view, 0, 0)).toBeNull();
  });
});
