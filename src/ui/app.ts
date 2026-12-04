/*
 * Screen flow: home → preview → working → result, plus settings. The result screen opens on the
 * answer and fills in the explanations when the second pass finishes. Plain DOM, no framework: five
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
  let timer: number | undefined;
  /**
   * Explanation passes in flight, by entry id. They keep running when the parent leaves the
   * result screen, and save into history when they finish.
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
    el<HTMLInputElement>("why-toggle").checked = s.show_why;
    el("settings-saved").hidden = true;
  }

  function renderResult(entry: HistoryEntry, savedOk: boolean): void {
    shown = entry;
    el<HTMLImageElement>("result-img").src = entry.thumbnail;
    const hint = el("result-hint");
    hint.hidden = !entry.hint;
    hint.textContent = entry.hint ? `You asked: ${entry.hint}` : "";
    el("result-body").innerHTML = solutionView(entry.solution, loadSettings(store).show_why);
    el("result-saved-warning").hidden = savedOk;
    renderExplainStatus(entry);
    show("result");
  }

  /** The line above the solution that says whether its explanations are coming, failed or missing. */
  function renderExplainStatus(entry: HistoryEntry): void {
    const box = el("explain-status");
    box.classList.toggle("running", explaining.has(entry.id));
    if (entry.explained) {
      box.hidden = true;
      box.innerHTML = "";
    } else if (explaining.has(entry.id)) {
      box.hidden = false;
      box.innerHTML = `<span class="mini-spinner" aria-hidden="true"></span><span>Writing the explanations for each step…</span>`;
    } else {
      const failed = explainFailed.get(entry.id);
      box.hidden = false;
      box.innerHTML = failed
        ? `<span>The explanations couldn't be written. ${escapeHtml(failed)}</span><button class="btn small" type="button" data-explain>Try again</button>`
        : `<span>This solution has the working but no explanations yet.</span><button class="btn small" type="button" data-explain>Write the explanations</button>`;
    }
  }

  /**
   * The second pass. Runs in the background: the answer is already on screen and saved. When it
   * finishes, the saved entry is updated and, if the parent is still looking at it, redrawn
   * where they are on the page.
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
        el("result-body").innerHTML = solutionView(solution, settings.show_why);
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
    const started = Date.now();
    el("working-status").textContent = "Reading the photo…";
    el("working-elapsed").textContent = "0 s";
    timer = window.setInterval(() => {
      el("working-elapsed").textContent = `${Math.round((Date.now() - started) / 1000)} s`;
    }, 1000);
    show("working");
    try {
      const solution = await solvePhoto({
        apiKey: settings.api_key,
        model: settings.model,
        imageBase64: photo.base64,
        hint,
        signal: abort.signal,
        onWriting: () => {
          el("working-status").textContent = "Writing out the answer…";
        },
      });
      const entry = makeSolutionRecord({
        hint,
        thumbnail: photo.thumbnail,
        model: settings.model,
        solution,
        // An unreadable photo has nothing to explain.
        explained: solution.status !== "solved",
      });
      lastPhoto = { id: entry.id, base64: photo.base64 };
      const savedOk = addToHistory(store, entry);
      renderResult(entry, savedOk);
      void startExplaining(entry);
    } catch (err) {
      const appErr = err instanceof AppError ? err : new AppError("UNKNOWN", err);
      show("preview");
      if (appErr.code !== "CANCELLED") showPreviewError(appErr);
    } finally {
      window.clearInterval(timer);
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
  el("snap-btn").addEventListener("click", openCamera);
  el("camera-cancel").addEventListener("click", () => show("home"));
  el("preview-back").addEventListener("click", () => {
    if (photoSource === "camera") openCamera();
    else show("home");
  });
  el("cancel-btn").addEventListener("click", () => abort?.abort());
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
        show_why: el<HTMLInputElement>("why-toggle").checked,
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
