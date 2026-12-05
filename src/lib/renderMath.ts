/*
 * Turns parsed math into HTML in the notebook style (fraction bars, red cancel strokes with the
 * new value written above a numerator or below a denominator, a red box round the answer).
 *
 * Kept as a pure string function rather than DOM building so the layout rules, which are the
 * part that can be quietly wrong, are testable without a browser. Every piece of model text goes
 * through `escapeHtml`: the model's output is untrusted and is about to become innerHTML.
 */
import { type MathNode, parseMath, hasFraction } from "./mathMarkup";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Where a node sits, so a cancel knows whether its new value goes above or below. */
type Place = "line" | "num" | "den";

function renderNodes(nodes: readonly MathNode[], place: Place): string {
  return nodes.map((n) => renderNode(n, place)).join("");
}

function renderNode(n: MathNode, place: Place): string {
  switch (n.k) {
    case "text":
      return escapeHtml(n.v);
    case "br":
      return '<span class="m-br"></span>';
    case "group":
      return renderNodes(n.v, place);
    case "frac":
      return (
        '<span class="f">' +
        `<span class="n">${renderNodes(n.n, "num")}</span>` +
        '<span class="b"></span>' +
        `<span class="n">${renderNodes(n.d, "den")}</span>` +
        "</span>"
      );
    case "cancel": {
      const struck = `<span class="x">${renderNodes(n.v, place)}</span>`;
      if (n.to === null) return `<span class="c">${struck}</span>`;
      // Teachers write the reduced value below a struck denominator and above everything else.
      const cls = place === "den" ? "dn" : "up";
      return `<span class="c">${struck}<span class="${cls}">${renderNodes(n.to, place)}</span></span>`;
    }
    case "sup":
      return `<sup class="sp">${renderNodes(n.v, "line")}</sup>`;
    case "sub":
      return `<sub class="sb">${renderNodes(n.v, "line")}</sub>`;
    case "sqrt": {
      const idx =
        n.index && n.index.length > 0
          ? `<span class="sq-i">${renderNodes(n.index, "line")}</span>`
          : "";
      return `<span class="sq">${idx}√<span class="sq-in">${renderNodes(n.v, place)}</span></span>`;
    }
    case "box":
      return `<span class="ans">${renderNodes(n.v, place)}</span>`;
    case "over":
      return `<span class="ov">${renderNodes(n.v, place)}</span>`;
  }
}

export interface RenderedMath {
  html: string;
  /** Needs two ruled lines of height rather than one. */
  tall: boolean;
  warnings: string[];
}

export function renderMath(src: string): RenderedMath {
  const { nodes, warnings } = parseMath(src);
  return { html: renderNodes(nodes, "line"), tall: hasFraction(nodes), warnings };
}

/**
 * Renders a red margin note. Notes are mostly words ("12 & 16 ÷ 4"), but the model sometimes
 * writes a little math in them ("slope m_{2} = -\frac{1}{2}"). They used to be printed as plain
 * text, and that math showed up as raw LaTeX with its curly brackets. A bare & or $ in a note is
 * a word or a price, not LaTeX alignment or math mode, so it is kept rather than dropped.
 */
export function renderNote(src: string): string {
  return renderMath(src.replace(/(^|[^\\])([&$])/g, "$1\\$2")).html;
}
