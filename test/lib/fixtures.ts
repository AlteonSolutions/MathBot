// A small, hand-written solution used by several tests. Not real customer data.
import type { Solution } from "../../src/lib/solution";

export const SOLVED: Solution = {
  status: "solved",
  message: "",
  problems: [
    {
      label: "#1",
      topic: "Multiplying fractions",
      statement: "\\frac{12}{25} \\times \\frac{10}{16}",
      steps: [
        { math: "\\frac{12}{25} \\times \\frac{10}{16}", note: "", why: "The problem." },
        {
          math: "= \\boxed{\\frac{3}{10}}",
          note: "",
          why: "Multiply across.",
        },
      ],
      answer: "\\frac{3}{10}",
      check: null,
      student_work: "",
      parent_tip: "Cancel first so the numbers stay small.",
    },
  ],
};
