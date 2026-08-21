import Link from "next/link";
import { Sheet } from "@/components/Sheet";
import { StrataSection, StrataScale } from "@/components/StrataSection";

/**
 * Six seconds to understand the product, one thing to click.
 *
 * No navigation, no feature grid, no pricing. Someone who reads the headline and the
 * diagram and nothing else already knows what this does — which is the same test the
 * two-minute demo has to pass, so it is worth passing here first.
 */
export default function Landing() {
  return (
    <Sheet sheetRef="Sheet 1 · Overview">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="label text-rust">A diagnostic, not a tutor</p>

          <h1 className="display mt-5 text-[clamp(2.25rem,6.5vw,3.75rem)] leading-[0.98] font-extrabold">
            <span className="text-ink-faint">You didn&apos;t fail algebra.</span>
            <br />
            You failed <span className="text-fracture">fractions</span>.
            <br />
            <span className="text-ink-faint">Six years ago.</span>
          </h1>

          <p className="text-ink-mid mt-7 max-w-lg text-[17px] leading-relaxed">
            Every study tool explains the question you just got wrong. Strata goes the other
            way — it drills backwards through everything holding that question up, and finds
            the idea that actually broke.
          </p>

          <p className="label text-ink-faint mt-7">
            Photo or paste · ~6 questions · no account
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-5">
            <Link
              href="/scan"
              className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
            >
              Start with a question you got wrong
            </Link>
            {/* The second door, not a footnote.
                This was a 10px faint-grey link with no underline, standing next to a filled
                black button — present in the markup and invisible on the page. The class
                view is the strongest thing here for a teacher, and nobody was finding it.
                Outlined against the filled primary reads as second, which it is, without
                reading as optional. */}
            <Link
              href="/teacher"
              className="display border-rule text-ink hover:bg-paper-deep border-2 px-6 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
            >
              See a whole class →
            </Link>
          </div>
        </div>

        <div className="flex h-[clamp(16rem,42vh,24rem)] gap-2 max-lg:hidden">
          <StrataScale className="py-[2px]" />
          <StrataSection className="border-rule w-40 border-2" />
        </div>

        {/* The section is the one image that explains the product, so phones get it too —
            laid on its side, with the fault reaching the right-hand edge instead of the top. */}
        <StrataSection horizontal className="border-rule h-24 w-full border-2 lg:hidden" />
      </div>

      <div className="border-hairline mt-12 grid gap-6 border-t pt-7 sm:grid-cols-3">
        {[
          ["Map", "Photograph your marked homework, or paste the question. It builds the prerequisite graph beneath the skill you failed — usually forty-odd concepts reaching back to grade four."],
          ["Drill", "Roughly six questions, twenty seconds each, every one chosen to halve what is still in doubt."],
          ["Rebuild", "Bottom-up, then it hands back the exact question you failed. Same question."],
        ].map(([title, body], index) => (
          <div key={title}>
            <p className="label text-ink-faint">
              {String(index + 1).padStart(2, "0")} — {title}
            </p>
            <p className="text-ink-mid mt-2 text-[15px] leading-relaxed">{body}</p>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
