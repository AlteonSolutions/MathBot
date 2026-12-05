/*
 * The one definition of a worked solution: what the model must return, what history stores,
 * and what the UI renders. Every other file imports these types; none redeclares the shape.
 *
 * Constraints the API cannot enforce: structured outputs reject recursive schemas and numeric
 * or length limits, so math arrives as flat LaTeX strings (see mathMarkup.ts) and the schema has
 * no min/max. Objects are `.strict()` so the generated JSON schema says additionalProperties:
 * false, which structured outputs requires.
 */
import { z } from "zod";

export const StepSchema = z
  .object({
    /** One line of working in the LaTeX subset from mathMarkup.ts. */
    math: z.string(),
    /** Short red margin note, like "12 & 16 ÷ 4". Empty string for none. */
    note: z.string(),
    /** One or two plain sentences for the parent: what happened in this line and why. */
    why: z.string(),
  })
  .strict();

export const CheckSchema = z
  .object({
    /** For example "Check without canceling:". */
    heading: z.string(),
    steps: z.array(StepSchema),
  })
  .strict();

export const ProblemSchema = z
  .object({
    /** The problem's number or name on the page, for example "#4". Empty string if none. */
    label: z.string(),
    /** For example "Multiplying fractions" or "Surface area of a prism". */
    topic: z.string(),
    /**
     * The general method for this kind of problem in a few short sentences, for the parent to
     * review before helping. No numbers from this particular problem.
     */
    method: z.string(),
    /** The problem as read from the photo, in the LaTeX subset (\text{} for words). */
    statement: z.string(),
    steps: z.array(StepSchema),
    /** The final answer, simplified, with units. LaTeX subset. */
    answer: z.string(),
    check: CheckSchema.nullable(),
    /** Feedback on the student's written work if the photo shows any, else empty string. */
    student_work: z.string(),
    /** How a parent can explain this, or the mistake students usually make. */
    parent_tip: z.string(),
  })
  .strict();

export const SolutionSchema = z
  .object({
    /**
     * solved: problems holds at least one solved problem.
     * unreadable: the photo is too blurry, dark or cropped; message says what to retake.
     * not_math: the photo holds no math problem; message says what was seen.
     */
    status: z.enum(["solved", "unreadable", "not_math"]),
    message: z.string(),
    problems: z.array(ProblemSchema),
  })
  .strict();

/*
 * The two passes (see DECISIONS.md, "Explain only on request"). The answer pass returns what a
 * parent needs to remember how the problem goes: the working with short margin notes and the
 * answer. The explanation pass runs only when the parent asks for it, and returns the method and
 * the longer teaching text, matched to those steps by position. Both are
 * merged into the one Solution shape above, which is what history stores and the UI renders.
 */

export const QuickStepSchema = z
  .object({
    math: z.string(),
    note: z.string(),
  })
  .strict();

export const QuickProblemSchema = z
  .object({
    label: z.string(),
    topic: z.string(),
    statement: z.string(),
    steps: z.array(QuickStepSchema),
    answer: z.string(),
  })
  .strict();

export const QuickSolutionSchema = z
  .object({
    status: z.enum(["solved", "unreadable", "not_math"]),
    message: z.string(),
    problems: z.array(QuickProblemSchema),
  })
  .strict();

export const ProblemExplanationSchema = z
  .object({
    /** The short "How to solve" recipe, written at the top of the paper. */
    method: z.string(),
    /** One plain explanation per step of the answer pass, in the same order. */
    whys: z.array(z.string()),
    check: CheckSchema.nullable(),
    student_work: z.string(),
    parent_tip: z.string(),
  })
  .strict();

export const ExplanationSchema = z
  .object({
    /** One entry per solved problem, in the same order as the answer pass. */
    problems: z.array(ProblemExplanationSchema),
  })
  .strict();

export type Step = z.infer<typeof StepSchema>;
export type Check = z.infer<typeof CheckSchema>;
export type Problem = z.infer<typeof ProblemSchema>;
export type Solution = z.infer<typeof SolutionSchema>;
export type QuickSolution = z.infer<typeof QuickSolutionSchema>;
export type Explanation = z.infer<typeof ExplanationSchema>;

/** The answer pass as a full Solution, with the explanation fields empty until they arrive. */
export function quickToSolution(quick: QuickSolution): Solution {
  return {
    status: quick.status,
    message: quick.message,
    problems: quick.problems.map((p) => ({
      label: p.label,
      topic: p.topic,
      method: "",
      statement: p.statement,
      steps: p.steps.map((s) => ({ math: s.math, note: s.note, why: "" })),
      answer: p.answer,
      check: null,
      student_work: "",
      parent_tip: "",
    })),
  };
}

/**
 * Adds the explanation pass to a solution. The two are matched by position, so a mismatch is the
 * quiet failure here: a "why" shown under the wrong line reads as plausible and is wrong. So the
 * whys for a problem are used only when there is exactly one per step; otherwise that problem
 * keeps its working without whys (the other fields still apply). Problems the explanation doesn't
 * reach keep what they had.
 */
export function mergeExplanation(solution: Solution, explanation: Explanation): Solution {
  return {
    ...solution,
    problems: solution.problems.map((p, i) => {
      const ex = explanation.problems[i];
      if (!ex) return p;
      const whysFit = ex.whys.length === p.steps.length;
      return {
        ...p,
        method: ex.method,
        steps: whysFit ? p.steps.map((s, j) => ({ ...s, why: ex.whys[j] ?? "" })) : p.steps,
        check: ex.check,
        student_work: ex.student_work,
        parent_tip: ex.parent_tip,
      };
    }),
  };
}

/**
 * The lines to draw on the paper. The answer is shown boxed in red on the last line, not in a
 * separate box. The prompt asks for that, but if a reply leaves the box out, the answer is added
 * as a boxed last line so it is never missing from the page.
 */
export function workingWithAnswer(p: Problem): Step[] {
  if (p.steps.some((s) => s.math.includes("\\boxed")) || !p.answer.trim()) return p.steps;
  return [...p.steps, { math: `= \\boxed{${p.answer}}`, note: "", why: "" }];
}

/**
 * Whether the printed problem is just the first line of working again, as with a bare fraction
 * problem. Then the card above the paper says nothing new and is left out. Word problems keep it.
 */
export function statementRepeatsFirstStep(p: Problem): boolean {
  const squash = (t: string) => t.replace(/\s+|\\[,;! ]/g, "");
  const first = p.steps[0]?.math;
  return first !== undefined && squash(first) === squash(p.statement);
}

/**
 * The answer pass as far as it has been written, for drawing while it streams (see
 * partialJson.ts). Lenient on purpose: fields not yet written come back empty, and a step that
 * doesn't have the step shape is left out rather than failing the whole picture. The finished
 * reply is still validated strictly before anything is saved.
 */
export function partialSolution(raw: unknown): Solution | null {
  const obj = (v: unknown): Record<string, unknown> | null =>
    typeof v === "object" && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const root = obj(raw);
  if (!root || !Array.isArray(root["problems"])) return null;
  const problems = root["problems"].flatMap((item) => {
    const p = obj(item);
    if (!p) return [];
    const steps = Array.isArray(p["steps"])
      ? p["steps"].flatMap((s) => {
          const parsed = QuickStepSchema.safeParse(s);
          return parsed.success ? [parsed.data] : [];
        })
      : [];
    return [
      {
        label: str(p["label"]),
        topic: str(p["topic"]),
        statement: str(p["statement"]),
        steps,
        answer: str(p["answer"]),
      },
    ];
  });
  return quickToSolution({ status: "solved", message: "", problems });
}
