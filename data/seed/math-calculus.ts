import { defineGraph, type Row } from "./define";

/**
 * Target: integration by parts.
 * Root planted for the canonical demo: `frac-is-division`, grade 6, six years buried.
 *
 * Every misconception here is one a real learner holds. They become the distractors in
 * generated probes, so which wrong answer a learner picks says *how* they are wrong —
 * and the repair lesson is written against that, not against "you got it wrong".
 *
 * `fragility` is how often this concept turns out to be the real gap underneath a later
 * failure, 1–5. It weights the prior before any question is asked. Authored deliberately:
 * an earlier version inferred it from misconception count, which measured how thoroughly
 * each row had been written rather than anything about learners.
 */
const rows: Row[] = [

  // ── Grade 4 ───────────────────────────────────────────────────────
  ["part-whole", "Part and whole", 4, 3,
   "A quantity can be split into equal parts, and the parts recompose the whole.",
   [],
   [
    ["bigger-denominator", "A bigger bottom number means a bigger amount"],
    ["denominator-is-leftovers", "The top number is the shaded parts and the bottom number is the unshaded parts"],
    ["ignoring-equal-parts", "If a shape is cut into four pieces then any one of those pieces is exactly one fourth of the shape even if they are different sizes"],
   ]],
  ["whole-division", "Whole-number division", 4, 3,
   "Division splits a quantity into equal groups, or asks how many groups fit.",
   ["part-whole"],
   [
    ["always-smaller", "Dividing always makes a number smaller"],
    ["larger-by-smaller", "You always divide the larger number by the smaller number because you cannot divide a small number by a big one."],
    ["remainder-is-decimal", "The remainder just becomes the decimal part of the answer, so 13 divided by 5 is 2.3."],
   ]],
  ["place-value", "Place value", 4, 4,
   "A digit's position determines its value by powers of ten.",
   [],
   [
    ["digits-independent", "Each digit is just its own separate number."],
    ["longer-is-larger", "A number with more digits is always bigger than a number with fewer digits."],
    ["multiply-adds-zero", "Multiplying by ten just means putting a zero at the end of the number."],
   ]],

  // ── Grade 5 ───────────────────────────────────────────────────────
  ["div-as-partition", "Division as sharing", 5, 5,
   "a ÷ b asks: if a is shared equally among b, how much does each one get?",
   ["whole-division"],
   [
    ["only-fits-evenly", "Division only works when it comes out even"],
    ["always-divide-larger-by-smaller", "You have to divide the bigger number by the smaller one because you cannot share a small amount with a lot of people."],
    ["remainder-is-ignored", "Any amount that doesn't divide perfectly is just left over and doesn't become part of the actual answer."],
   ]],
  ["unit-fraction", "Unit fractions", 5, 3,
   "1/n is one part when a whole is cut into n equal parts.",
   ["part-whole", "div-as-partition"],
   [
    ["any-parts", "The parts don't have to be equal"],
    ["bigger-denominator-bigger-fraction", "One fifth is bigger than one fourth because five is bigger than four."],
    ["denominator-is-unshaded", "The bottom number is how many empty pieces there are, so one shaded piece and three empty pieces is one third."],
   ]],
  ["repeated-addition", "Multiplication as repeated addition", 5, 5,
   "a × b is a added to itself b times — and equally, b added a times.",
   ["place-value"],
   [
    ["mult-grows", "Multiplying always makes a number bigger"],
    ["times-means-additions", "Multiplying by a number means doing that many plus signs, so 5 times 2 is 5 plus 5 plus 5."],
    ["fraction-unrepeatable", "You cannot multiply by a fraction because you cannot add a number to itself a fraction of a time."],
   ]],
  ["decimal-place", "Decimals as place value", 5, 3,
   "Digits after the point continue the same powers-of-ten pattern downward.",
   ["place-value"],
   [
    ["longer-bigger", "A decimal with more digits is larger"],
    ["shorter-bigger", "A decimal is larger if it has fewer digits because it represents bigger pieces"],
    ["two-independent-numbers", "The decimal point just separates two regular whole numbers that happen to be next to each other"],
   ]],

  // ── Grade 6 ───────────────────────────────────────────────────────
  ["frac-is-division", "A fraction is a division", 6, 5,
   "The fraction bar IS a division sign. 3/4 means 3 divided by 4, exactly.",
   ["div-as-partition", "unit-fraction"],
   [
    ["three-pieces", "3/4 means three small pieces, not three divided by four"],
    ["bar-separates", "The bar just separates a top number from a bottom number"],
    ["only-below-one", "A fraction is always a piece of one thing, so it can't be bigger than 1"],
   ]],
  ["frac-equivalence", "Equivalent fractions", 6, 4,
   "Multiplying top and bottom by the same non-zero number leaves the value unchanged.",
   ["frac-is-division", "repeated-addition"],
   [
    ["add-same", "You can add the same number to top and bottom instead"],
    ["multiply-top-only", "You only multiply the top number because the bottom number just tells you the size of the pieces"],
    ["bigger-numbers-bigger-value", "If you multiply the top and bottom by two, the new fraction is actually twice as big as the old one"],
   ]],
  ["reciprocal", "Reciprocals", 6, 3,
   "The reciprocal of a is 1/a; a number times its reciprocal is 1.",
   ["frac-is-division"],
   [
    ["negate", "The reciprocal of a is −a"],
    ["negative-reciprocal", "To find the reciprocal, you flip the fraction and also change its sign to the opposite."],
    ["flip-fraction-only", "To get the reciprocal of a mixed number, you leave the whole number alone and just flip the fraction."],
   ]],
  ["percent-fraction", "Percent as a fraction", 6, 2,
   "n% is n/100, so percents are fractions and divisions too.",
   ["frac-is-division", "decimal-place"],
   [
    ["percent-is-count", "A percent is a count, not a ratio"],
    ["numerator-is-percent", "You can turn any fraction into a percent by just putting a percent sign after the top number."],
    ["percent-over-total", "To write a percent as a fraction, you put the percent number over the total number of items in the problem instead of one hundred."],
   ]],
  ["integer-ops", "Negative numbers", 6, 2,
   "Negatives extend the number line left of zero and obey consistent sign rules.",
   ["place-value"],
   [
    ["minus-is-subtract", "A minus sign always means subtract"],
    ["larger-digit-larger-value", "Negative ten is bigger than negative two because ten is bigger than two."],
    ["two-negatives-always-positive", "If you add or subtract two negative numbers, the answer is positive because two negatives make a positive."],
   ]],

  // ── Grade 7 ───────────────────────────────────────────────────────
  ["frac-arithmetic", "Fraction arithmetic", 7, 3,
   "Adding needs a common denominator; multiplying goes straight across; dividing multiplies by the reciprocal.",
   ["frac-equivalence", "reciprocal"],
   [
    ["add-across", "Add the tops and add the bottoms"],
    ["divide-across", "Divide the tops and divide the bottoms"],
    ["flip-first-to-divide", "To divide fractions, you flip the first fraction and multiply."],
   ]],
  ["ratio-rate", "Ratio and rate", 7, 4,
   "A ratio compares two quantities; a rate is a ratio with different units.",
   ["frac-is-division", "div-as-partition"],
   [
    ["ratio-is-difference", "A ratio tells you how much bigger one is than the other"],
    ["ratio-is-part-whole", "If the ratio of cats to dogs is 2 to 3, that means two-thirds of the animals are cats."],
    ["order-is-irrelevant", "A ratio of 3 to 2 is the exact same thing as a ratio of 2 to 3 because it compares the same two numbers."],
   ]],
  ["order-ops", "Order of operations", 7, 3,
   "Operations bind in a fixed order, and grouping overrides it.",
   ["integer-ops", "repeated-addition"],
   [
    ["left-to-right", "Just work left to right"],
    ["addition-before-subtraction", "You always do addition before subtraction because A comes before S in PEMDAS"],
    ["coefficient-before-exponent", "Multiply the number outside the parentheses by the number inside before applying the exponent"],
   ]],
  ["algebraic-expr", "Algebraic expressions", 7, 4,
   "A letter stands for a number, and an expression is a computation waiting for one.",
   ["order-ops", "integer-ops"],
   [
    ["letter-is-label", "The letter is a label for an object, like a for apple"],
    ["must-solve", "Every expression has to be solved down to a single number"],
    ["different-letters-different-values", "Because they are different letters, they must stand for completely different numbers."],
   ]],
  ["like-terms", "Combining like terms", 7, 2,
   "Terms combine only when their variable parts are identical.",
   ["algebraic-expr"],
   [
    ["combine-all", "You can add any two terms together"],
    ["ignore-exponents", "As long as the letters match, you can combine the terms even if their exponents are different."],
    ["add-exponents", "When combining like terms, you add the numbers in front and you also add their exponents together."],
   ]],

  // ── Grade 8 ───────────────────────────────────────────────────────
  ["distributive", "The distributive property", 8, 4,
   "a(b + c) = ab + ac, and it runs in both directions.",
   ["like-terms", "repeated-addition"],
   [
    ["distribute-one", "Only multiply the first term inside"],
    ["distribute-over-products", "If the terms inside the parentheses are being multiplied together instead of added, I still have to multiply the outside number by each of them."],
    ["negative-first-term-only", "When distributing a negative number, I attach the negative sign to the first term but just copy down whatever sign was already there for the second term."],
   ]],
  ["linear-equations", "Solving linear equations", 8, 3,
   "The same operation on both sides preserves the solution set.",
   ["distributive", "like-terms", "frac-arithmetic"],
   [
    ["move-and-flip", "Move a term across and flip its sign, without knowing why"],
    ["divide-partial-side", "When I divide to get x by itself, I only need to divide the x term and the number on the other side of the equals sign, leaving the other terms alone."],
    ["add-negative-coefficient", "To get rid of a negative number attached to x, you have to add it to the other side because you always use the opposite sign to move things."],
   ]],
  ["proportional", "Proportional reasoning", 8, 4,
   "Two quantities are proportional when their ratio is constant.",
   ["ratio-rate", "frac-arithmetic"],
   [
    ["additive", "If one goes up by 3, the other goes up by 3"],
    ["any-straight-line", "Any relationship that makes a straight line on a graph is proportional."],
    ["simultaneous-increase", "As long as both amounts are getting bigger at the same time, they are proportional."],
   ]],
  ["exponent-rules", "Exponent rules", 8, 3,
   "Exponents add when multiplying like bases and subtract when dividing.",
   ["repeated-addition", "integer-ops"],
   [
    ["multiply-exponents", "Multiply the exponents when multiplying bases"],
    ["multiply-bases-add-exponents", "You multiply the bases together and add the exponents."],
    ["divide-exponents", "When dividing expressions you divide the top exponent by the bottom exponent."],
   ]],
  ["negative-exponents", "Negative exponents", 8, 3,
   "a⁻ⁿ is 1/aⁿ — a negative exponent is a reciprocal, not a negative number.",
   ["exponent-rules", "reciprocal", "frac-is-division"],
   [
    ["makes-negative", "A negative exponent makes the answer negative"],
    ["keeps-negative-in-denominator", "When you put the number under one to make a fraction, the exponent stays negative on the bottom."],
    ["moves-negative-to-base", "A negative exponent just means you make the base negative and the exponent positive."],
   ]],
  ["slope-ratio", "Slope as a ratio", 8, 4,
   "Slope is rise over run — a division, and therefore a rate of change.",
   ["ratio-rate", "frac-is-division", "proportional"],
   [
    ["slope-is-steep", "Slope is just how steep the line looks"],
    ["run-over-rise", "Slope is how far you move across divided by how far you move up."],
    ["point-is-slope", "To find the slope, you just divide the y-coordinate by the x-coordinate of any point on the line."],
   ]],

  // ── Grade 9 ───────────────────────────────────────────────────────
  ["function-notation", "Function notation", 9, 5,
   "f(x) names an output for an input; the parentheses are not multiplication.",
   ["algebraic-expr", "linear-equations"],
   [
    ["f-times-x", "f(x) means f multiplied by x"],
    ["f-is-value", "f is a number, not a rule"],
    ["output-as-input", "When a problem says f(x) = 5, it means I should plug 5 into the equation in place of x."],
   ]],
  ["graph-of-function", "Graphs of functions", 9, 5,
   "A graph plots every input against its output.",
   ["function-notation", "slope-ratio"],
   [
    ["graph-is-picture", "The graph is a picture of the situation, not of the numbers"],
    ["line-is-just-connection", "The graph only has real values at the whole numbers I plotted, and the line between them is just there to connect the dots."],
    ["axes-are-interchangeable", "It does not matter which axis is the input and which is the output as long as I pair the numbers correctly."],
   ]],
  ["factoring", "Factoring quadratics", 9, 3,
   "Factoring rewrites a sum as a product, which exposes the roots.",
   ["distributive", "like-terms"],
   [
    ["factor-terms", "You can factor a sum term by term."],
    ["factors-are-roots", "The numbers you see inside the factored brackets are the actual roots of the equation."],
    ["zero-product-generalization", "If your factored equation equals a number, you just set each factor equal to that number to get the answers."],
   ]],
  ["domain", "Domain restrictions", 9, 3,
   "An input is excluded when it would require dividing by zero.",
   ["function-notation", "frac-is-division"],
   [
    ["zero-is-fine", "Dividing by zero gives zero"],
    ["variable-cannot-be-zero", "The domain restriction means the variable x itself can never be zero."],
    ["numerator-restricts-domain", "To find the restricted values you set the top of the fraction to zero."],
   ]],
  ["simplify-rational", "Simplifying rational expressions", 9, 5,
   "Common factors cancel; common terms do not.",
   ["factoring", "frac-arithmetic", "frac-is-division"],
   [
    ["cancel-terms", "You can cancel anything that appears on the top and the bottom"],
    ["cancel-one-term", "You only need to divide the denominator into one of the terms on the top to simplify the fraction."],
    ["cancel-makes-zero", "When everything cancels out of the top or bottom of a fraction, it leaves a zero behind."],
   ]],

  // ── Grade 10 ──────────────────────────────────────────────────────
  ["rational-function", "Rational functions", 10, 2,
   "A rational function is one polynomial divided by another, with the division real.",
   ["simplify-rational", "domain", "graph-of-function"],
   [
    ["separate-graphs", "Top and bottom can be graphed separately and added"],
    ["vertical-asymptote-at-all-zeros", "Any value that makes the denominator zero is automatically a vertical asymptote, even if it makes the numerator zero too."],
    ["uncrossable-horizontal-asymptote", "A horizontal asymptote is a strict boundary line that the graph can approach but never actually cross."],
   ]],
  ["composition", "Function composition", 10, 3,
   "f(g(x)) feeds the output of g into f; order matters.",
   ["function-notation"],
   [
    ["multiply-functions", "f(g(x)) means f times g times x"],
    ["order-free", "f(g(x)) is the same as g(f(x))"],
    ["distribute-function", "When putting g(x) into f, I can apply f to each term of g(x) separately, so f(x+2) becomes f(x) + f(2)."],
   ]],
  ["inverse-function", "Inverse functions", 10, 3,
   "An inverse undoes a function; it exists only when the mapping is one-to-one.",
   ["composition", "reciprocal"],
   [
    ["inverse-is-reciprocal", "The inverse of f is 1/f"],
    ["inverse-operations-same-order", "To find the inverse you just change every operation to its opposite in the same order, so 2x plus 3 becomes x divided by 2 minus 3."],
    ["inverse-is-opposite", "The inverse of a function means you just put a negative sign in front of the whole equation."],
   ]],
  ["exponential", "Exponential functions", 10, 2,
   "In aˣ the variable sits in the exponent, so growth is multiplicative.",
   ["exponent-rules", "negative-exponents", "graph-of-function"],
   [
    ["exp-is-power", "aˣ and xᵃ behave the same way"],
    ["constant-additive-growth", "To get the next value in an exponential function like 3ˣ, you just add 3 to the previous answer."],
    ["negative-exponent-negative-value", "If you plug a negative number into the exponent, the resulting value of the function will be negative."],
   ]],
  ["log-function", "Logarithms", 10, 2,
   "A logarithm is the inverse of an exponential: it returns the exponent.",
   ["exponential", "inverse-function"],
   [
    ["log-is-divide", "log(ab) is log(a) divided by log(b)"],
    ["log-distributes", "You can distribute a logarithm across addition, so log of x plus y is log x plus log y."],
    ["log-cancels", "In a fraction like log x over log y, you can just cross out the logs and get x over y."],
   ]],

  // ── Grade 11 ──────────────────────────────────────────────────────
  ["limit-concept", "Limits", 11, 2,
   "A limit is the value a function approaches, which need not be a value it takes.",
   ["rational-function", "domain"],
   [
    ["limit-is-plug-in", "A limit is just substituting the number in"],
    ["undefined-means-no-limit", "If the function does not exist at a point, then the limit there cannot exist either."],
    ["limit-never-reached", "A function can get closer and closer to its limit, but it can never actually reach or equal that value."],
   ]],
  ["derivative-rate", "The derivative as a rate", 11, 2,
   "The derivative is the instantaneous rate of change — a ratio in the limit.",
   ["limit-concept", "slope-ratio", "frac-is-division"],
   [
    ["derivative-is-slope-of-picture", "The derivative is how steep the curve looks"],
    ["derivative-is-y-over-x", "The instantaneous rate of change at a point is just its y-value divided by its x-value"],
    ["positive-value-means-positive-rate", "If the function's value is positive, then its rate of change must also be positive"],
   ]],
  ["power-rule", "The power rule", 11, 1,
   "d/dx xⁿ = n·xⁿ⁻¹.",
   ["derivative-rate", "exponent-rules", "negative-exponents"],
   [
    ["drop-exponent", "Just remove the exponent."],
    ["apply-to-exponential", "You can differentiate a constant raised to a variable by bringing the variable down and subtracting one."],
    ["subtract-magnitude", "When subtracting one from a negative exponent, the number gets closer to zero, so negative two becomes negative one."],
   ]],
  ["product-rule", "The product rule", 11, 1,
   "d/dx (uv) = u′v + uv′ — the derivative of a product is not the product of derivatives.",
   ["derivative-rate", "distributive"],
   [
    ["product-of-derivatives", "d/dx(uv) = u'v'"],
    ["quotient-rule-minus", "The formula uses subtraction just like the quotient rule, so d/dx(uv) = u'v - uv'."],
    ["constant-multiplier-confusion", "The second function just tags along like a constant coefficient, so d/dx(uv) = u'v."],
   ]],
  ["quotient-rule", "The quotient rule", 11, 1,
   "d/dx (u/v) = (u′v − uv′)/v², which follows from the product rule and reciprocals.",
   ["product-rule", "rational-function", "frac-is-division", "simplify-rational"],
   [
    ["quotient-of-derivatives", "d/dx(u/v) = u′/v′"],
    ["order-free-numerator", "The order of the numerator terms doesn't matter"],
    ["unchanged-denominator", "The denominator stays the exact same when you take the derivative of a fraction."],
   ]],
  ["chain-rule", "The chain rule", 11, 1,
   "d/dx f(g(x)) = f′(g(x))·g′(x).",
   ["composition", "derivative-rate"],
   [
    ["forget-inner", "Differentiate the outside and stop"],
    ["multiply-derivatives-of-x", "You find the derivative of both functions separately in terms of x and then multiply them together."],
    ["plug-in-derivative", "You take the derivative of the outer function and plug the derivative of the inner function inside it."],
   ]],
  ["exp-derivative", "Derivative of eˣ", 11, 1,
   "eˣ is its own derivative, which is what makes e the natural base.",
   ["exponential", "power-rule", "log-function"],
   [
    ["power-rule-on-exp", "Apply the power rule to eˣ"],
    ["constant-base-zero", "Since e is just a constant number, e to the power of x is also treated as a constant making its derivative zero."],
    ["inverse-log-confusion", "Because e to the x is the inverse of the natural log, its derivative must be 1 over x."],
   ]],
  ["antiderivative", "Antiderivatives", 11, 2,
   "Integration reverses differentiation, up to a constant.",
   ["power-rule", "exp-derivative"],
   [
    ["forget-constant", "The constant of integration is optional"],
    ["integral-of-product", "To integrate two things multiplied together, you just integrate each one and multiply them."],
    ["divide-by-derivative", "To integrate a composite function, you find the antiderivative of the outside and divide by the derivative of the inside."],
   ]],

  // ── Grade 12 ──────────────────────────────────────────────────────
  ["integration-by-parts", "Integration by parts", 12, 1,
   "∫u dv = uv − ∫v du — the product rule, run backwards.",
   ["antiderivative", "product-rule", "quotient-rule", "chain-rule", "exp-derivative"],
   [
    ["integrate-separately", "Integrate each factor on its own and multiply."],
    ["pick-any-u", "It doesn't matter which factor you call u."],
    ["du-is-just-dx", "The du at the end of the formula is just a dx symbol, so you only need to integrate v and can ignore the derivative of u."],
   ]],
];

export const mathCalculusGraph = defineGraph("math", "integration-by-parts", rows);
