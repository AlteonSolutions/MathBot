/*
 * The only code that touches the browser's localStorage. Everything else goes through the typed
 * functions here, which validate what they read back with zod. Stored data outlives app
 * versions, so a value saved by an older build must never crash a newer one; it is dropped.
 *
 * The backing store is passed in, so tests run against a Map and never touch a browser.
 */
import { z } from "zod";
import { SolutionSchema, type Solution } from "./solution";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEYS = {
  /**
   * v2 since 2026-12-04, when the default model became the fastest one. A v1 value is read once,
   * keeping its key and explanations switch but not its model: every v1 install had Opus saved
   * as the old default, and the user asked for the fastest model.
   */
  settings: "mathbot.settings.v2",
  settingsV1: "mathbot.settings.v1",
  history: "mathbot.history.v1",
} as const;

/**
 * 20 solved photos is a few weeks of homework. Each entry is a ~20 KB thumbnail plus ~10 KB
 * of solution JSON, so the whole history stays under 1 MB of the ~5 MB localStorage quota.
 */
export const HISTORY_LIMIT = 20;

export const ModelSchema = z.enum(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]);
export type ModelId = z.infer<typeof ModelSchema>;

export const SettingsSchema = z
  .object({
    api_key: z.string(),
    model: ModelSchema,
  })
  .strict();
export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  api_key: "",
  // The fastest model: the parent is waiting at the table (DECISIONS.md, "Answer first").
  model: "claude-haiku-5-5",
};

/**
 * What the settings screen says about the saved key, without showing it. The last 4 characters
 * are enough to tell two keys apart and too few to be useful to anyone reading over a shoulder.
 */
export function keyStatus(apiKey: string): string {
  const key = apiKey.trim();
  if (!key) return "No key saved yet. Solving a photo needs one.";
  return `Key saved, ending in ${key.slice(-4)}.`;
}

/**
 * The text of one Recent row: the first problem's topic as the title, its label and any further
 * problems as the detail. No " · " joins: run-together meta strings were hard to scan on a phone.
 */
export function historyRowText(solution: Solution): { title: string; detail: string } {
  const [first, ...rest] = solution.problems;
  if (!first) {
    return {
      title: solution.status === "unreadable" ? "Couldn't read the photo" : "No math problem found",
      detail: "",
    };
  }
  const label = first.label.trim();
  const more =
    rest.length === 0 ? "" : rest.length === 1 ? "1 more problem" : `${rest.length} more problems`;
  const detail = label && more ? `${label} and ${more}` : label || (more ? `And ${more}` : "");
  return { title: first.topic.trim() || "Math problem", detail };
}

export const HistoryEntrySchema = z
  .object({
    id: z.string(),
    created_at: z.string(),
    hint: z.string(),
    /** Small JPEG data URL of the photo, for the history list and the result header. */
    thumbnail: z.string(),
    model: z.string(),
    solution: SolutionSchema,
    /**
     * Whether the deeper explanation (asked for with the "Explain each step" button) has been
     * merged into `solution`. False is the normal state: most solutions are never explained.
     */
    explained: z.boolean(),
  })
  .strict();
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/**
 * Saved settings are read with unknown fields dropped rather than rejected: builds before
 * 2026-12-05 also stored `show_why`, the switch for explanations under each step, which went away
 * when explanations became something the parent asks for. Rejecting the old value would lose the
 * saved API key.
 */
const StoredSettingsSchema = z.object({ api_key: z.string(), model: ModelSchema });
const SettingsV1Schema = z.object({ api_key: z.string() });

export function loadSettings(store: KeyValueStore): Settings {
  const parsed = StoredSettingsSchema.safeParse(readJson(store, KEYS.settings));
  if (parsed.success) return { api_key: parsed.data.api_key, model: parsed.data.model };
  const v1 = SettingsV1Schema.safeParse(readJson(store, KEYS.settingsV1));
  if (v1.success) return { ...DEFAULT_SETTINGS, api_key: v1.data.api_key };
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(store: KeyValueStore, settings: Settings): void {
  store.setItem(KEYS.settings, JSON.stringify(SettingsSchema.parse(settings)));
}

/**
 * Brings an entry saved by an older build up to the current shape before validation, so a new
 * field doesn't make every saved solution fail the schema and vanish from Recent.
 * 2026-12-04: `method` added to each problem; older entries get an empty one (no callout shown).
 * 2026-12-04: `explained` added; older entries were solved in one pass, so they are complete.
 */
export function upgradeEntry(item: unknown): unknown {
  if (typeof item !== "object" || item === null) return item;
  const withFlag = "explained" in item ? item : { ...item, explained: true };
  const entry = withFlag as { solution?: { problems?: unknown } };
  const problems = entry.solution?.problems;
  if (!Array.isArray(problems)) return withFlag;
  return {
    ...entry,
    solution: {
      ...entry.solution,
      problems: problems.map((p: unknown) =>
        typeof p === "object" && p !== null && !("method" in p) ? { ...p, method: "" } : p,
      ),
    },
  };
}

export function loadHistory(store: KeyValueStore): HistoryEntry[] {
  const raw = readJson(store, KEYS.history);
  if (!Array.isArray(raw)) return [];
  // Entry by entry, so one bad entry costs that entry and not the whole history.
  return raw.flatMap((item) => {
    const parsed = HistoryEntrySchema.safeParse(upgradeEntry(item));
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Adds an entry, newest first. Saving history is a side effect of solving: if storage is full
 * it drops the oldest entries and retries, and if it still fails it gives up and returns false.
 * It never throws, because a full disk must not hide a solution the user already paid for.
 */
export function addToHistory(store: KeyValueStore, entry: HistoryEntry): boolean {
  let list = [entry, ...loadHistory(store).filter((e) => e.id !== entry.id)].slice(
    0,
    HISTORY_LIMIT,
  );
  while (list.length > 0) {
    try {
      store.setItem(KEYS.history, JSON.stringify(list));
      return true;
    } catch (err) {
      console.warn("history save failed, dropping oldest entry", err);
      list = list.slice(0, -1);
    }
  }
  return false;
}

/**
 * Replaces a saved entry in place, keeping its position. Used when the explanations arrive after
 * the answer was saved. If the entry is gone (deleted meanwhile, or never saved because storage
 * was full) it is not added back. Returns whether it was saved. Never throws, like addToHistory.
 */
export function updateHistoryEntry(store: KeyValueStore, entry: HistoryEntry): boolean {
  try {
    const list = loadHistory(store);
    const i = list.findIndex((e) => e.id === entry.id);
    if (i === -1) return false;
    list[i] = entry;
    store.setItem(KEYS.history, JSON.stringify(list));
    return true;
  } catch (err) {
    console.warn("history update failed", err);
    return false;
  }
}

export function deleteFromHistory(store: KeyValueStore, id: string): void {
  try {
    const list = loadHistory(store).filter((e) => e.id !== id);
    store.setItem(KEYS.history, JSON.stringify(list));
  } catch (err) {
    console.warn("history delete failed", err);
  }
}

export function makeSolutionRecord(
  input: Omit<HistoryEntry, "id" | "created_at">,
  now: Date = new Date(),
): HistoryEntry {
  return {
    ...input,
    id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: now.toISOString(),
  };
}
