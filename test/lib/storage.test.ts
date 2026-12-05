import { describe, expect, it } from "vitest";
import {
  addToHistory,
  DEFAULT_SETTINGS,
  HISTORY_LIMIT,
  historyRowText,
  keyStatus,
  loadHistory,
  loadSettings,
  makeSolutionRecord,
  saveSettings,
  updateHistoryEntry,
  deleteFromHistory,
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
    { hint: "", thumbnail: "data:x", model: "claude-opus-5-5", solution: SOLVED, explained: true },
    new Date(2026, 0, n),
  );

describe("settings", () => {
  it("falls back to defaults on missing or corrupt data", () => {
    const store = memoryStore();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    store.data.set("mathbot.settings.v2", "{not json");
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it("defaults to the fastest model", () => {
    expect(DEFAULT_SETTINGS.model).toBe("claude-haiku-5-5");
  });

  // Every v1 install had Opus saved as the old default. Moving them to the new default must
  // keep the API key: losing it would leave the parent unable to solve anything.
  it("moves v1 settings to the new default model, keeping the key", () => {
    const store = memoryStore();
    store.data.set(
      "mathbot.settings.v1",
      JSON.stringify({ api_key: "sk-old", model: "claude-opus-5-5", show_why: false }),
    );
    expect(loadSettings(store)).toEqual({ api_key: "sk-old", model: "claude-haiku-5-5" });
  });

  // The explanations switch went away on 2026-12-05. Settings saved with it must still load,
  // or the parent's saved key would be lost.
  it("reads settings saved with the old explanations switch", () => {
    const store = memoryStore();
    store.data.set(
      "mathbot.settings.v2",
      JSON.stringify({ api_key: "sk-k", model: "claude-sonnet-5-5", show_why: true }),
    );
    expect(loadSettings(store)).toEqual({ api_key: "sk-k", model: "claude-sonnet-5-5" });
  });

  it("prefers v2 settings over v1", () => {
    const store = memoryStore();
    store.data.set(
      "mathbot.settings.v1",
      JSON.stringify({ api_key: "sk-old", model: "claude-opus-5-5", show_why: true }),
    );
    const s = { api_key: "sk-new", model: "claude-opus-5-5" as const };
    saveSettings(store, s);
    expect(loadSettings(store)).toEqual(s);
  });

  it("round-trips", () => {
    const store = memoryStore();
    const s = { api_key: "k", model: "claude-sonnet-5-5" as const };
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

  it("treats entries saved before the two passes as explained", () => {
    const store = memoryStore();
    addToHistory(store, entry(1));
    const raw = JSON.parse(store.data.get("mathbot.history.v1")!) as Array<Record<string, unknown>>;
    delete raw[0]!["explained"];
    store.data.set("mathbot.history.v1", JSON.stringify(raw));
    expect(loadHistory(store)[0]?.explained).toBe(true);
  });

  it("updates an entry in place when its explanations arrive", () => {
    const store = memoryStore();
    addToHistory(store, { ...entry(1), explained: false });
    addToHistory(store, entry(2));
    const first = loadHistory(store)[1]!;
    expect(updateHistoryEntry(store, { ...first, explained: true })).toBe(true);
    const list = loadHistory(store);
    expect(list.map((e) => e.created_at)).toEqual([entry(2).created_at, entry(1).created_at]);
    expect(list[1]?.explained).toBe(true);
  });

  // Explanations that finish after the parent deleted the solution must not bring it back.
  it("doesn't re-add an entry that was deleted while it was being explained", () => {
    const store = memoryStore();
    const e = { ...entry(1), explained: false };
    addToHistory(store, e);
    deleteFromHistory(store, e.id);
    expect(updateHistoryEntry(store, { ...e, explained: true })).toBe(false);
    expect(loadHistory(store)).toEqual([]);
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

describe("keyStatus", () => {
  it("shows only the last four characters of a saved key", () => {
    const text = keyStatus("sk-ant-api03-secretpart-x7Qa");
    expect(text).toBe("Key saved, ending in x7Qa.");
    expect(text).not.toContain("secret");
  });
  it("says when there is no key", () => {
    expect(keyStatus("  ")).toMatch(/No key saved/);
  });
});

describe("historyRowText", () => {
  const problem = SOLVED.problems[0]!;
  it("uses the topic as the title and the label as the detail", () => {
    expect(historyRowText(SOLVED)).toEqual({ title: "Multiplying fractions", detail: "#1" });
  });
  it("counts the other problems in the photo", () => {
    const three = { ...SOLVED, problems: [problem, problem, problem] };
    expect(historyRowText(three).detail).toBe("#1 and 2 more problems");
  });
  it("names an unreadable photo instead of leaving the row blank", () => {
    const none = { status: "unreadable" as const, message: "Blurry", problems: [] };
    expect(historyRowText(none)).toEqual({ title: "Couldn't read the photo", detail: "" });
  });
});
