/*
 * The in-app camera: live video with a centred box the parent fits one problem into, like a QR
 * scanner. Only what is inside the box is sent, so the parent doesn't have to say which problem
 * on a busy page they meant, and the model isn't distracted by the problems around it.
 *
 * Browsers only allow a page to use the camera over HTTPS or on localhost. Where that is refused
 * or there is no camera, the screen says so and offers the phone's own camera app instead.
 */
import { AppError } from "../lib/errors";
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
const CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 3840 },
    height: { ideal: 2160 },
  },
};

export function setupCamera(handlers: CameraHandlers) {
  const root = el("view-camera");
  const video = el<HTMLVideoElement>("camera-video");
  const frame = el("camera-frame");
  const shutter = el<HTMLButtonElement>("camera-shutter");
  const problem = el("camera-problem");
  let stream: MediaStream | null = null;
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
      stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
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
