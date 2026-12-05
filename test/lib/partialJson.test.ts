import { describe, expect, it } from "vitest";
import { completedPrefix } from "../../src/lib/partialJson";

const FULL = JSON.stringify({
  status: "solved",
  message: "",
  problems: [
    {
      label: "#1",
      topic: "T",
      statement: "a",
      steps: [
        { math: "\\frac{1}{2}", note: "x" },
        { math: "= \\boxed{1}", note: 'say "hi" }' },
      ],
      answer: "1",
    },
  ],
});

describe("completedPrefix", () => {
  it("returns nothing before the first step has finished", () => {
    const upToFirstStep = FULL.slice(0, FULL.indexOf("}"));
    expect(completedPrefix(upToFirstStep)).toBeNull();
    expect(completedPrefix("")).toBeNull();
  });

  it("keeps finished steps and drops the one being written", () => {
    const midSecond = FULL.slice(0, FULL.indexOf("boxed") + 3);
    const out = completedPrefix(midSecond) as { problems: Array<{ steps: unknown[] }> };
    expect(out.problems[0]?.steps).toEqual([{ math: "\\frac{1}{2}", note: "x" }]);
  });

  // A note containing a quote and a brace must not be mistaken for the end of the step.
  it("is not fooled by braces and escaped quotes inside strings", () => {
    const midNote = FULL.slice(0, FULL.indexOf("hi") + 2);
    const out = completedPrefix(midNote) as { problems: Array<{ steps: unknown[] }> };
    expect(out.problems[0]?.steps.length).toBe(1);
  });

  it("returns every step at every cut point, never a half-written one", () => {
    for (let n = 1; n <= FULL.length; n++) {
      const out = completedPrefix(FULL.slice(0, n)) as {
        problems?: Array<{ steps?: Array<{ math: string; note: string }> }>;
      } | null;
      for (const step of out?.problems?.[0]?.steps ?? []) {
        expect(["\\frac{1}{2}", "= \\boxed{1}"]).toContain(step.math);
      }
    }
  });

  it("reads the complete reply", () => {
    expect(completedPrefix(FULL)).toEqual(JSON.parse(FULL));
  });

  it("gives up on text that isn't JSON", () => {
    expect(completedPrefix("}{]")).toBeNull();
  });
});
