import { describe, expect, it } from "vitest";
import { hasMath, renderMath } from "./math";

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
