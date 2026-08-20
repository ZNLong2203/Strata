import { Sheet } from "@/components/Sheet";

/**
 * Repair steps are authored in one batch on first entry, which takes a few seconds. Say
 * what is happening rather than showing a spinner — the wait is the tool writing several
 * lessons against the specific wrong idea this student just revealed, and that is worth
 * knowing while it happens.
 */
export default function RepairLoading() {
  return (
    <Sheet stage="repair" sheetRef="Composing">
      <p className="label text-rust">Forging the repair</p>
      <h1 className="display mt-4 text-2xl leading-snug font-semibold">
        Writing each step against the version you actually hold.
      </h1>
      <p className="text-ink-mid mt-4 max-w-md text-[16px]">
        Not a general explanation of the concept — you have had those. These are aimed at
        the specific wrong idea your answers revealed.
      </p>
      <div className="border-rule mt-8 h-3 w-full max-w-xs border-2">
        <div className="bg-rust halftone-dense h-full w-1/3 animate-pulse" />
      </div>
    </Sheet>
  );
}
