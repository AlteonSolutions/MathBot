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
  settings: "mathbot.settings.v1",
  history: "mathbot.history.v1",
} as const;

/**
 * 20 solved photos is a few weeks of homework. Each entry is a ~20 KB thumbnail plus ~10 KB
 * of solution JSON, so the whole history stays under 1 MB of the ~5 MB localStorage quota.
 */
export const HISTORY_LIMIT = 20;

export const ModelSchema = z.enum(["claude-opus-5-5", "claude-sonnet-5-5"]);
export type ModelId = z.infer<typeof ModelSchema>;

export const SettingsSchema = z
  .object({
    api_key: z.string(),
    model: ModelSchema,
    show_why: z.boolean(),
  })
  .strict();
export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  api_key: "",
  model: "claude-opus-5-5",
  show_why: true,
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

export function loadSettings(store: KeyValueStore): Settings {
  const parsed = SettingsSchema.safeParse(readJson(store, KEYS.settings));
  return parsed.success ? parsed.data : { ...DEFAULT_SETTINGS };
}

export function saveSettings(store: KeyValueStore, settings: Settings): void {
  store.setItem(KEYS.settings, JSON.stringify(SettingsSchema.parse(settings)));
}

/**
 * Brings an entry saved by an older build up to the current shape before validation, so a new
 * field doesn't make every saved solution fail the schema and vanish from Recent.
 * 2026-12-04: `method` added to each problem; older entries get an empty one (no callout shown).
 */
export function upgradeEntry(item: unknown): unknown {
  if (typeof item !== "object" || item === null) return item;
  const entry = item as { solution?: { problems?: unknown } };
  const problems = entry.solution?.problems;
  if (!Array.isArray(problems)) return item;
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
