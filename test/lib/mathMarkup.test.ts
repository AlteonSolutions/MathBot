import { describe, expect, it } from "vitest";
import { hasFraction, parseMath } from "../../src/lib/mathMarkup";

describe("parseMath", () => {
  it("parses a fraction product", () => {
    const { nodes, warnings } = parseMath("\\frac{12}{25} \\times \\frac{10}{16}");
    expect(warnings).toEqual([]);
    expect(nodes).toEqual([
      { k: "frac", n: [{ k: "text", v: "12" }], d: [{ k: "text", v: "25" }] },
      { k: "text", v: " × " },
      { k: "frac", n: [{ k: "text", v: "10" }], d: [{ k: "text", v: "16" }] },
    ]);
  });

  it("reads \\cancelto with the new value first", () => {
    const { nodes } = parseMath("\\cancelto{3}{12}");
    expect(nodes).toEqual([
      { k: "cancel", v: [{ k: "text", v: "12" }], to: [{ k: "text", v: "3" }] },
    ]);
  });

  it("handles exponents, roots with an index, and boxed answers", () => {
    const { nodes, warnings } = parseMath("\\boxed{x^{2} = \\sqrt[3]{27}}");
    expect(warnings).toEqual([]);
    expect(nodes).toEqual([
      {
        k: "box",
        v: [
          { k: "text", v: "x" },
          { k: "sup", v: [{ k: "text", v: "2" }] },
          { k: "text", v: " = " },
          { k: "sqrt", index: [{ k: "text", v: "3" }], v: [{ k: "text", v: "27" }] },
        ],
      },
    ]);
  });

  it("keeps \\text content literally, commands and all", () => {
    expect(parseMath("12\\,\\text{cm \\& more}").nodes).toEqual([
      { k: "text", v: "12 cm \\& more" },
    ]);
  });

  it("never drops text after a stray closing brace", () => {
    const { nodes, warnings } = parseMath("a } b");
    expect(warnings.length).toBe(1);
    expect(JSON.stringify(nodes)).toContain("b");
  });

  it("shows an unknown command's name instead of dropping it", () => {
    const { nodes, warnings } = parseMath("\\weird{x}");
    expect(warnings).toEqual(["unknown command \\weird"]);
    expect(JSON.stringify(nodes)).toContain("weird");
    expect(JSON.stringify(nodes)).toContain("x");
  });

  it("survives a missing closing brace", () => {
    const { nodes, warnings } = parseMath("\\frac{1}{2");
    expect(warnings.length).toBeGreaterThan(0);
    expect(nodes[0]).toMatchObject({ k: "frac" });
  });

  it("drops \\left and \\right but keeps the brackets", () => {
    expect(parseMath("\\left( x \\right)").nodes).toEqual([{ k: "text", v: "( x )" }]);
  });
});

describe("hasFraction", () => {
  it("finds a fraction nested in a box", () => {
    expect(hasFraction(parseMath("\\boxed{\\frac{3}{10}}").nodes)).toBe(true);
  });
  it("is false for a plain line", () => {
    expect(hasFraction(parseMath("2x + 3 = 11").nodes)).toBe(false);
  });
});
