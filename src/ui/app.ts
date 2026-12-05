/*
 * Screen flow: home → preview → working → result, plus settings. The result screen shows the
 * working and answer; the deeper explanation is fetched only when the parent taps for it. Plain DOM, no framework: five
 * screens and one async call do not need one, and fewer dependencies keep the installed app small
 * and working offline.
 *
 * This file wires events to lib functions and swaps screens. Decisions about data live in lib/.
 */
import { AppError } from "../lib/errors";
import { escapeHtml } from "../lib/renderMath";
import { explainSolution, solvePhoto } from "../lib/solve";
import {
  addToHistory,
  DEFAULT_SETTINGS,
  deleteFromHistory,
  loadHistory,
  loadSettings,
  makeSolutionRecord,
  historyRowText,
  keyStatus,
  ModelSchema,
  saveSettings,
  updateHistoryEntry,
  type HistoryEntry,
  type KeyValueStore,
} from "../lib/storage";
import type { Solution } from "../lib/solution";
import { solutionView } from "./notebook";
import { setupCamera } from "./camera";
import { preparePhoto, type PreparedPhoto } from "./photo";

type View = "home" | "camera" | "preview" | "working" | "result" | "settings";

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id} in index.html`);
  return node as T;
}

export function startApp(store: KeyValueStore): void {
  let photo: PreparedPhoto | null = null;
  let shown: HistoryEntry | null = null;
  let abort: AbortController | null = null;
  /**
   * Explanations in flight, by entry id. They keep running when the parent leaves the result
   * screen, and save into history when they finish.
   */
  const explaining = new Map<string, AbortController>();
  /** The last explanation failure per entry id, shown with a button to try again. */
  const explainFailed = new Map<string, string>();
  /** The full-size photo of the newest solve, so its explanations can see student work. */
  let lastPhoto: { id: string; base64: string } | null = null;
  const camera = setupCamera({
    onCapture: (prepared) => showPhoto(prepared, "camera"),
    onError: (err) => {
      show("preview");
      showPreviewError(err);
    },
  });

  function show(view: View): void {
    // Leaving the camera screen always releases the camera, so its light doesn't stay on.
    if (view !== "camera") camera.stop();
    for (const v of ["home", "camera", "preview", "working", "result", "settings"] as const) {
      el(`view-${v}`).hidden = v !== view;
    }
    if (view === "home") renderHome();
    if (view === "settings") renderSettings();
    // The header's right button leads to settings, and back out of them.
    const action = el("bar-action");
    action.textContent = view === "settings" ? "Done" : "Settings";
    action.dataset["go"] = view === "settings" ? "home" : "settings";
    window.scrollTo(0, 0);
  }

  function renderHome(): void {
    el("key-missing").hidden = loadSettings(store).api_key.trim() !== "";
    const history = loadHistory(store);
    el("history-empty").hidden = history.length > 0;
    el("history-list").innerHTML = history
      .map((h) => {
        const { title, detail } = historyRowText(h.solution);
        const when = new Date(h.created_at).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        });
        return `<li><button type="button" data-history="${escapeHtml(h.id)}">
          <img src="${escapeHtml(h.thumbnail)}" alt="" />
          <span class="h-text">
            <span class="h-title">${escapeHtml(title)}</span>
            ${detail ? `<span class="h-detail">${escapeHtml(detail)}</span>` : ""}
          </span>
          <time datetime="${escapeHtml(h.created_at)}">${escapeHtml(when)}</time>
        </button></li>`;
      })
      .join("");
  }

  function renderSettings(): void {
    const s = loadSettings(store);
    el<HTMLInputElement>("key-input").value = s.api_key;
    el<HTMLInputElement>("key-input").type = "password";
    el("key-show").textContent = "Show";
    el("key-show").setAttribute("aria-pressed", "false");
    el("key-status").textContent = keyStatus(s.api_key);
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="model"]')) {
      radio.checked = radio.value === s.model;
    }
    el("settings-saved").hidden = true;
  }

  function renderHeader(thumbnail: string, hintText: string): void {
    el<HTMLImageElement>("result-img").src = thumbnail;
    const hint = el("result-hint");
    hint.hidden = !hintText;
    hint.textContent = hintText ? `You asked: ${hintText}` : "";
  }

  /**
   * The finished result. `inPlace` keeps the scroll position, for when the same screen was just
   * showing the working as it was written; otherwise the screen opens at the top.
   */
  function renderResult(entry: HistoryEntry, savedOk: boolean, inPlace = false): void {
    shown = entry;
    renderHeader(entry.thumbnail, entry.hint);
    const y = window.scrollY;
    const body = el("result-body");
    body.classList.remove("explained");
    // Coming straight from the live drawing, leave the paper alone if nothing changed, so the
    // last line's write-in isn't cut short; only lines not drawn yet are written in.
    const plain = solutionView(entry.solution);
    if (!inPlace || plain !== lastWritingHtml) {
      body.innerHTML = inPlace ? solutionView(entry.solution, rowsDrawn) : plain;
    }
    el("result-saved-warning").hidden = savedOk;
    el("result-writing").hidden = true;
    el("result-actions").hidden = false;
    renderExplainStatus(entry);
    if (inPlace) window.scrollTo(0, y);
    else show("result");
  }

  /**
   * The working while it is still being written: drawn on the result screen line by line, with
   * the finish actions hidden and a cancel button in their place. Nothing is saved yet.
   */
  let rowsDrawn = 0;
  let lastWritingHtml = "";
  function renderWriting(solution: Solution, thumbnail: string, hintText: string): void {
    const view = el("view-result");
    if (view.hidden) {
      shown = null;
      rowsDrawn = 0;
      renderHeader(thumbnail, hintText);
      el("result-saved-warning").hidden = true;
      el("explain-status").hidden = true;
      el("result-actions").hidden = true;
      el("result-writing").hidden = false;
      show("result");
      view.classList.remove("enter");
      void view.offsetWidth; // restart the fade if it ran before
      view.classList.add("enter");
    }
    // Follow the newest line only if the parent hasn't scrolled up to read something.
    const following = window.innerHeight + window.scrollY >= document.body.scrollHeight - 80;
    el("result-body").innerHTML = solutionView(solution, rowsDrawn);
    lastWritingHtml = solutionView(solution);
    rowsDrawn = solution.problems.reduce((n, p) => n + p.steps.length, 0);
    if (following) el("result-writing").scrollIntoView({ block: "end", behavior: "smooth" });
  }

  /**
   * Below the paper: the button that asks for the deeper explanation, its progress, or why it
   * failed. Gone once the explanation is on the page, or when there was nothing to solve.
   */
  function renderExplainStatus(entry: HistoryEntry): void {
    const box = el("explain-status");
    if (entry.explained || entry.solution.status !== "solved") {
      box.hidden = true;
      box.innerHTML = "";
    } else if (explaining.has(entry.id)) {
      box.hidden = false;
      box.innerHTML = `<span class="mini-spinner" aria-hidden="true"></span><span>Writing the explanation…</span>`;
    } else {
      const failed = explainFailed.get(entry.id);
      box.hidden = false;
      box.innerHTML = failed
        ? `<span>The explanation couldn't be written. ${escapeHtml(failed)}</span><button class="btn small" type="button" data-explain>Try again</button>`
        : `<button class="btn" type="button" data-explain>Explain each step</button>`;
    }
  }

  /**
   * The deeper explanation, written only when the parent taps for it. It keeps running if they
   * leave the screen; when it finishes, the saved entry is updated and, if the parent is still
   * looking at it, redrawn where they are on the page.
   */
  async function startExplaining(entry: HistoryEntry): Promise<void> {
    if (explaining.has(entry.id) || entry.explained) return;
    const settings = loadSettings(store);
    const controller = new AbortController();
    explaining.set(entry.id, controller);
    explainFailed.delete(entry.id);
    if (shown?.id === entry.id) renderExplainStatus(entry);
    try {
      const solution = await explainSolution({
        apiKey: settings.api_key,
        model: settings.model,
        solution: entry.solution,
        imageBase64: lastPhoto?.id === entry.id ? lastPhoto.base64 : null,
        hint: entry.hint,
        signal: controller.signal,
      });
      const done: HistoryEntry = { ...entry, solution, explained: true };
      updateHistoryEntry(store, done);
      if (shown?.id === entry.id) {
        shown = done;
        const y = window.scrollY;
        const body = el("result-body");
        body.classList.add("explained");
        body.innerHTML = solutionView(solution);
        window.scrollTo(0, y);
      }
    } catch (err) {
      const appErr = err instanceof AppError ? err : new AppError("UNKNOWN", err);
      explainFailed.set(entry.id, appErr.remedy);
    } finally {
      explaining.delete(entry.id);
      if (shown?.id === entry.id) renderExplainStatus(shown);
    }
  }

  function showPreviewError(err: AppError): void {
    const box = el("preview-error");
    box.textContent = err.remedy;
    box.hidden = false;
  }

  async function onFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = ""; // so picking the same file again still fires change
    if (!file) return;
    el("preview-error").hidden = true;
    try {
      showPhoto(await preparePhoto(file), "file");
    } catch (err) {
      photo = null;
      console.error("photo", err);
      show("preview");
      showPreviewError(err instanceof AppError ? err : new AppError("BAD_IMAGE", err));
    }
  }

  /** Where the photo on the preview screen came from, so "back" goes to the right place. */
  let photoSource: "camera" | "file" = "file";

  function showPhoto(prepared: PreparedPhoto, source: "camera" | "file"): void {
    photo = prepared;
    photoSource = source;
    el<HTMLImageElement>("preview-img").src = prepared.previewUrl;
    el<HTMLInputElement>("hint-input").value = "";
    // The note is rarely needed now the viewfinder frames one problem, so it starts folded away.
    el("hint-field").hidden = true;
    el("hint-open").hidden = false;
    el("preview-error").hidden = true;
    el("preview-back").textContent =
      source === "camera" ? "Retake photo" : "Pick a different photo";
    show("preview");
  }

  function openCamera(): void {
    show("camera");
    void camera.start();
  }

  async function solve(): Promise<void> {
    if (!photo) return;
    const settings = loadSettings(store);
    const hint = el<HTMLInputElement>("hint-input").value.trim();
    abort = new AbortController();
    const current = photo;
    el<HTMLImageElement>("working-img").src = current.previewUrl;
    el("working-status").textContent = "Reading the problem…";
    show("working");
    try {
      const solution = await solvePhoto({
        apiKey: settings.api_key,
        model: settings.model,
        imageBase64: photo.base64,
        hint,
        signal: abort.signal,
        onWriting: () => {
          el("working-status").textContent = "Working it out…";
        },
        onPartial: (partial) => renderWriting(partial, current.thumbnail, hint),
      });
      const entry = makeSolutionRecord({
        hint,
        thumbnail: photo.thumbnail,
        model: settings.model,
        solution,
        explained: false,
      });
      lastPhoto = { id: entry.id, base64: photo.base64 };
      const savedOk = addToHistory(store, entry);
      renderResult(entry, savedOk, !el("view-result").hidden);
    } catch (err) {
      const appErr = err instanceof AppError ? err : new AppError("UNKNOWN", err);
      show("preview");
      if (appErr.code !== "CANCELLED") showPreviewError(appErr);
    } finally {
      abort = null;
    }
  }

  // Navigation buttons anywhere on the page.
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const go = target.closest<HTMLElement>("[data-go]")?.dataset["go"];
    if (go === "home" || go === "settings") {
      if (abort) return; // finish or cancel the running solve first
      show(go);
      return;
    }
    if (target.closest("[data-explain]") && shown) {
      void startExplaining(shown);
      return;
    }
    const id = target.closest<HTMLElement>("[data-history]")?.dataset["history"];
    if (id) {
      const entry = loadHistory(store).find((h) => h.id === id);
      if (entry) renderResult(entry, true);
    }
  });

  el<HTMLInputElement>("camera-input").addEventListener("change", (e) => {
    void onFile(e.currentTarget as HTMLInputElement);
  });
  el<HTMLInputElement>("gallery-input").addEventListener("change", (e) => {
    void onFile(e.currentTarget as HTMLInputElement);
  });
  el("solve-btn").addEventListener("click", () => void solve());
  el("hint-open").addEventListener("click", () => {
    el("hint-open").hidden = true;
    el("hint-field").hidden = false;
    el<HTMLInputElement>("hint-input").focus();
  });
  el("snap-btn").addEventListener("click", openCamera);
  el("camera-cancel").addEventListener("click", () => show("home"));
  el("preview-back").addEventListener("click", () => {
    if (photoSource === "camera") openCamera();
    else show("home");
  });
  el("cancel-btn").addEventListener("click", () => abort?.abort());
  el("writing-cancel").addEventListener("click", () => abort?.abort());
  el("delete-btn").addEventListener("click", () => {
    if (shown) {
      explaining.get(shown.id)?.abort();
      deleteFromHistory(store, shown.id);
    }
    show("home");
  });

  el("key-show").addEventListener("click", () => {
    const input = el<HTMLInputElement>("key-input");
    const showing = input.type === "password";
    input.type = showing ? "text" : "password";
    el("key-show").textContent = showing ? "Hide" : "Show";
    el("key-show").setAttribute("aria-pressed", String(showing));
  });
  el("settings-save").addEventListener("click", () => {
    const picked = document.querySelector<HTMLInputElement>('input[name="model"]:checked');
    const model = ModelSchema.safeParse(picked?.value);
    try {
      const apiKey = el<HTMLInputElement>("key-input").value.trim();
      saveSettings(store, {
        api_key: apiKey,
        model: model.success ? model.data : DEFAULT_SETTINGS.model,
      });
      el("settings-saved").textContent = "Settings saved.";
      el("key-status").textContent = keyStatus(apiKey);
    } catch (err) {
      console.error("settings save", err);
      el("settings-saved").textContent =
        "Couldn't save. The phone's storage for this app may be full.";
    }
    el("settings-saved").hidden = false;
  });

  show("home");
}
