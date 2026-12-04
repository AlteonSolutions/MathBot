/*
 * Sends one photo to Claude and turns the reply into a validated Solution or a coded AppError.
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
import { AppError } from "./errors";
import { SYSTEM_PROMPT, userInstruction } from "./prompt";
import { SolutionSchema, type Solution } from "./solution";
import type { ModelId } from "./storage";

/**
 * Room for adaptive thinking plus a page of worked problems. A ten-problem worksheet with
 * checks comes to roughly 15K output tokens; the rest is thinking headroom. The request
 * streams, so a large cap costs nothing unless it is used and cannot hit an HTTP timeout.
 */
const MAX_TOKENS = 32_000;

export interface SolveInput {
  apiKey: string;
  model: ModelId;
  /** Base64 JPEG, no data: prefix. */
  imageBase64: string;
  hint: string;
  signal?: AbortSignal;
  /** Called once when the model starts writing its answer (after thinking). */
  onWriting?: () => void;
}

export function buildRequest(input: Pick<SolveInput, "model" | "imageBase64" | "hint">) {
  return {
    model: input.model,
    max_tokens: MAX_TOKENS,
    betas: ["server-side-fallback-2026-07-01"],
    // If the model's safety classifier declines, the API re-runs the request on its
    // recommended fallback model instead of returning nothing.
    fallbacks: "default" as const,
    thinking: { type: "adaptive" as const },
    output_config: {
      // A wrong step is the failure that matters here, so pay for careful reasoning.
      effort: "high" as const,
      format: betaZodOutputFormat(SolutionSchema),
    },
    system: [
      { type: "text" as const, text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" as const } },
    ],
    messages: [
      {
        role: "user" as const,
        content: [
          {
            type: "image" as const,
            source: {
              type: "base64" as const,
              media_type: "image/jpeg" as const,
              data: input.imageBase64,
            },
          },
          { type: "text" as const, text: userInstruction(input.hint) },
        ],
      },
    ],
  };
}

/** The parts of a reply this module reads. A full BetaMessage satisfies it. */
export type ReplyLike = Pick<BetaMessage, "stop_reason"> & {
  content: ReadonlyArray<{ type: string; text?: string }>;
};

export function interpretMessage(message: ReplyLike): Solution {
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
  const parsed = SolutionSchema.safeParse(json);
  if (!parsed.success) throw new AppError("BAD_OUTPUT", parsed.error);
  if (parsed.data.status === "solved" && parsed.data.problems.length === 0) {
    throw new AppError("BAD_OUTPUT", "status solved with no problems");
  }
  return parsed.data;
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

export async function solvePhoto(input: SolveInput): Promise<Solution> {
  if (!input.apiKey.trim()) throw new AppError("NO_KEY");
  try {
    const client = new Anthropic({
      apiKey: input.apiKey.trim(),
      // The key is the user's own, typed into their own phone; see the module comment.
      dangerouslyAllowBrowser: true,
    });
    const stream = client.beta.messages.stream(buildRequest(input), {
      ...(input.signal ? { signal: input.signal } : {}),
    });
    let announced = false;
    stream.on("text", () => {
      if (!announced) {
        announced = true;
        input.onWriting?.();
      }
    });
    const message = await stream.finalMessage();
    return interpretMessage(message);
  } catch (err) {
    const appErr = toAppError(err);
    if (appErr.code !== "CANCELLED") console.error("solve failed", appErr.code, err);
    throw appErr;
  }
}
