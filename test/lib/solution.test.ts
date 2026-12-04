import { describe, expect, it } from "vitest";
import {
  mergeExplanation,
  quickToSolution,
  SolutionSchema,
  type Explanation,
  type QuickSolution,
} from "../../src/lib/solution";

const QUICK: QuickSolution = {
  status: "solved",
  message: "",
  problems: [
    {
      label: "#1",
      topic: "Multiplying fractions",
      statement: "\\frac{1}{2} \\times \\frac{2}{3}",
      steps: [
        { math: "\\frac{1}{2} \\times \\frac{2}{3}", note: "" },
        { math: "= \\boxed{\\frac{1}{3}}", note: "2 & 2 ÷ 2" },
      ],
      answer: "\\frac{1}{3}",
    },
    {
      label: "#2",
      topic: "Area",
      statement: "A = 3 \\times 4",
      steps: [{ math: "A = \\boxed{12}", note: "" }],
      answer: "12",
    },
  ],
};

const explanationFor = (whys: string[][]): Explanation => ({
  problems: whys.map((w, i) => ({
    method: `method ${i}`,
    whys: w,
    check: null,
    student_work: "",
    parent_tip: `tip ${i}`,
  })),
});

describe("quickToSolution", () => {
  it("keeps the working and leaves every explanation empty", () => {
    const s = quickToSolution(QUICK);
    expect(SolutionSchema.safeParse(s).success).toBe(true);
    expect(s.problems[0]?.steps.map((st) => st.why)).toEqual(["", ""]);
    expect(s.problems[0]?.method).toBe("");
    expect(s.problems[0]?.steps[1]?.note).toBe("2 & 2 ÷ 2");
  });
});

describe("mergeExplanation", () => {
  it("puts each why under its own line", () => {
    const s = mergeExplanation(quickToSolution(QUICK), explanationFor([["a", "b"], ["c"]]));
    expect(s.problems[0]?.steps.map((st) => st.why)).toEqual(["a", "b"]);
    expect(s.problems[1]?.steps.map((st) => st.why)).toEqual(["c"]);
    expect(s.problems[1]?.parent_tip).toBe("tip 1");
  });

  // A why shown under the wrong line reads as plausible and is wrong, so a count mismatch drops
  // that problem's whys rather than shifting them.
  it("drops whys that don't match the steps one to one", () => {
    const s = mergeExplanation(quickToSolution(QUICK), explanationFor([["only one"], ["c"]]));
    expect(s.problems[0]?.steps.map((st) => st.why)).toEqual(["", ""]);
    expect(s.problems[0]?.method).toBe("method 0");
    expect(s.problems[1]?.steps[0]?.why).toBe("c");
  });

  it("leaves problems the explanation doesn't cover as they were", () => {
    const s = mergeExplanation(quickToSolution(QUICK), explanationFor([["a", "b"]]));
    expect(s.problems[1]).toEqual(quickToSolution(QUICK).problems[1]);
  });

  it("never changes the working itself", () => {
    const before = quickToSolution(QUICK);
    const after = mergeExplanation(before, explanationFor([["a", "b"], ["c"]]));
    expect(after.problems.map((p) => p.steps.map((s) => s.math))).toEqual(
      before.problems.map((p) => p.steps.map((s) => s.math)),
    );
    expect(after.problems.map((p) => p.answer)).toEqual(before.problems.map((p) => p.answer));
  });
});
