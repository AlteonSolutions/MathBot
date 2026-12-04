/*
 * Sizing rules for the photo before upload. Phone cameras shoot 4000 px and up; sending that
 * as-is is several megabytes over a home connection for no gain, because the API scales large
 * images down itself.
 */

/**
 * Long edge of the photo we send. 2048 px keeps small worksheet print and exponents legible,
 * and a JPEG at this size is a few hundred KB.
 */
export const UPLOAD_LONG_EDGE = 2048;

/** Long edge of the thumbnail kept in history: big enough to recognise the page, ~20 KB. */
export const THUMB_LONG_EDGE = 320;

/** Scales (w, h) down so the long edge is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}
