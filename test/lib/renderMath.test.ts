import { describe, expect, it } from "vitest";
import { renderMath, renderNote } from "../../src/lib/renderMath";
import { ANSWER_PROMPT, EXPLAIN_PROMPT } from "../../src/lib/prompt";

describe("renderMath", () => {
  it("writes a cancelled numerator's new value above it", () => {
    const { html } = renderMath("\\frac{\\cancelto{3}{12}}{25}");
    expect(html).toContain('<span class="x">12</span><span class="up">3</span>');
  });

  it("writes a cancelled denominator's new value below it", () => {
    const { html } = renderMath("\\frac{10}{\\cancelto{4}{16}}");
    expect(html).toContain('<span class="x">16</span><span class="dn">4</span>');
  });

  it("escapes model text so it cannot inject markup", () => {
    const { html } = renderMath('\\text{<img src=x onerror="alert(1)">}');
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("marks rows with fractions as tall", () => {
    expect(renderMath("\\frac{1}{2}").tall).toBe(true);
    expect(renderMath("x = 2").tall).toBe(false);
  });

  // The prompt teaches by example. If an example uses markup the renderer can't draw, the
  // model will copy it and every solution will show raw command names.
  it.each([
    ["answer", ANSWER_PROMPT, 5],
    ["explanation", EXPLAIN_PROMPT, 6],
  ])("can draw every example in the %s prompt without warnings", (_name, prompt, count) => {
    const examples = [...prompt.matchAll(/math "([^"]+)"/g)].map((m) => m[1]!);
    expect(examples.length).toBeGreaterThanOrEqual(count);
    for (const ex of examples) {
      expect(renderMath(ex).warnings, ex).toEqual([]);
    }
  });
});

describe("renderNote", () => {
  // The bug: a note with a subscript or a fraction showed its LaTeX, curly brackets and all.
  it("renders math in a margin note instead of showing LaTeX", () => {
    const html = renderNote("divide by 4; slope m_{2} = -\\frac{1}{2}");
    expect(html).not.toMatch(/[{}\\]/);
    expect(html).toContain('m<sub class="sb">2</sub>');
    expect(html).toContain('<span class="f">');
    expect(html).toContain("divide by 4; slope ");
  });

  it("keeps a bare & and $, which in a note are words, not LaTeX", () => {
    expect(renderNote("12 & 16 ÷ 4")).toBe("12 &amp; 16 ÷ 4");
    expect(renderNote("$5 each")).toBe("$5 each");
    expect(renderNote("already \\& escaped")).toBe("already &amp; escaped");
  });

  it("escapes note text", () => {
    expect(renderNote("<b>x</b>")).not.toContain("<b>");
  });
});
