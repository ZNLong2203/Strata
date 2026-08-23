import { describe, expect, it } from "vitest";
import { hasMath, renderMath, repairJsonLatex, typesetPlain } from "./math";

describe("math rendering", () => {
  it("renders a fraction as real markup, not as text", () => {
    const html = renderMath("Which equals $\\frac{2}{5} \\div \\frac{3}{4}$?");
    expect(html).toContain("katex");
    expect(html).toContain("frac");
    expect(html).not.toContain("\\frac");
  });

  it("escapes everything outside the delimiters", () => {
    // These strings come from a model, so the prose around the maths is untrusted too.
    expect(renderMath("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(renderMath("a $x^2$ <b>bold</b>")).toContain("&lt;b&gt;bold&lt;/b&gt;");
  });

  it("refuses commands that would emit markup", () => {
    // trust: false — \href and friends must not become links.
    const html = renderMath("$\\href{https://example.com}{click}$");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("example.com");
  });

  it("leaves a lone dollar sign alone", () => {
    expect(renderMath("it costs $5 and no more")).toBe("it costs $5 and no more");
    expect(hasMath("it costs $5 and no more")).toBe(false);
  });

  it("survives a malformed expression by showing the source", () => {
    const html = renderMath("broken $\\frac{1$ here");
    expect(html).toContain("here");
  });

  it("handles several expressions in one line", () => {
    const html = renderMath("$a^2$ plus $b^2$ equals $c^2$");
    expect(html.match(/class="katex"/g)?.length).toBe(3);
  });
});

describe("typesetting text that arrived plain", () => {
  it("turns a photographed fraction into one that renders", () => {
    // Exactly what the vision model transcribed, and what the Prove screen then showed raw.
    const out = typesetPlain("Simplify: (x^2 + 3x)/(x + 3)");
    expect(out).toContain("\\frac");
    expect(renderMath(out)).toContain("katex");
  });

  it("leaves the prose around it alone", () => {
    const out = typesetPlain("What is the reciprocal of 2(1)/(3)?");
    expect(out).toContain("What is the reciprocal of");
    expect(out).toContain("2\\frac{1}{3}");
    // An early version swallowed the sentence into the delimiters.
    expect(out.startsWith("$")).toBe(false);
  });

  it("does not convert something already typeset", () => {
    const already = "Simplify $\\frac{x^2}{y}$";
    expect(typesetPlain(already)).toBe(already);
  });

  it("leaves plain prose untouched", () => {
    expect(typesetPlain("Explain why the base case matters.")).toBe(
      "Explain why the base case matters.",
    );
  });

  it("does not nest delimiters when rules overlap", () => {
    // (5^8)/(5^2) once produced $\frac{$5^{8}$}{$5^{2}$}$.
    const out = typesetPlain("Which equals (5^8) / (5^2)?");
    expect(out).toContain("\\frac{5^8}{5^2}");
    expect(out.match(/\$/g)?.length).toBe(2);
    expect(renderMath(out)).not.toContain("katex-error");
  });
});

describe("unicode superscripts", () => {
  it("become real superscripts rather than passing through silently", () => {
    // KaTeX renders x² without error, so this never looked broken — it just never became a
    // superscript, which is the failure that survives review.
    const out = typesetPlain("Simplify (x² + 3x)/(x + 3)");
    expect(out).toContain("x^{2}");
    expect(out).not.toContain("²");
    expect(renderMath(out)).toContain("msupsub");
  });

  it("handles a superscript variable", () => {
    expect(typesetPlain("∫ x · eˣ dx")).toContain("e^{x}");
  });
});


describe("LaTeX that JSON ate", () => {
  // What JSON.parse actually hands back when a model writes a single backslash.
  const ate = (code: number, rest: string) => String.fromCharCode(code) + rest;

  it("restores the four commands JSON corrupts without complaining", () => {
    expect(repairJsonLatex("$" + ate(0x0c, "rac{3}{4}") + "$")).toBe("$\\frac{3}{4}$");
    expect(repairJsonLatex("$" + ate(0x08, "egin{cases}") + "$")).toBe("$\\begin{cases}$");
    expect(repairJsonLatex("$2 " + ate(0x09, "imes") + " 3$")).toBe("$2 \\times 3$");
    expect(repairJsonLatex("$a " + ate(0x0d, "ight)") + "$")).toBe("$a \\right)$");
  });

  it("leaves real newlines and tabs alone in code, where they belong", () => {
    const snippet = "def f(n):\n\tif n == 0:\n\t\treturn 0";
    expect(repairJsonLatex(snippet)).toBe(snippet);
  });

  it("walks nested objects and arrays, because probes hold both", () => {
    const probe = {
      prompt: "Which is $" + ate(0x0c, "rac{2}{5}") + "$?",
      choices: [{ text: "$" + ate(0x0c, "rac{1}{2}") + "$", id: "a" }],
    };
    expect(repairJsonLatex(probe)).toEqual({
      prompt: "Which is $\\frac{2}{5}$?",
      choices: [{ text: "$\\frac{1}{2}$", id: "a" }],
    });
  });

  it("is a no-op on content that was never damaged", () => {
    const clean = "Simplify $\\frac{x^2 + 3x}{x + 3}$ fully.";
    expect(repairJsonLatex(clean)).toBe(clean);
  });

  it("renders as real markup once repaired, which is the point", () => {
    const html = renderMath(repairJsonLatex("$" + ate(0x0c, "rac{3}{4}") + "$"));
    expect(html).toContain("katex");
    expect(html).not.toContain("rac{3}{4}");
  });
});
