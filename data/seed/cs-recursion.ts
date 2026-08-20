import { defineGraph, type Row } from "./define";

/**
 * Target: recursion.
 * Root planted for the demo: `name-binding` — "a variable is a box you put values in".
 *
 * Grades rather than weeks, because the story is the same one: a model of variables
 * absorbed in a first programming class keeps working through loops and conditionals, and
 * only falls apart years later at the point where two calls of the same function need
 * separate copies of the same name.
 *
 * Misconceptions here are the ones that appear in the computing-education literature and
 * in every intro course: the box model, the belief that a recursive call resumes rather
 * than restarts, and the idea that a function "goes and does something" rather than
 * evaluating to a value.
 */

const rows: Row[] = [

  // ── Grade 6 ───────────────────────────────────────────────────────
  ["sequence", "Statements run in order", 6, 1,
   "A program executes one statement at a time, top to bottom, unless told otherwise.",
   [],
   [
    ["all-at-once", "The whole program happens at once, like a spreadsheet"],
    ["continuous-evaluation", "Once I set a rule like y = x + 1, y will automatically change whenever x changes later on down the page."],
    ["print-triggers-math", "The computer skips over math until a print statement at the bottom forces it to go back and figure out the answer."],
   ]],
  ["values-have-types", "Values have types", 6, 3,
   "Every value is of some type, and the type determines what can be done with it.",
   [],
   [
    ["text-is-numbers", "\"5\" and 5 are the same thing to the computer"],
    ["list-is-its-element", "A list that holds just one number is exactly the same thing as the number itself."],
    ["operators-only-for-numbers", "Symbols like the plus sign only do math, so you can never use them on text."],
   ]],

  // ── Grade 7 ───────────────────────────────────────────────────────
  ["name-binding", "A variable is a name, not a box", 7, 5,
   "A variable is a name bound to a value. Assignment rebinds the name; it does not fill a container.",
   ["sequence", "values-have-types"],
   [
    ["box-model", "A variable is a box, and assigning puts a value inside the box."],
    ["name-holds-expression", "x = y + 1 stores the formula, so x updates when y changes."],
    ["one-name-one-value-forever", "Once a name has a value it always refers to that same thing."],
   ]],
  ["assignment-direction", "Assignment has a direction", 7, 1,
   "x = 5 binds the name on the left to the value on the right, never the reverse.",
   ["name-binding"],
   [
    ["equals-is-symmetric", "x = 5 and 5 = x mean the same thing, like in algebra."],
    ["assignment-is-left-to-right", "The statement x = y copies the value of x into y because we read from left to right."],
    ["assignment-solves-equation", "You can put a math expression like x + 1 on the left side and the computer will solve for x."],
   ]],
  ["expression-evaluation", "Expressions evaluate first", 7, 4,
   "An expression is reduced to a single value before that value is used.",
   ["values-have-types", "sequence"],
   [
    ["left-to-right-always", "The computer just reads left to right and does things as it goes"],
    ["variable-stores-formula", "When you assign a calculation to a variable it stores the formula itself so the value will update if the pieces change later"],
    ["expressions-must-be-isolated", "You cannot put a calculation directly inside another command because it has to be solved and saved to a variable first"],
   ]],

  // ── Grade 8 ───────────────────────────────────────────────────────
  ["equality-vs-assignment", "= is not ==", 8, 2,
   "One binds a name; the other asks a question and produces true or false.",
   ["assignment-direction", "expression-evaluation"],
   [
    ["both-compare", "Both of them check whether two things are equal"],
    ["both-assign", "Both of them change the variable on the left to store the value on the right."],
    ["algebraic-equation", "The double equals sign creates a math equation that tells the computer to solve for the missing variable."],
   ]],
  ["mutation-vs-rebinding", "Changing a thing is not renaming it", 8, 5,
   "Mutating an object changes what every name bound to it sees; rebinding a name changes only that name.",
   ["name-binding"],
   [
    ["copy-on-assign", "b = a always makes an independent copy"],
    ["assignment-links-names", "Setting b equal to a means b will automatically update to match whatever new value is later assigned to a"],
    ["rebind-overwrites-shared", "If two variables share a list, assigning one variable to a completely new list overwrites the shared data for both"],
   ]],
  ["boolean-logic", "Boolean expressions", 8, 3,
   "Comparisons produce true or false, and those values combine with and, or and not.",
   ["equality-vs-assignment"],
   [
    ["chained-comparison", "a < b < c works the way it does in maths"],
    ["english-or-translation", "To check if x is 5 or 6, I can just write x == 5 or 6."],
    ["exclusive-or-confusion", "If both sides of an OR statement are true, the whole expression becomes false."],
   ]],

  // ── Grade 9 ───────────────────────────────────────────────────────
  ["conditionals", "Conditionals choose a branch", 9, 2,
   "Exactly one branch of an if/else runs, chosen by a boolean value.",
   ["boolean-logic"],
   [
    ["both-branches", "Both branches run and the wrong one is discarded"],
    ["multiple-true-branches", "If more than one condition is true in an if-else chain, the computer runs every branch that is true."],
    ["continuous-evaluation", "If the condition becomes false while the if block is executing, it immediately jumps over to the else block."],
   ]],
  ["loops", "Loops repeat a block", 9, 2,
   "A loop runs its body repeatedly while a condition holds.",
   ["conditionals", "expression-evaluation"],
   [
    ["condition-checked-continuously", "The loop stops the instant the condition becomes false, mid-body"],
    ["always-runs-once", "The loop will always run its block of code at least once before it bothers checking the condition."],
    ["condition-auto-updates", "The loop automatically changes the variables in its condition every time it restarts so that it doesn't run forever."],
   ]],
  ["lists-indexing", "Lists and indices", 9, 2,
   "A list holds ordered values, reached by position.",
   ["values-have-types", "loops"],
   [
    ["index-is-value", "list[3] means the value 3 in the list"],
    ["one-based-indexing", "The first item in the list is located at index 1."],
    ["index-is-persistent-id", "If you remove an item from the beginning of a list, the remaining items keep their original index numbers."],
   ]],
  ["accumulator", "Accumulating a result", 9, 4,
   "A name updated inside a loop carries a partial result between iterations.",
   ["loops", "name-binding"],
   [
    ["reset-each-pass", "The accumulator starts fresh on every iteration"],
    ["delayed-update", "The variable only actually updates its value after the entire loop finishes running."],
    ["accumulates-loop-index", "To get the total, you add the loop's step number to the result instead of the actual item from the list."],
   ]],

  // ── Grade 10 ──────────────────────────────────────────────────────
  ["function-definition", "Defining is not running", 10, 2,
   "A definition creates a function; nothing inside it happens until it is called.",
   ["sequence"],
   [
    ["defining-runs-it", "The body runs when the def line is reached"],
    ["runs-continuously", "Once a function is defined, it runs constantly in the background for the rest of the program."],
    ["bare-name-runs", "Typing the function's name without parentheses is enough to execute its code."],
   ]],
  ["function-call", "A call goes and comes back", 10, 3,
   "Calling transfers control into the function and control returns to the call site afterwards.",
   ["function-definition", "expression-evaluation"],
   [
    ["call-is-a-jump", "Calling jumps there and carries on from there"],
    ["caller-does-not-wait", "When you call a function, the program keeps running the next lines of code without waiting for the function to finish."],
    ["return-goes-to-main", "When a function finishes, it always goes back to the start of the main program instead of the exact line that called it."],
   ]],
  ["return-value", "A call evaluates to its return value", 10, 5,
   "The call expression is replaced by whatever the function returns. No return means no value.",
   ["function-call", "expression-evaluation"],
   [
    ["print-is-return", "Printing something means the function returned it"],
    ["return-continues", "Code after return still runs"],
    ["call-mutates-argument", "The return value automatically updates the variable I passed in as an argument."],
   ]],
  ["parameters-are-locals", "Parameters are fresh names", 10, 4,
   "Each call binds its parameters as new names, in that call only.",
   ["function-call", "name-binding"],
   [
    ["params-are-globals", "The parameter is the same variable as the argument passed in"],
    ["must-match-parameter-name", "When I call a function, the variable I pass in has to have the exact same name as the parameter."],
    ["parameters-remember-history", "If I call the function a second time, the parameter starts with the value it had at the end of the first call."],
   ]],
  ["scope", "Names live in a scope", 10, 3,
   "A name created inside a function is invisible outside it.",
   ["parameters-are-locals"],
   [
    ["everything-global", "Any variable can be read and written from anywhere"],
    ["same-name-same-variable", "If two different functions use a variable with the same name, they are sharing the exact same piece of data."],
    ["caller-scope-inheritance", "A function can automatically see and use the local variables of the function that called it."],
   ]],
  ["reference-vs-value", "Passing a list is not passing a copy", 10, 4,
   "Arguments bind names to the same objects; mutating one is visible to the caller.",
   ["parameters-are-locals", "mutation-vs-rebinding"],
   [
    ["always-copies", "Functions always get their own copy of everything"],
    ["reassignment-mutates-caller", "If I assign a whole new list to the parameter variable, the original list outside the function becomes that new list too"],
    ["slice-passes-reference", "Since lists are passed by reference, passing a slice of a list into a function still passes a reference to the original list"],
   ]],

  // ── Grade 11 ──────────────────────────────────────────────────────
  ["call-stack", "Every call gets its own frame", 11, 4,
   "Each active call has its own frame holding its own names, stacked on the caller's.",
   ["scope", "return-value"],
   [
    ["one-set-of-variables", "There is one copy of each variable in the function, shared by all calls"],
    ["base-case-returns-to-main", "When the base case is reached, the function stops completely and returns that value straight back to the main program."],
    ["dynamic-frame-access", "A function call can directly read the local variables of the frame that called it without them being passed as arguments."],
   ]],
  ["frames-are-independent", "Two calls do not share names", 11, 3,
   "The same name in two active calls refers to two different bindings.",
   ["call-stack", "parameters-are-locals"],
   [
    ["inner-overwrites-outer", "The inner call overwrites the outer call's variables"],
    ["name-collision-error", "The program will crash because two active functions cannot use the exact same variable name."],
    ["implicit-inheritance", "An inner function automatically inherits the values of variables from the calling function if they share the same name."],
   ]],
  ["nested-calls", "Calls can nest", 11, 3,
   "A function may call another before returning; the outer call resumes exactly where it paused.",
   ["call-stack"],
   [
    ["outer-restarts", "The outer call starts again from the top when the inner one finishes"],
    ["inner-returns-for-outer", "If the inner function returns a value, the outer function immediately stops and passes that value back too."],
    ["outer-does-not-wait", "The outer function just triggers the inner function and immediately moves on to its next line of code without waiting."],
   ]],

  // ── Grade 12 ──────────────────────────────────────────────────────
  ["base-case", "The case that does not recurse", 12, 1,
   "A base case returns a value directly, ending the chain of calls.",
   ["return-value", "conditionals"],
   [
    ["base-case-optional", "The base case is a nice-to-have that stops infinite loops"],
    ["base-case-returns-to-main", "When the base case triggers, it immediately returns its answer to the original caller and ignores the rest of the stack."],
    ["base-case-is-loop-limit", "The base case is just a counter limit that tells the function how many times it can repeat."],
   ]],
  ["recursive-case", "Reduce toward the base case", 12, 1,
   "The recursive call must be on a strictly smaller input, or it never terminates.",
   ["base-case", "nested-calls"],
   [
    ["any-smaller-call", "As long as I pass a smaller number into the recursive call, it counts as progress and will eventually hit the base case."],
    ["skipping-the-base-case", "If my recursive step skips over the exact base case value, the program will still automatically know to stop."],
    ["always-subtracting", "Making progress toward the base case always means subtracting from the variable so it gets mathematically smaller."],
   ]],
  ["recursion-trust", "Assume the recursive call works", 12, 3,
   "Reason about one level: assume the call on the smaller input returns correctly, then combine.",
   ["recursive-case", "frames-are-independent"],
   [
    ["trace-every-level", "You have to trace every level in your head to know it works"],
    ["recursive-result-is-final", "Because the recursive call returns the correct answer, I don't need to add my current level's work to it."],
    ["assumption-handles-termination", "If we trust the recursive call to work perfectly, it will automatically handle stopping when it reaches the end."],
   ]],
  ["recursion", "Recursion", 12, 3,
   "A function defined in terms of itself: a base case, and a recursive case that combines a smaller result.",
   ["recursion-trust", "recursive-case", "frames-are-independent", "call-stack"],
   [
    ["recursion-is-a-loop", "Recursion is just a loop written differently, with one set of variables"],
    ["no-return-needed", "The recursive call does the work, so its result does not need returning"],
    ["base-case-is-final-answer", "Once the base case is reached, the function is completely done and returns that base value as the final answer."],
   ]],
];

export const csRecursionGraph = defineGraph("cs", "recursion", rows);
