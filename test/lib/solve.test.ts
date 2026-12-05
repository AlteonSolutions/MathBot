import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { AppError } from "../../src/lib/errors";
import { SolutionSchema } from "../../src/lib/solution";
import {
  buildAnswerRequest,
  buildExplainRequest,
  interpretAnswer,
  interpretMessage,
  toAppError,
} from "../../src/lib/solve";
import { SOLVED } from "./fixtures";

const QUICK = {
  status: "solved",
  message: "",
  problems: [
    {
      label: "#1",
      topic: "T",
      statement: "1+1",
      steps: [{ math: "= 2", note: "" }],
      answer: "2",
      method: "",
    },
  ],
};

const text = (t: string) => ({ type: "text", text: t });

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    return err instanceof AppError ? err.code : "NOT_APP_ERROR";
  }
  return "NO_THROW";
}

describe("interpretMessage", () => {
  it("returns a valid solution", () => {
    const out = interpretMessage(
      {
        stop_reason: "end_turn",
        content: [{ type: "thinking" }, text(JSON.stringify(SOLVED))],
      },
      SolutionSchema,
    );
    expect(out).toEqual(SOLVED);
  });

  it("refuses to present a cut-off reply as complete", () => {
    expect(
      codeOf(() =>
        interpretMessage(
          { stop_reason: "max_tokens", content: [text('{"status":"solved"')] },
          SolutionSchema,
        ),
      ),
    ).toBe("TRUNCATED");
  });

  it("reports a refusal", () => {
    expect(
      codeOf(() => interpretMessage({ stop_reason: "refusal", content: [] }, SolutionSchema)),
    ).toBe("REFUSED");
  });

  it("ignores text written before a fallback model took over", () => {
    const out = interpretMessage(
      {
        stop_reason: "end_turn",
        content: [text('{"status":"sol'), { type: "fallback" }, text(JSON.stringify(SOLVED))],
      },
      SolutionSchema,
    );
    expect(out.problems[0]?.label).toBe("#1");
  });

  it("rejects JSON that doesn't match the schema", () => {
    const bad = { ...SOLVED, extra: 1 };
    expect(
      codeOf(() =>
        interpretMessage(
          { stop_reason: "end_turn", content: [text(JSON.stringify(bad))] },
          SolutionSchema,
        ),
      ),
    ).toBe("BAD_OUTPUT");
  });

  it("rejects 'solved' with nothing solved", () => {
    const empty = { status: "solved", message: "", problems: [] };
    expect(
      codeOf(() =>
        interpretAnswer({ stop_reason: "end_turn", content: [text(JSON.stringify(empty))] }),
      ),
    ).toBe("BAD_OUTPUT");
  });

  it("accepts an unreadable photo with no problems", () => {
    const unreadable = { status: "unreadable", message: "Too blurry.", problems: [] };
    const out = interpretAnswer({
      stop_reason: "end_turn",
      content: [text(JSON.stringify(unreadable))],
    });
    expect(out.status).toBe("unreadable");
  });

  // The answer pass must not carry the explanation fields: they are what made it slow.
  it("accepts a well-formed answer-pass reply", () => {
    const out = interpretAnswer({
      stop_reason: "end_turn",
      content: [text(JSON.stringify(QUICK))],
    });
    expect(out.problems[0]?.answer).toBe("2");
  });

  it("rejects an answer-pass reply that includes explanations", () => {
    const withWhy = {
      ...QUICK,
      problems: [{ ...QUICK.problems[0], steps: [{ math: "= 2", note: "", why: "x" }] }],
    };
    expect(
      codeOf(() =>
        interpretAnswer({ stop_reason: "end_turn", content: [text(JSON.stringify(withWhy))] }),
      ),
    ).toBe("BAD_OUTPUT");
  });
});

describe("toAppError", () => {
  it("maps SDK errors to codes", () => {
    const headers = new Headers();
    expect(toAppError(new Anthropic.AuthenticationError(401, {}, "bad", headers)).code).toBe(
      "BAD_KEY",
    );
    expect(toAppError(new Anthropic.RateLimitError(429, {}, "slow", headers)).code).toBe(
      "RATE_LIMIT",
    );
    expect(toAppError(new Anthropic.APIUserAbortError()).code).toBe("CANCELLED");
    expect(toAppError(new Error("?")).code).toBe("UNKNOWN");
  });
});

describe("buildAnswerRequest", () => {
  it("sends the photo before the instruction, with the parent's note, at low effort", () => {
    const req = buildAnswerRequest({
      model: "claude-opus-5-5",
      imageBase64: "AAAA",
      hint: "just #4",
    });
    const content = req.messages[0]!.content;
    expect(content[0]).toMatchObject({ type: "image", source: { data: "AAAA" } });
    expect(content[1]).toMatchObject({ type: "text" });
    expect(JSON.stringify(content[1])).toContain("just #4");
    expect(req.output_config.effort).toBe("low");
    expect(req).toMatchObject({ fallbacks: "default" });
  });

  // Haiku 5.5 has no server-side fallback; sending the option for it fails every request.
  it("leaves out the fallback option for Haiku", () => {
    const req = buildAnswerRequest({ model: "claude-haiku-5-5", imageBase64: "AAAA", hint: "" });
    expect("fallbacks" in req).toBe(false);
    expect("betas" in req).toBe(false);
  });
});

describe("buildExplainRequest", () => {
  it("sends the working without explanations, and the photo when there is one", () => {
    const req = buildExplainRequest({
      model: "claude-haiku-5-5",
      solution: SOLVED,
      imageBase64: "BBBB",
      hint: "",
    });
    const content = req.messages[0]!.content;
    expect(content[0]).toMatchObject({ type: "image", source: { data: "BBBB" } });
    const sent = JSON.stringify(content[1]);
    expect(sent).toContain("12}{25}");
    expect(sent).not.toContain("Multiply across.");
    expect(sent).not.toContain("Cancel first");
  });

  it("asks for no student feedback when the photo isn't available", () => {
    const req = buildExplainRequest({
      model: "claude-haiku-5-5",
      solution: SOLVED,
      imageBase64: null,
      hint: "",
    });
    const content = req.messages[0]!.content;
    expect(content.length).toBe(1);
    expect(JSON.stringify(content[0])).toContain("leave student_work empty");
  });
});
