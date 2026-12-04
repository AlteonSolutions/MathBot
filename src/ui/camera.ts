/*
 * The in-app camera: live video with a centred box the parent fits one problem into, like a QR
 * scanner. Only what is inside the box is sent, so the parent doesn't have to say which problem
 * on a busy page they meant, and the model isn't distracted by the problems around it.
 *
 * Focus: it picks a back camera that can autofocus, keeps it focusing, and focuses where the
 * parent taps (rules in lib/cameraFocus.ts).
 *
 * Browsers only allow a page to use the camera over HTTPS or on localhost. Where that is refused
 * or there is no camera, the screen says so and offers the phone's own camera app instead.
 */
import { AppError } from "../lib/errors";
import {
  continuousFocus,
  hasAutofocus,
  MAX_CAMERA_TRIES,
  tapFocus,
  tapPoint,
  type FocusCapabilities,
  type FocusConstraints,
} from "../lib/cameraFocus";
import { defaultFrame, frameToSource, resizeFrame } from "../lib/viewfinder";
import { prepareCrop, type PreparedPhoto } from "./photo";

export interface CameraHandlers {
  onCapture: (photo: PreparedPhoto) => void;
  onError: (err: AppError) => void;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id} in index.html`);
  return node as T;
}

/**
 * Asks for the back camera at up to 4K. Small worksheet print needs the pixels: a 1080p frame
 * cropped to one problem can leave exponents only a few pixels tall.
 */
const SIZE = { width: { ideal: 3840 }, height: { ideal: 2160 } };
const CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: "environment" }, ...SIZE },
};

/** How long a tap holds its focus point before the camera goes back to following the scene. */
const TAP_HOLD_MS = 3000;

function capsOf(s: MediaStream): FocusCapabilities {
  const track = s.getVideoTracks()[0];
  return (track?.getCapabilities?.() ?? {}) as FocusCapabilities;
}

function release(s: MediaStream): void {
  s.getTracks().forEach((t) => t.stop());
}

async function applyFocus(s: MediaStream, c: FocusConstraints | null): Promise<void> {
  const track = s.getVideoTracks()[0];
  if (!track || !c) return;
  try {
    // The focus fields aren't in TypeScript's DOM types; see lib/cameraFocus.ts.
    await track.applyConstraints({ advanced: [c as MediaTrackConstraintSet] });
  } catch (err) {
    // Focus is a nicety: a camera that refuses it still takes the photo.
    console.warn("camera focus", err);
  }
}

/**
 * Opens the back camera the browser picks; if that one can't autofocus (often the wide-angle
 * lens), tries the phone's other back cameras for one that can. Phones generally can't open two
 * cameras at once, so each is closed before the next is tried.
 */
async function openBestCamera(): Promise<MediaStream> {
  const first = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
  if (hasAutofocus(capsOf(first))) return first;
  const firstId = first.getVideoTracks()[0]?.getSettings().deviceId;
  // Device labels are only filled in once camera permission is granted, which it now is.
  const others = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "videoinput" && d.deviceId !== firstId && !/front/i.test(d.label),
  );
  if (others.length === 0) return first;
  release(first);
  for (const d of others.slice(0, MAX_CAMERA_TRIES)) {
    try {
      const candidate = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: { exact: d.deviceId }, ...SIZE },
      });
      if (hasAutofocus(capsOf(candidate))) return candidate;
      release(candidate);
    } catch (err) {
      console.warn("camera candidate", d.label, err);
    }
  }
  // None could autofocus: go back to the browser's own choice.
  return navigator.mediaDevices.getUserMedia(CONSTRAINTS);
}

export function setupCamera(handlers: CameraHandlers) {
  const root = el("view-camera");
  const video = el<HTMLVideoElement>("camera-video");
  const frame = el("camera-frame");
  const shutter = el<HTMLButtonElement>("camera-shutter");
  const problem = el("camera-problem");
  const focusRing = el("camera-focus");
  let stream: MediaStream | null = null;
  let tapTimer: number | undefined;
  let sized = false;

  function setFrame(size: { w: number; h: number }): void {
    frame.style.width = `${size.w}px`;
    frame.style.height = `${size.h}px`;
  }

  function area(): { w: number; h: number } {
    const r = root.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }

  function showProblem(message: string | null): void {
    problem.hidden = message === null;
    el("camera-problem-text").textContent = message ?? "";
    shutter.hidden = message !== null;
    frame.hidden = message !== null;
  }

  async function start(): Promise<void> {
    showProblem(null);
    if (!sized) {
      setFrame(defaultFrame(area()));
      sized = true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showProblem(
        "This browser won't open the camera inside the app here. Use the phone's camera app instead.",
      );
      return;
    }
    try {
      stream = await openBestCamera();
      await applyFocus(stream, continuousFocus(capsOf(stream)));
      video.srcObject = stream;
      await video.play();
    } catch (err) {
      console.warn("camera", err);
      const denied = err instanceof DOMException && err.name === "NotAllowedError";
      showProblem(
        denied
          ? "Camera access is turned off for MathBot. Allow it in the browser's site settings, or use the phone's camera app."
          : "The camera couldn't be opened. Use the phone's camera app instead.",
      );
    }
  }

  function stop(): void {
    window.clearTimeout(tapTimer);
    focusRing.hidden = true;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }

  function capture(): void {
    if (!stream || video.videoWidth === 0) return;
    const crop = frameToSource(rectOf(frame), rectOf(video), video.videoWidth, video.videoHeight);
    try {
      const photo = prepareCrop(video, crop);
      stop();
      handlers.onCapture(photo);
    } catch (err) {
      handlers.onError(err instanceof AppError ? err : new AppError("BAD_IMAGE", err));
    }
  }

  // Dragging any corner resizes the box around its centre.
  for (const handle of frame.querySelectorAll<HTMLElement>("[data-corner]")) {
    handle.addEventListener("pointerdown", (e) => {
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const r = root.getBoundingClientRect();
      setFrame(resizeFrame(e.clientX - r.left, e.clientY - r.top, area()));
    });
  }

  shutter.addEventListener("click", capture);

  // Tap anywhere on the picture (not a corner handle or a button) to focus there.
  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (!stream || target.closest("[data-corner], button, label, .cam-problem")) return;
    const point = tapPoint(
      e.clientX,
      e.clientY,
      rectOf(video),
      video.videoWidth,
      video.videoHeight,
    );
    const caps = capsOf(stream);
    const tap = point ? tapFocus(caps, point) : null;
    if (!tap) return;
    const r = root.getBoundingClientRect();
    focusRing.style.left = `${e.clientX - r.left}px`;
    focusRing.style.top = `${e.clientY - r.top}px`;
    focusRing.hidden = false;
    // Restart the ring's animation on a second tap.
    focusRing.classList.remove("pulse");
    void focusRing.offsetWidth;
    focusRing.classList.add("pulse");
    const current = stream;
    void applyFocus(current, tap);
    window.clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => {
      focusRing.hidden = true;
      if (stream === current) void applyFocus(current, continuousFocus(caps));
    }, TAP_HOLD_MS);
  });
  // Keep the box inside the screen if the phone rotates.
  window.addEventListener("resize", () => {
    if (!root.hidden) setFrame(resizeFrame(...currentCorner(), area()));
  });

  function currentCorner(): [number, number] {
    const a = area();
    const f = rectOf(frame);
    return [a.w / 2 + f.w / 2, a.h / 2 + f.h / 2];
  }

  return { start, stop };
}

function rectOf(node: HTMLElement) {
  const r = node.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
