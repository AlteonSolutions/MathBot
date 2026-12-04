import { describe, expect, it } from "vitest";
import {
  addToHistory,
  DEFAULT_SETTINGS,
  HISTORY_LIMIT,
  loadHistory,
  loadSettings,
  makeSolutionRecord,
  saveSettings,
  type KeyValueStore,
} from "../../src/lib/storage";
import { SOLVED } from "./fixtures";

function memoryStore(limitBytes = Infinity): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limitBytes) throw new DOMException("full", "QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
}

const entry = (n: number) =>
  makeSolutionRecord(
    { hint: "", thumbnail: "data:x", model: "claude-opus-5-5", solution: SOLVED },
    new Date(2026, 0, n),
  );

describe("settings", () => {
  it("falls back to defaults on missing or corrupt data", () => {
    const store = memoryStore();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    store.data.set("mathbot.settings.v1", "{not json");
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips", () => {
    const store = memoryStore();
    const s = { api_key: "k", model: "claude-sonnet-5-5" as const, show_why: false };
    saveSettings(store, s);
    expect(loadSettings(store)).toEqual(s);
  });
});

describe("history", () => {
  it("keeps the newest entries, up to the limit", () => {
    const store = memoryStore();
    for (let i = 1; i <= HISTORY_LIMIT + 3; i++) addToHistory(store, entry(i));
    const list = loadHistory(store);
    expect(list.length).toBe(HISTORY_LIMIT);
    expect(list[0]?.created_at).toBe(entry(HISTORY_LIMIT + 3).created_at);
  });

  it("keeps entries saved before problems had a method", () => {
    const store = memoryStore();
    addToHistory(store, entry(1));
    const raw = JSON.parse(store.data.get("mathbot.history.v1")!) as Array<{
      solution: { problems: Array<Record<string, unknown>> };
    }>;
    delete raw[0]!.solution.problems[0]!["method"];
    store.data.set("mathbot.history.v1", JSON.stringify(raw));
    const list = loadHistory(store);
    expect(list.length).toBe(1);
    expect(list[0]?.solution.problems[0]?.method).toBe("");
  });

  it("drops one bad entry, not the whole list", () => {
    const store = memoryStore();
    addToHistory(store, entry(1));
    const raw = JSON.parse(store.data.get("mathbot.history.v1")!) as unknown[];
    store.data.set("mathbot.history.v1", JSON.stringify([{ junk: true }, ...raw]));
    expect(loadHistory(store).length).toBe(1);
  });

  it("drops the oldest entries when storage is full instead of throwing", () => {
    const one = JSON.stringify([entry(1)]).length;
    const store = memoryStore(one * 2 + 10);
    for (let i = 1; i <= 5; i++) expect(addToHistory(store, entry(i))).toBe(true);
    expect(loadHistory(store).length).toBe(2);
  });

  it("reports failure when even one entry will not fit", () => {
    expect(addToHistory(memoryStore(10), entry(1))).toBe(false);
  });
});
