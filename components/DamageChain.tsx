"use client";

import { motion, useReducedMotion } from "motion/react";
import type { DamageLink } from "@/lib/scan-engine/repair";

/**
 * The damage chain — a vertical list, five lines, revealed bottom to top.
 *
 * This is the emotional centre of the product and the reason the prerequisite graph stays
 * hidden everywhere else. A 60-node DAG says "this system is complicated". Five lines
 * running from a grade-6 idea to the question you failed this morning say "this has been
 * quietly costing you for five years", which is the thing worth knowing.
 *
 * Bottom to top matters. Revealing downward would read as the tool searching. Revealing
 * upward reads as the damage spreading, which is what actually happened.
 */
export function DamageChain({ links }: { links: (DamageLink & { labelHtml?: string })[] }) {
  const reduced = useReducedMotion();
  const bottomUp = [...links].reverse();

  return (
    <ol className="relative flex flex-col">
      {bottomUp.map((link, index) => {
        // index counts from the top of the rendered list; delay counts from the bottom.
        const delay = reduced ? 0 : (bottomUp.length - 1 - index) * 0.18;
        const isBroken = link.severity === "broken";

        return (
          <motion.li
            key={link.nodeId}
            initial={reduced ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay, duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
            className="grid grid-cols-[5.5rem_1.25rem_1fr] items-center"
          >
            <span className="text-ink-faint pr-4 text-right font-mono text-[11px] tracking-wide">
              {link.isTarget ? "TODAY" : `GR ${String(link.grade).padStart(2, "0")}`}
            </span>

            <span className="relative flex h-14 items-center justify-center">
              {index < bottomUp.length - 1 && (
                <span className="bg-ink absolute top-1/2 bottom-0 w-px" />
              )}
              {index > 0 && <span className="bg-ink absolute top-0 bottom-1/2 w-px" />}
              <motion.span
                initial={reduced ? false : { scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: delay + 0.1, duration: 0.3 }}
                className={`bg-paper border-rule relative z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 ${
                  isBroken
                    ? "!border-fracture !bg-fracture"
                    : link.severity === "shaky"
                      ? "!bg-ochre"
                      : "!bg-moss"
                }`}
              />
            </span>

            <span className="flex items-center gap-3 pl-4">
              <span
                className={`text-[15px] ${
                  isBroken ? "text-fracture font-semibold" : "text-ink-mid"
                }`}
              >
                {link.isTarget ? (
                  "the question you just failed"
                ) : link.labelHtml ? (
                  <span dangerouslySetInnerHTML={{ __html: link.labelHtml }} />
                ) : (
                  link.label
                )}
              </span>
              {link.isRoot && (
                <span className="bg-fracture text-paper px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.14em]">
                  ROOT
                </span>
              )}
            </span>
          </motion.li>
        );
      })}
    </ol>
  );
}
