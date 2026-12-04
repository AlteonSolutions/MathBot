/*
 * Turns a picked file, or the framed part of a camera frame, into the JPEG we upload and the
 * thumbnail we keep. This is the one place that needs a real canvas; the size rules themselves
 * are in lib/imageSize.ts.
 */
import { AppError } from "../lib/errors";
import { fitWithin, THUMB_LONG_EDGE, UPLOAD_LONG_EDGE } from "../lib/imageSize";
import type { Rect } from "../lib/viewfinder";

export interface PreparedPhoto {
  /** Base64 JPEG for the API, without the data: prefix. */
  base64: string;
  /** Data URL of the full upload, for the on-screen preview. */
  previewUrl: string;
  /** Small data URL for history. */
  thumbnail: string;
}

/**
 * JPEG quality 0.85: text edges stay sharp enough to read digits, at about a third of the size
 * of 0.95. The thumbnail uses 0.7 because it is only for recognising which page it was.
 */
const UPLOAD_QUALITY = 0.85;
const THUMB_QUALITY = 0.7;

function draw(source: CanvasImageSource, crop: Rect, max: number, quality: number): string {
  const { w, h } = fitWithin(crop.w, crop.h, max);
  if (w === 0 || h === 0) throw new AppError("BAD_IMAGE", "empty crop");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new AppError("BAD_IMAGE", "no 2d context");
  // White under the image: a transparent PNG screenshot would otherwise encode as black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Encodes the `crop` rectangle of `source` (a bitmap, or a live <video> frame). */
export function prepareCrop(source: CanvasImageSource, crop: Rect): PreparedPhoto {
  const previewUrl = draw(source, crop, UPLOAD_LONG_EDGE, UPLOAD_QUALITY);
  const thumbnail = draw(source, crop, THUMB_LONG_EDGE, THUMB_QUALITY);
  const base64 = previewUrl.slice(previewUrl.indexOf(",") + 1);
  return { base64, previewUrl, thumbnail };
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  let bitmap: ImageBitmap;
  try {
    // from-image applies the EXIF rotation, so a portrait phone photo isn't sent sideways.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    throw new AppError("BAD_IMAGE", err);
  }
  try {
    return prepareCrop(bitmap, { x: 0, y: 0, w: bitmap.width, h: bitmap.height });
  } finally {
    bitmap.close();
  }
}
