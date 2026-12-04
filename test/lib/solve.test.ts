import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { AppError } from "../../src/lib/errors";
import { buildRequest, interpretMessage, toAppError } from "../../src/lib/solve";
import { SOLVED } from "./fixtures";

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
    const out = interpretMessage({
      stop_reason: "end_turn",
      content: [{ type: "thinking" }, text(JSON.stringify(SOLVED))],
    });
    expect(out).toEqual(SOLVED);
  });

  it("refuses to present a cut-off reply as complete", () => {
    expect(
      codeOf(() =>
        interpretMessage({ stop_reason: "max_tokens", content: [text('{"status":"solved"')] }),
      ),
    ).toBe("TRUNCATED");
  });

  it("reports a refusal", () => {
    expect(codeOf(() => interpretMessage({ stop_reason: "refusal", content: [] }))).toBe("REFUSED");
  });

  it("ignores text written before a fallback model took over", () => {
    const out = interpretMessage({
      stop_reason: "end_turn",
      content: [text('{"status":"sol'), { type: "fallback" }, text(JSON.stringify(SOLVED))],
    });
    expect(out.problems[0]?.label).toBe("#1");
  });

  it("rejects JSON that doesn't match the schema", () => {
    const bad = { ...SOLVED, extra: 1 };
    expect(
      codeOf(() =>
        interpretMessage({ stop_reason: "end_turn", content: [text(JSON.stringify(bad))] }),
      ),
    ).toBe("BAD_OUTPUT");
  });

  it("rejects 'solved' with nothing solved", () => {
    const empty = { status: "solved", message: "", problems: [] };
    expect(
      codeOf(() =>
        interpretMessage({ stop_reason: "end_turn", content: [text(JSON.stringify(empty))] }),
      ),
    ).toBe("BAD_OUTPUT");
  });

  it("accepts an unreadable photo with no problems", () => {
    const unreadable = { status: "unreadable", message: "Too blurry.", problems: [] };
    const out = interpretMessage({
      stop_reason: "end_turn",
      content: [text(JSON.stringify(unreadable))],
    });
    expect(out.status).toBe("unreadable");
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

describe("buildRequest", () => {
  it("sends the photo before the instruction, with the parent's note", () => {
    const req = buildRequest({ model: "claude-opus-5-5", imageBase64: "AAAA", hint: "just #4" });
    const content = req.messages[0]!.content;
    expect(content[0]).toMatchObject({ type: "image", source: { data: "AAAA" } });
    expect(content[1]).toMatchObject({ type: "text" });
    expect(JSON.stringify(content[1])).toContain("just #4");
    expect(req.fallbacks).toBe("default");
  });
});
