/*
 * Geometry for the in-app camera's viewfinder: the box the parent fits one problem into.
 *
 * The camera's video fills the screen with object-fit: cover, so the picture is scaled and its
 * edges are cut off. The box is drawn in screen pixels, but the crop has to be taken from the
 * video's own pixels. Getting that mapping wrong is a quiet failure: the photo sent would be
 * shifted or scaled from what the parent framed, and could cut off the problem's last line.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Maps a box drawn on screen to the matching rectangle of the video's own pixels.
 * `view` is the video element's on-screen box, `frame` the viewfinder's, both in the same
 * coordinates (for example from getBoundingClientRect). The result is clamped to the video.
 */
export function frameToSource(frame: Rect, view: Rect, videoW: number, videoH: number): Rect {
  if (videoW <= 0 || videoH <= 0 || view.w <= 0 || view.h <= 0) return { x: 0, y: 0, w: 0, h: 0 };
  const [x0, y0] = screenToSource(frame.x, frame.y, view, videoW, videoH);
  const [x1, y1] = screenToSource(frame.x + frame.w, frame.y + frame.h, view, videoW, videoH);
  const cx0 = Math.max(0, Math.min(videoW, x0));
  const cy0 = Math.max(0, Math.min(videoH, y0));
  const cx1 = Math.max(0, Math.min(videoW, x1));
  const cy1 = Math.max(0, Math.min(videoH, y1));
  return {
    x: Math.round(cx0),
    y: Math.round(cy0),
    w: Math.round(cx1 - cx0),
    h: Math.round(cy1 - cy0),
  };
}

/**
 * One screen point to the video's own pixels, unclamped. The single place the object-fit: cover
 * mapping lives: the crop and tap-to-focus both use it.
 */
export function screenToSource(
  x: number,
  y: number,
  view: Rect,
  videoW: number,
  videoH: number,
): [number, number] {
  // object-fit: cover scales by the larger ratio and centres the overflow.
  const scale = Math.max(view.w / videoW, view.h / videoH);
  const offsetX = (view.w - videoW * scale) / 2;
  const offsetY = (view.h - videoH * scale) / 2;
  return [(x - view.x - offsetX) / scale, (y - view.y - offsetY) / scale];
}

/**
 * Smallest box, in screen pixels. 96 px is about the height of two lines of worksheet print at
 * arm's length, and still big enough for the corner handles not to overlap.
 */
export const MIN_FRAME = 96;

/** Gap kept between the box and the screen edge, so the corner handles stay grabbable. */
export const FRAME_MARGIN = 16;

/**
 * The box stays centred, like a QR scanner's, so dragging any corner resizes it symmetrically:
 * the new half-width is the pointer's distance from the centre.
 */
export function resizeFrame(
  pointerX: number,
  pointerY: number,
  area: { w: number; h: number },
): { w: number; h: number } {
  const clamp = (v: number, max: number) => Math.max(MIN_FRAME, Math.min(max, v));
  return {
    w: Math.round(clamp(2 * Math.abs(pointerX - area.w / 2), area.w - 2 * FRAME_MARGIN)),
    h: Math.round(clamp(2 * Math.abs(pointerY - area.h / 2), area.h - 2 * FRAME_MARGIN)),
  };
}

/**
 * Starting box: wide and short, the shape of one worksheet problem, since a single problem is
 * usually a line or two of text across most of the page width.
 */
export function defaultFrame(area: { w: number; h: number }): { w: number; h: number } {
  return resizeFrame(area.w / 2 + area.w * 0.43, area.h / 2 + area.h * 0.14, area);
}
