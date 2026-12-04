/*
 * Parses the small LaTeX subset the model writes math in, into a flat-ish tree the notebook
 * renderer can draw in handwriting.
 *
 * Why not KaTeX/MathJax: they draw in their own typeset fonts, and the whole point of the app is
 * a worked solution that looks like a teacher wrote it in a notebook, cancel marks and all. Why
 * not a recursive JSON tree from the model instead: structured outputs do not accept recursive
 * schemas, and the model writes LaTeX far more reliably than a home-made format anyway.
 *
 * The parser never throws. Model output is untrusted input; an unbalanced brace or an unknown
 * command degrades to visible text plus a warning, never a blank step. A step that silently
 * vanished would be the worst failure here: a solution that reads as complete but skips a line.
 */

export type MathNode =
  | { k: "text"; v: string }
  | { k: "frac"; n: MathNode[]; d: MathNode[] }
  /** A crossed-out value; `to` is the value written beside it (\cancelto), or null (\cancel). */
  | { k: "cancel"; v: MathNode[]; to: MathNode[] | null }
  | { k: "sup"; v: MathNode[] }
  | { k: "sub"; v: MathNode[] }
  | { k: "sqrt"; v: MathNode[]; index: MathNode[] | null }
  | { k: "box"; v: MathNode[] }
  | { k: "over"; v: MathNode[] }
  | { k: "group"; v: MathNode[] }
  | { k: "br" };

export interface ParseResult {
  nodes: MathNode[];
  /** Things the parser had to guess at. Empty for well-formed input. */
  warnings: string[];
}

const SYMBOLS: Readonly<Record<string, string>> = {
  times: "×",
  div: "÷",
  cdot: "·",
  pm: "±",
  mp: "∓",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  sim: "∼",
  cong: "≅",
  equiv: "≡",
  pi: "π",
  theta: "θ",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  Delta: "Δ",
  lambda: "λ",
  mu: "μ",
  sigma: "σ",
  Sigma: "Σ",
  omega: "ω",
  phi: "φ",
  infty: "∞",
  degree: "°",
  circ: "°",
  angle: "∠",
  measuredangle: "∠",
  triangle: "△",
  perp: "⊥",
  parallel: "∥",
  therefore: "∴",
  to: "→",
  rightarrow: "→",
  Rightarrow: "⇒",
  implies: "⇒",
  leftarrow: "←",
  leftrightarrow: "↔",
  in: "∈",
  cup: "∪",
  cap: "∩",
  ldots: "…",
  dots: "…",
  cdots: "⋯",
  percent: "%",
  "%": "%",
  $: "$",
  "{": "{",
  "}": "}",
  "&": "&",
  "#": "#",
  _: "_",
  " ": " ",
  ",": " ",
  ";": " ",
  ":": " ",
  "!": "",
  quad: "  ",
  qquad: "    ",
  lt: "<",
  gt: ">",
  vert: "|",
  mid: "|",
  lbrace: "{",
  rbrace: "}",
  langle: "⟨",
  rangle: "⟩",
};

/** Commands that only change font or size; their argument is rendered as-is. */
const PASS_THROUGH = new Set([
  "mathrm",
  "mathbf",
  "mathit",
  "textbf",
  "textit",
  "textrm",
  "operatorname",
  "underline",
]);

/** Commands with no argument that draw nothing. */
const IGNORED = new Set([
  "left",
  "right",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "displaystyle",
  "textstyle",
  "limits",
]);

class Parser {
  private i = 0;
  readonly warnings: string[] = [];
  constructor(private readonly src: string) {}

  parseAll(): MathNode[] {
    const nodes = this.parseSeq(null);
    while (this.i < this.src.length) {
      // A stray "}" at top level: keep it visible rather than dropping everything after it.
      this.warnings.push(`unmatched "}" at ${this.i}`);
      this.i++;
      nodes.push(...this.parseSeq(null));
    }
    return merge(nodes);
  }

  /** Parses until `stop` (a closing char) or end of input. Does not consume `stop`. */
  private parseSeq(stop: "}" | "]" | null): MathNode[] {
    const out: MathNode[] = [];
    while (this.i < this.src.length) {
      const c = this.src[this.i]!;
      if (c === "}" || (stop === "]" && c === "]")) {
        if (stop === null && c === "]") {
          out.push({ k: "text", v: c });
          this.i++;
          continue;
        }
        return out;
      }
      if (c === "{") {
        this.i++;
        out.push({ k: "group", v: merge(this.parseSeq("}")) });
        this.expect("}");
      } else if (c === "\\") {
        out.push(...this.parseCommand());
      } else if (c === "^" || c === "_") {
        this.i++;
        const arg = this.parseArg();
        out.push(c === "^" ? { k: "sup", v: arg } : { k: "sub", v: arg });
      } else if (c === "$") {
        this.i++; // math-mode delimiters the model sometimes adds; meaningless here
      } else if (c === "&") {
        this.i++; // alignment marks from \begin{aligned}; drop
      } else {
        out.push({ k: "text", v: c });
        this.i++;
      }
    }
    if (stop !== null) this.warnings.push(`missing "${stop}"`);
    return out;
  }

  private expect(c: string): void {
    if (this.src[this.i] === c) this.i++;
    else this.warnings.push(`missing "${c}" at ${this.i}`);
  }

  private skipSpaces(): void {
    while (this.src[this.i] === " ") this.i++;
  }

  /** One argument: a {group}, a single command, or a single character. */
  private parseArg(): MathNode[] {
    this.skipSpaces();
    const c = this.src[this.i];
    if (c === undefined) {
      this.warnings.push("missing argument at end");
      return [];
    }
    if (c === "{") {
      this.i++;
      const v = merge(this.parseSeq("}"));
      this.expect("}");
      return v;
    }
    if (c === "\\") return this.parseCommand();
    this.i++;
    return [{ k: "text", v: c }];
  }

  private parseOptional(): MathNode[] | null {
    this.skipSpaces();
    if (this.src[this.i] !== "[") return null;
    this.i++;
    const v = merge(this.parseSeq("]"));
    this.expect("]");
    return v;
  }

  /** Raw text argument for \text{...}: braces nest, nothing inside is a command. */
  private parseRawText(): string {
    this.skipSpaces();
    if (this.src[this.i] !== "{") return "";
    this.i++;
    let depth = 1;
    let s = "";
    while (this.i < this.src.length) {
      const c = this.src[this.i]!;
      this.i++;
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) return s;
      s += c;
    }
    this.warnings.push('missing "}" in \\text');
    return s;
  }

  private readName(): string {
    this.i++; // the backslash
    const rest = this.src.slice(this.i);
    const word = /^[A-Za-z]+/.exec(rest);
    if (word) {
      this.i += word[0].length;
      return word[0];
    }
    const ch = rest[0] ?? "";
    this.i += ch.length;
    return ch;
  }

  private parseCommand(): MathNode[] {
    const name = this.readName();
    if (name === "\\") return [{ k: "br" }];
    if (name === "") {
      this.warnings.push("lone backslash at end");
      return [];
    }
    const sym = SYMBOLS[name];
    if (sym !== undefined) return sym ? [{ k: "text", v: sym }] : [];
    if (IGNORED.has(name)) {
      if (name === "left" || name === "right") {
        // \left( … \right): keep the delimiter, drop the sizing command. "\right." is invisible.
        this.skipSpaces();
        if (this.src[this.i] === ".") {
          this.i++;
          return [];
        }
        return this.src[this.i] === "\\" ? this.parseCommand() : this.parseArg();
      }
      return [];
    }
    switch (name) {
      case "frac":
      case "dfrac":
      case "tfrac": {
        const n = this.parseArg();
        const d = this.parseArg();
        return [{ k: "frac", n, d }];
      }
      case "cancel":
      case "bcancel":
      case "xcancel":
      case "sout":
        return [{ k: "cancel", v: this.parseArg(), to: null }];
      case "cancelto": {
        // \cancelto{new}{old}: the standard cancel-package order, new value first.
        const to = this.parseArg();
        const v = this.parseArg();
        return [{ k: "cancel", v, to }];
      }
      case "sqrt": {
        const index = this.parseOptional();
        return [{ k: "sqrt", v: this.parseArg(), index }];
      }
      case "boxed":
      case "fbox":
        return [{ k: "box", v: this.parseArg() }];
      case "overline":
      case "bar":
      case "overleftrightarrow":
      case "overrightarrow":
        return [{ k: "over", v: this.parseArg() }];
      case "text":
      case "mbox":
      case "textnormal":
        return [{ k: "text", v: this.parseRawText() }];
      case "begin":
      case "end":
        this.parseRawText(); // environment name: \begin{aligned} etc. Content parses normally.
        return [];
      default:
        if (PASS_THROUGH.has(name)) return [{ k: "group", v: this.parseArg() }];
        this.warnings.push(`unknown command \\${name}`);
        return [{ k: "text", v: name }];
    }
  }
}

/** Joins adjacent text nodes and unwraps single-level groups that add nothing. */
function merge(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const node of nodes) {
    const last = out[out.length - 1];
    if (node.k === "text" && last?.k === "text") {
      out[out.length - 1] = { k: "text", v: last.v + node.v };
    } else {
      out.push(node);
    }
  }
  return out;
}

export function parseMath(src: string): ParseResult {
  const p = new Parser(src.replace(/\s+/g, " ").trim());
  const nodes = p.parseAll();
  return { nodes, warnings: p.warnings };
}

/** True if any fraction appears, at any depth. The renderer gives those rows two ruled lines. */
export function hasFraction(nodes: readonly MathNode[]): boolean {
  return nodes.some((n) => {
    switch (n.k) {
      case "frac":
        return true;
      case "text":
      case "br":
        return false;
      case "cancel":
        return hasFraction(n.v) || (n.to !== null && hasFraction(n.to));
      case "sqrt":
        return hasFraction(n.v);
      default:
        return hasFraction(n.v);
    }
  });
}
