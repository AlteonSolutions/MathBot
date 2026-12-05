/*
 * Sends a photo to Claude and turns the reply into a validated Solution or a coded AppError, in
 * two passes: `solvePhoto` gets the answer and the working as fast as it can, and
 * `explainSolution` then adds everything written for the parent (DECISIONS.md, 2026-12-04,
 * "Answer first, explain second").
 *
 * The browser calls the API directly with the parent's own key (see DECISIONS.md, 2026-12-04,
 * "Call the Claude API from the browser"). There is no server of ours in between.
 *
 * `interpretMessage` is split out and pure so the cases that are easy to get quietly wrong
 * (a refusal, a reply cut off by max_tokens, a fallback model taking over mid-answer) are
 * tested without a network.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { z } from "zod";
import { AppError } from "./errors";
import { completedPrefix } from "./partialJson";
import { ANSWER_PROMPT, EXPLAIN_PROMPT, answerInstruction, explainInstruction } from "./prompt";
import {
  ExplanationSchema,
  QuickSolutionSchema,
  mergeExplanation,
  partialSolution,
  quickToSolution,
  type QuickSolution,
  type Solution,
} from "./solution";
import type { ModelId } from "./storage";

/**
 * Output caps, thinking included. The answer pass is the working of a page of problems with
 * short notes, a few thousand tokens, plus room for the brief thinking low effort allows. The
 * explanation pass writes several sentences per line and a check per problem, about 15K tokens
 * for a ten-problem page. Both stream, so a cap costs nothing unless it is used.
 */
const ANSWER_MAX_TOKENS = 16_000;
const EXPLAIN_MAX_TOKENS = 32_000;

/**
 * Models that the API can re-run on its recommended fallback model when their safety classifier
 * declines. Haiku 5.5 has no server-side fallback, and sending the option for it is an error.
 */
const HAS_FALLBACK: ReadonlySet<ModelId> = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

function fallbackOptions(model: ModelId) {
  return HAS_FALLBACK.has(model)
    ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
    : {};
}

function imageBlock(data: string) {
  return {
    type: "image" as const,
    source: { type: "base64" as const, media_type: "image/jpeg" as const, data },
  };
}

export interface SolveInput {
  apiKey: string;
  model: ModelId;
  /** Base64 JPEG, no data: prefix. */
  imageBase64: string;
  hint: string;
  signal?: AbortSignal;
  /** Called once when the model starts writing its answer (after thinking). */
  onWriting?: () => void;
  /**
   * Called with the working so far each time another line is finished, so the paper can be
   * drawn while the reply streams. Unvalidated beyond its shape: only for display.
   */
  onPartial?: (solution: Solution) => void;
}

export function buildAnswerRequest(input: Pick<SolveInput, "model" | "imageBase64" | "hint">) {
  return {
    model: input.model,
    max_tokens: ANSWER_MAX_TOKENS,
    ...fallbackOptions(input.model),
    thinking: { type: "adaptive" as const },
    output_config: {
      // Low effort: the parent is waiting on this pass, and the user asked for the answer first
      // and fast. School problems rarely need long reasoning; adaptive thinking still thinks
      // when a problem does.
      effort: "low" as const,
      format: betaZodOutputFormat(QuickSolutionSchema),
    },
    system: [
      { type: "text" as const, text: ANSWER_PROMPT, cache_control: { type: "ephemeral" as const } },
    ],
    messages: [
      {
        role: "user" as const,
        content: [
          imageBlock(input.imageBase64),
          { type: "text" as const, text: answerInstruction(input.hint) },
        ],
      },
    ],
  };
}

export interface ExplainInput {
  apiKey: string;
  model: ModelId;
  solution: Solution;
  /** The photo, when it is still in memory; null when explaining a solution from history. */
  imageBase64: string | null;
  hint: string;
  signal?: AbortSignal;
}

export function buildExplainRequest(input: Omit<ExplainInput, "apiKey" | "signal">) {
  const text = explainInstruction(input.solution.problems, input.hint, input.imageBase64 !== null);
  return {
    model: input.model,
    max_tokens: EXPLAIN_MAX_TOKENS,
    ...fallbackOptions(input.model),
    thinking: { type: "adaptive" as const },
    output_config: {
      // Medium: this pass runs while the parent is already reading the answer, so it can take
      // a little more care over the student-work feedback and the check.
      effort: "medium" as const,
      format: betaZodOutputFormat(ExplanationSchema),
    },
    system: [
      {
        type: "text" as const,
        text: EXPLAIN_PROMPT,
        cache_control: { type: "ephemeral" as const },
      },
    ],
    messages: [
      {
        role: "user" as const,
        content: [
          ...(input.imageBase64 !== null ? [imageBlock(input.imageBase64)] : []),
          { type: "text" as const, text },
        ],
      },
    ],
  };
}

/** The parts of a reply this module reads. A full BetaMessage satisfies it. */
export type ReplyLike = Pick<BetaMessage, "stop_reason"> & {
  content: ReadonlyArray<{ type: string; text?: string }>;
};

/** Checks the stop reason, drops text from before a fallback, and validates against `schema`. */
export function interpretMessage<T>(message: ReplyLike, schema: z.ZodType<T>): T {
  if (message.stop_reason === "refusal") throw new AppError("REFUSED");
  if (message.stop_reason === "max_tokens") throw new AppError("TRUNCATED");

  // After a fallback block, the text before it belongs to the model that declined and is
  // discarded; only the text after the last fallback is the answer.
  let start = 0;
  message.content.forEach((block, i) => {
    if (block.type === "fallback") start = i + 1;
  });
  const text = message.content
    .slice(start)
    .map((b) => (b.type === "text" && typeof b.text === "string" ? b.text : ""))
    .join("");

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new AppError("BAD_OUTPUT", err);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new AppError("BAD_OUTPUT", parsed.error);
  return parsed.data;
}

/** The answer pass's reply, with the one rule the schema can't hold: "solved" means something was. */
export function interpretAnswer(message: ReplyLike): QuickSolution {
  const quick = interpretMessage(message, QuickSolutionSchema);
  if (quick.status === "solved" && quick.problems.length === 0) {
    throw new AppError("BAD_OUTPUT", "status solved with no problems");
  }
  return quick;
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  // Most specific first: the SDK's error classes form a hierarchy under APIError.
  if (err instanceof Anthropic.APIUserAbortError) return new AppError("CANCELLED", err);
  if (err instanceof Anthropic.APIConnectionError) return new AppError("OFFLINE", err);
  if (err instanceof Anthropic.AuthenticationError) return new AppError("BAD_KEY", err);
  if (err instanceof Anthropic.PermissionDeniedError) return new AppError("NO_ACCESS", err);
  if (err instanceof Anthropic.NotFoundError) return new AppError("NO_ACCESS", err);
  if (err instanceof Anthropic.RateLimitError) return new AppError("RATE_LIMIT", err);
  if (err instanceof Anthropic.BadRequestError) return new AppError("BAD_REQUEST", err);
  if (err instanceof Anthropic.InternalServerError) return new AppError("BUSY", err);
  if (err instanceof Anthropic.APIError) {
    return new AppError(err.status === 529 ? "BUSY" : "UNKNOWN", err);
  }
  if (err instanceof DOMException && err.name === "AbortError") {
    return new AppError("CANCELLED", err);
  }
  return new AppError("UNKNOWN", err);
}

function client(apiKey: string): Anthropic {
  if (!apiKey.trim()) throw new AppError("NO_KEY");
  return new Anthropic({
    apiKey: apiKey.trim(),
    // The key is the user's own, typed into their own phone; see the module comment.
    dangerouslyAllowBrowser: true,
  });
}

async function run(
  what: string,
  apiKey: string,
  request: Parameters<Anthropic["beta"]["messages"]["stream"]>[0],
  signal: AbortSignal | undefined,
  onWriting?: () => void,
  onText?: (snapshot: string) => void,
): Promise<BetaMessage> {
  try {
    const stream = client(apiKey).beta.messages.stream(request, signal ? { signal } : {});
    let announced = false;
    // The snapshot is the current text block so far. After a fallback the new model starts a new
    // block, so the declined model's text never reaches onText.
    stream.on("text", (_delta, snapshot) => {
      if (!announced) {
        announced = true;
        onWriting?.();
      }
      onText?.(snapshot);
    });
    return await stream.finalMessage();
  } catch (err) {
    const appErr = toAppError(err);
    if (appErr.code !== "CANCELLED") console.error(`${what} failed`, appErr.code, err);
    throw appErr;
  }
}

/** The answer pass: the working and the answer, with the explanation fields still empty. */
export async function solvePhoto(input: SolveInput): Promise<Solution> {
  let linesShown = 0;
  const onText = input.onPartial
    ? (snapshot: string) => {
        const partial = partialSolution(completedPrefix(snapshot));
        const lines = partial?.problems.reduce((n, p) => n + p.steps.length, 0) ?? 0;
        if (partial && lines > linesShown) {
          linesShown = lines;
          input.onPartial?.(partial);
        }
      }
    : undefined;
  const message = await run(
    "solve",
    input.apiKey,
    buildAnswerRequest(input),
    input.signal,
    input.onWriting,
    onText,
  );
  try {
    return quickToSolution(interpretAnswer(message));
  } catch (err) {
    const appErr = toAppError(err);
    console.error("solve reply", appErr.code, err);
    throw appErr;
  }
}

/** The explanation pass: returns `input.solution` with the explanations merged in. */
export async function explainSolution(input: ExplainInput): Promise<Solution> {
  const message = await run("explain", input.apiKey, buildExplainRequest(input), input.signal);
  try {
    return mergeExplanation(input.solution, interpretMessage(message, ExplanationSchema));
  } catch (err) {
    const appErr = toAppError(err);
    console.error("explain reply", appErr.code, err);
    throw appErr;
  }
}
