/*
 * Focus rules for the in-app camera. The first build only asked for "the back camera", and on a
 * real phone the picture stayed blurry: many phones have several back cameras, the wide-angle one
 * often has fixed focus, and some only autofocus inside a web page when asked to.
 *
 * Browsers describe what a camera can do through getCapabilities(). The focus fields (focusMode,
 * pointsOfInterest) are Chrome on Android extensions that TypeScript's DOM types don't include, so
 * they are typed here. Everything is optional: a browser that reports nothing gets nothing applied.
 */
import { screenToSource, type Rect } from "./viewfinder";

export interface FocusCapabilities {
  focusMode?: readonly string[];
}

/** A point on the picture, 0 to 1 from the left and from the top, as pointsOfInterest takes it. */
export interface Point {
  x: number;
  y: number;
}

/** The constraint set applied with track.applyConstraints({ advanced: [ ... ] }). */
export interface FocusConstraints {
  focusMode?: string;
  pointsOfInterest?: Point[];
}

/** Whether this camera can focus by itself. A fixed-focus camera reports neither mode. */
export function hasAutofocus(caps: FocusCapabilities): boolean {
  const modes = caps.focusMode ?? [];
  return modes.includes("continuous") || modes.includes("single-shot");
}

/** Keep refocusing as the phone moves, where the camera can. */
export function continuousFocus(caps: FocusCapabilities): FocusConstraints | null {
  return (caps.focusMode ?? []).includes("continuous") ? { focusMode: "continuous" } : null;
}

/**
 * Focus on the point the parent tapped. Single-shot focuses there once and holds, which is what
 * a tap means; a camera with only continuous focus gets the point as a hint instead.
 */
export function tapFocus(caps: FocusCapabilities, point: Point): FocusConstraints | null {
  const modes = caps.focusMode ?? [];
  if (modes.includes("single-shot")) return { focusMode: "single-shot", pointsOfInterest: [point] };
  if (modes.includes("continuous")) return { focusMode: "continuous", pointsOfInterest: [point] };
  return null;
}

/** A tap on the screen as a point on the video picture, clamped to it. */
export function tapPoint(
  tapX: number,
  tapY: number,
  view: Rect,
  videoW: number,
  videoH: number,
): Point | null {
  if (videoW <= 0 || videoH <= 0 || view.w <= 0 || view.h <= 0) return null;
  const [sx, sy] = screenToSource(tapX, tapY, view, videoW, videoH);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return { x: clamp(sx / videoW), y: clamp(sy / videoH) };
}

/**
 * How many other back cameras to try when the first one can't autofocus. Each try opens a camera,
 * about half a second on a phone; phones rarely have more than three back cameras.
 */
export const MAX_CAMERA_TRIES = 3;
