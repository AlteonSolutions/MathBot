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

export type Step = z.infer<typeof StepSchema>;
export type Check = z.infer<typeof CheckSchema>;
export type Problem = z.infer<typeof ProblemSchema>;
export type Solution = z.infer<typeof SolutionSchema>;
