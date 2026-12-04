/*
 * Every failure the user can see carries a code and a sentence telling them what to do next.
 * Without this, a bad key, an offline phone and an overloaded API all looked like the same
 * "something went wrong", and the parent had no way to tell which one to fix.
 */

export type ErrorCode =
  | "NO_KEY"
  | "BAD_KEY"
  | "NO_ACCESS"
  | "OFFLINE"
  | "RATE_LIMIT"
  | "BUSY"
  | "BAD_REQUEST"
  | "CANCELLED"
  | "REFUSED"
  | "TRUNCATED"
  | "BAD_OUTPUT"
  | "BAD_IMAGE"
  | "UNKNOWN";

const REMEDY: Readonly<Record<ErrorCode, string>> = {
  NO_KEY: "Add your Anthropic API key in Settings first.",
  BAD_KEY:
    "The API key was rejected. Check it in Settings, or create a new one in the Claude Console.",
  NO_ACCESS: "This API key can't use the selected model. Pick another model in Settings.",
  OFFLINE: "Couldn't reach the server. Check your internet connection and try again.",
  RATE_LIMIT: "Too many requests right now. Wait a minute and try again.",
  BUSY: "The service is busy. Try again in a minute.",
  BAD_REQUEST: "The request was rejected. Try a smaller or clearer photo.",
  CANCELLED: "Cancelled.",
  REFUSED: "This photo couldn't be answered. Try a photo with only the math problem in it.",
  TRUNCATED:
    "The answer was too long to finish. Crop the photo to fewer problems, or say which one in the box below the photo.",
  BAD_OUTPUT: "The answer came back garbled. Try again.",
  BAD_IMAGE: "That file couldn't be read as a picture. Try taking the photo again.",
  UNKNOWN: "Something unexpected went wrong. Try again.",
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly remedy: string;
  /** The raw cause, for the console only. Never rendered. */
  override readonly cause: unknown;

  constructor(code: ErrorCode, cause?: unknown) {
    super(`${code}: ${REMEDY[code]}`);
    this.name = "AppError";
    this.code = code;
    this.remedy = REMEDY[code];
    this.cause = cause;
  }
}
