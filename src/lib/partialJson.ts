/*
 * Reads a JSON reply that is still being written, so the working can be drawn line by line as it
 * streams in instead of after the whole reply has arrived. Waiting for the full reply left the
 * parent looking at a spinner for the entire time the model was writing.
 *
 * Only whole objects inside arrays are kept: the text is cut just after the last `}` that closed
 * an array element (a finished step, or a finished problem), and the brackets still open at that
 * point are closed. So a line is never drawn half-written, and a string is never cut mid-way.
 */

/**
 * The longest prefix of `text` that ends with a finished object inside an array, closed up and
 * parsed. Null when no such object has finished yet, or the text isn't JSON.
 */
export function completedPrefix(text: string): unknown {
  const open: string[] = [];
  let inString = false;
  let escaped = false;
  let cut = -1;
  let closers = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") open.push("}");
    else if (c === "[") open.push("]");
    else if (c === "}" || c === "]") {
      if (open.pop() !== c) return null;
      if (c === "}" && open[open.length - 1] === "]") {
        cut = i + 1;
        closers = [...open].reverse().join("");
      }
    }
  }
  if (cut === -1) return null;
  try {
    return JSON.parse(text.slice(0, cut) + closers) as unknown;
  } catch {
    return null;
  }
}
