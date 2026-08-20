import { defineGraph, type Row } from "./define";

/**
 * Target: integration by parts.
 * Root planted for the canonical demo: `frac-is-division`, grade 6, five years buried.
 *
 * Every misconception below is one a real learner holds — they become the distractors
 * in generated probes, so which wrong answer a learner picks says *how* they are wrong.
 */
const rows: Row[] = [
  // ── Grade 4 ─────────────────────────────────────────────────────────────
  ["part-whole", "Part and whole", 4,
   "A quantity can be split into equal parts, and the parts recompose the whole.",
   [], [["bigger-denominator", "A bigger bottom number means a bigger amount"]]],

  ["whole-division", "Whole-number division", 4,
   "Division splits a quantity into equal groups, or asks how many groups fit.",
   ["part-whole"], [["always-smaller", "Dividing always makes a number smaller"]]],

  ["place-value", "Place value", 4,
   "A digit's position determines its value by powers of ten.",
   [], [["digits-independent", "Each digit is just its own separate number"]]],

  // ── Grade 5 ─────────────────────────────────────────────────────────────
  ["div-as-partition", "Division as sharing", 5,
   "a ÷ b asks: if a is shared equally among b, how much does each one get?",
   ["whole-division"], [["only-fits-evenly", "Division only works when it comes out even"]]],

  ["unit-fraction", "Unit fractions", 5,
   "1/n is one part when a whole is cut into n equal parts.",
   ["part-whole", "div-as-partition"], [["any-parts", "The parts don't have to be equal"]]],

  ["repeated-addition", "Multiplication as repeated addition", 5,
   "a × b is a added to itself b times — and equally, b added a times.",
   ["place-value"], [["mult-grows", "Multiplying always makes a number bigger"]]],

  ["decimal-place", "Decimals as place value", 5,
   "Digits after the point continue the same powers-of-ten pattern downward.",
   ["place-value"], [["longer-bigger", "A decimal with more digits is larger"]]],

  // ── Grade 6 ── the demo root lives here ─────────────────────────────────
  ["frac-is-division", "A fraction is a division", 6,
   "The fraction bar IS a division sign. 3/4 means 3 divided by 4, exactly.",
   ["div-as-partition", "unit-fraction"],
   [["three-pieces", "3/4 means three small pieces, not three divided by four"],
    ["bar-separates", "The bar just separates a top number from a bottom number"],
    ["only-below-one", "A fraction is always a piece of one thing, so it can't be bigger than 1"]]],

  ["frac-equivalence", "Equivalent fractions", 6,
   "Multiplying top and bottom by the same non-zero number leaves the value unchanged.",
   ["frac-is-division", "repeated-addition"],
   [["add-same", "You can add the same number to top and bottom instead"]]],

  ["reciprocal", "Reciprocals", 6,
   "The reciprocal of a is 1/a; a number times its reciprocal is 1.",
   ["frac-is-division"], [["negate", "The reciprocal of a is −a"]]],

  ["percent-fraction", "Percent as a fraction", 6,
   "n% is n/100, so percents are fractions and divisions too.",
   ["frac-is-division", "decimal-place"], [["percent-is-count", "A percent is a count, not a ratio"]]],

  ["integer-ops", "Negative numbers", 6,
   "Negatives extend the number line left of zero and obey consistent sign rules.",
   ["place-value"], [["minus-is-subtract", "A minus sign always means subtract"]]],

  // ── Grade 7 ─────────────────────────────────────────────────────────────
  ["frac-arithmetic", "Fraction arithmetic", 7,
   "Adding needs a common denominator; multiplying goes straight across; dividing multiplies by the reciprocal.",
   ["frac-equivalence", "reciprocal"],
   [["add-across", "Add the tops and add the bottoms"],
    ["divide-across", "Divide the tops and divide the bottoms"]]],

  ["ratio-rate", "Ratio and rate", 7,
   "A ratio compares two quantities; a rate is a ratio with different units.",
   ["frac-is-division", "div-as-partition"],
   [["ratio-is-difference", "A ratio tells you how much bigger one is than the other"]]],

  ["order-ops", "Order of operations", 7,
   "Operations bind in a fixed order, and grouping overrides it.",
   ["integer-ops", "repeated-addition"], [["left-to-right", "Just work left to right"]]],

  ["algebraic-expr", "Algebraic expressions", 7,
   "A letter stands for a number, and an expression is a computation waiting for one.",
   ["order-ops", "integer-ops"],
   [["letter-is-label", "The letter is a label for an object, like a for apple"],
    ["must-solve", "Every expression has to be solved down to a single number"]]],

  ["like-terms", "Combining like terms", 7,
   "Terms combine only when their variable parts are identical.",
   ["algebraic-expr"], [["combine-all", "You can add any two terms together"]]],

  // ── Grade 8 ─────────────────────────────────────────────────────────────
  ["distributive", "The distributive property", 8,
   "a(b + c) = ab + ac, and it runs in both directions.",
   ["like-terms", "repeated-addition"], [["distribute-one", "Only multiply the first term inside"]]],

  ["linear-equations", "Solving linear equations", 8,
   "The same operation on both sides preserves the solution set.",
   ["distributive", "like-terms", "frac-arithmetic"],
   [["move-and-flip", "Move a term across and flip its sign, without knowing why"]]],

  ["proportional", "Proportional reasoning", 8,
   "Two quantities are proportional when their ratio is constant.",
   ["ratio-rate", "frac-arithmetic"], [["additive", "If one goes up by 3, the other goes up by 3"]]],

  ["exponent-rules", "Exponent rules", 8,
   "Exponents add when multiplying like bases and subtract when dividing.",
   ["repeated-addition", "integer-ops"], [["multiply-exponents", "Multiply the exponents when multiplying bases"]]],

  ["negative-exponents", "Negative exponents", 8,
   "a⁻ⁿ is 1/aⁿ — a negative exponent is a reciprocal, not a negative number.",
   ["exponent-rules", "reciprocal", "frac-is-division"],
   [["makes-negative", "A negative exponent makes the answer negative"]]],

  ["slope-ratio", "Slope as a ratio", 8,
   "Slope is rise over run — a division, and therefore a rate of change.",
   ["ratio-rate", "frac-is-division", "proportional"],
   [["slope-is-steep", "Slope is just how steep the line looks"]]],

  // ── Grade 9 ─────────────────────────────────────────────────────────────
  ["function-notation", "Function notation", 9,
   "f(x) names an output for an input; the parentheses are not multiplication.",
   ["algebraic-expr", "linear-equations"],
   [["f-times-x", "f(x) means f multiplied by x"],
    ["f-is-value", "f is a number, not a rule"]]],

  ["graph-of-function", "Graphs of functions", 9,
   "A graph plots every input against its output.",
   ["function-notation", "slope-ratio"], [["graph-is-picture", "The graph is a picture of the situation, not of the numbers"]]],

  ["factoring", "Factoring quadratics", 9,
   "Factoring rewrites a sum as a product, which exposes the roots.",
   ["distributive", "like-terms"], [["factor-terms", "You can factor a sum term by term"]]],

  ["domain", "Domain restrictions", 9,
   "An input is excluded when it would require dividing by zero.",
   ["function-notation", "frac-is-division"], [["zero-is-fine", "Dividing by zero gives zero"]]],

  ["simplify-rational", "Simplifying rational expressions", 9,
   "Common factors cancel; common terms do not.",
   ["factoring", "frac-arithmetic", "frac-is-division"],
   [["cancel-terms", "You can cancel anything that appears on the top and the bottom"]]],

  // ── Grade 10 ────────────────────────────────────────────────────────────
  ["rational-function", "Rational functions", 10,
   "A rational function is one polynomial divided by another, with the division real.",
   ["simplify-rational", "domain", "graph-of-function"],
   [["separate-graphs", "Top and bottom can be graphed separately and added"]]],

  ["composition", "Function composition", 10,
   "f(g(x)) feeds the output of g into f; order matters.",
   ["function-notation"],
   [["multiply-functions", "f(g(x)) means f times g times x"],
    ["order-free", "f(g(x)) is the same as g(f(x))"]]],

  ["inverse-function", "Inverse functions", 10,
   "An inverse undoes a function; it exists only when the mapping is one-to-one.",
   ["composition", "reciprocal"],
   [["inverse-is-reciprocal", "The inverse of f is 1/f"]]],

  ["exponential", "Exponential functions", 10,
   "In aˣ the variable sits in the exponent, so growth is multiplicative.",
   ["exponent-rules", "negative-exponents", "graph-of-function"],
   [["exp-is-power", "aˣ and xᵃ behave the same way"]]],

  ["log-function", "Logarithms", 10,
   "A logarithm is the inverse of an exponential: it returns the exponent.",
   ["exponential", "inverse-function"], [["log-is-divide", "log(ab) is log(a) divided by log(b)"]]],

  // ── Grade 11 ────────────────────────────────────────────────────────────
  ["limit-concept", "Limits", 11,
   "A limit is the value a function approaches, which need not be a value it takes.",
   ["rational-function", "domain"],
   [["limit-is-plug-in", "A limit is just substituting the number in"]]],

  ["derivative-rate", "The derivative as a rate", 11,
   "The derivative is the instantaneous rate of change — a ratio in the limit.",
   ["limit-concept", "slope-ratio", "frac-is-division"],
   [["derivative-is-slope-of-picture", "The derivative is how steep the curve looks"]]],

  ["power-rule", "The power rule", 11,
   "d/dx xⁿ = n·xⁿ⁻¹.",
   ["derivative-rate", "exponent-rules", "negative-exponents"],
   [["drop-exponent", "Just remove the exponent"]]],

  ["product-rule", "The product rule", 11,
   "d/dx (uv) = u′v + uv′ — the derivative of a product is not the product of derivatives.",
   ["derivative-rate", "distributive"],
   [["product-of-derivatives", "d/dx(uv) = u′v′"]]],

  ["quotient-rule", "The quotient rule", 11,
   "d/dx (u/v) = (u′v − uv′)/v², which follows from the product rule and reciprocals.",
   ["product-rule", "rational-function", "frac-is-division", "simplify-rational"],
   [["quotient-of-derivatives", "d/dx(u/v) = u′/v′"],
    ["order-free-numerator", "The order of the numerator terms doesn't matter"]]],

  ["chain-rule", "The chain rule", 11,
   "d/dx f(g(x)) = f′(g(x))·g′(x).",
   ["composition", "derivative-rate"], [["forget-inner", "Differentiate the outside and stop"]]],

  ["exp-derivative", "Derivative of eˣ", 11,
   "eˣ is its own derivative, which is what makes e the natural base.",
   ["exponential", "power-rule", "log-function"],
   [["power-rule-on-exp", "Apply the power rule to eˣ"]]],

  ["antiderivative", "Antiderivatives", 11,
   "Integration reverses differentiation, up to a constant.",
   ["power-rule", "exp-derivative"], [["forget-constant", "The constant of integration is optional"]]],

  // ── Grade 12 — the target ───────────────────────────────────────────────
  ["integration-by-parts", "Integration by parts", 12,
   "∫u dv = uv − ∫v du — the product rule, run backwards.",
   ["antiderivative", "product-rule", "quotient-rule", "chain-rule", "exp-derivative"],
   [["integrate-separately", "Integrate each factor on its own and multiply"],
    ["pick-any-u", "It doesn't matter which factor you call u"]]],
];

export const mathCalculusGraph = defineGraph("math", "integration-by-parts", rows);
