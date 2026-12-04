import { describe, expect, it } from "vitest";
import { renderMath } from "../../src/lib/renderMath";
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
