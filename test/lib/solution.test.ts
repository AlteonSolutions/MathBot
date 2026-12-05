import { describe, expect, it } from "vitest";
import {
  mergeExplanation,
  quickToSolution,
  statementRepeatsFirstStep,
  workingWithAnswer,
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
      method: "Cancel, then multiply across.",
    },
    {
      label: "#2",
      topic: "Area",
      statement: "A = 3 \\times 4",
      steps: [{ math: "A = \\boxed{12}", note: "" }],
      answer: "12",
      method: "",
    },
  ],
};

const explanationFor = (whys: string[][]): Explanation => ({
  problems: whys.map((w, i) => ({
    whys: w,
    check: null,
    student_work: "",
    parent_tip: `tip ${i}`,
  })),
});

describe("quickToSolution", () => {
  it("keeps the working and method, and leaves every explanation empty", () => {
    const s = quickToSolution(QUICK);
    expect(SolutionSchema.safeParse(s).success).toBe(true);
    expect(s.problems[0]?.steps.map((st) => st.why)).toEqual(["", ""]);
    expect(s.problems[0]?.method).toBe("Cancel, then multiply across.");
    expect(s.problems[0]?.parent_tip).toBe("");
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
    expect(s.problems[0]?.parent_tip).toBe("tip 0");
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

describe("workingWithAnswer", () => {
  it("leaves working that already boxes the answer alone", () => {
    const p = quickToSolution(QUICK).problems[0]!;
    expect(workingWithAnswer(p)).toEqual(p.steps);
  });

  // The answer box above the paper is gone, so an answer the model forgot to box would
  // otherwise appear nowhere on the screen.
  it("adds the answer, boxed, when no line has it", () => {
    const p = { ...quickToSolution(QUICK).problems[0]!, steps: [{ math: "x", note: "", why: "" }] };
    const lines = workingWithAnswer(p);
    expect(lines.length).toBe(2);
    expect(lines[1]?.math).toBe("= \\boxed{\\frac{1}{3}}");
  });
});

describe("statementRepeatsFirstStep", () => {
  it("spots a bare problem that the first line repeats", () => {
    const p = quickToSolution(QUICK).problems[0]!;
    expect(statementRepeatsFirstStep(p)).toBe(true);
    expect(statementRepeatsFirstStep({ ...p, statement: "\\frac{1}{2}\\times\\frac{2}{3}" })).toBe(
      true,
    );
  });

  it("keeps a word problem, whose first line is different", () => {
    const p = quickToSolution(QUICK).problems[1]!;
    expect(statementRepeatsFirstStep({ ...p, statement: "\\text{Find the area}" })).toBe(false);
  });
});
