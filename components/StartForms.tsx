"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { StartState } from "@/app/actions/start";

/**
 * The three ways in, in the order they are actually used.
 *
 * A photo of marked work comes first because that is how the problem arrives: nobody types
 * an integral into a diagnostic tool at eleven at night, they have a picture of a test with
 * red marks on it. Typing is second. The curated questions are last, for someone who turned
 * up without their homework — and they are the only path that touches nothing external.
 */
export function StartForms({
  photoAction,
  textAction,
  sampleAction,
}: {
  photoAction: (previous: StartState, formData: FormData) => Promise<StartState>;
  textAction: (previous: StartState, formData: FormData) => Promise<StartState>;
  sampleAction: (previous: StartState, formData: FormData) => Promise<StartState>;
}) {
  return (
    <div className="mt-8 flex flex-col gap-5">
      <PhotoEntry action={photoAction} sampleAction={sampleAction} />
      <TextEntry action={textAction} />
    </div>
  );
}

/**
 * The photo card holds two independent actions, so it is a div containing two sibling
 * forms rather than one form containing another.
 *
 * Nesting them is invalid HTML and the browser silently discards the inner one — the
 * sample button then submitted the upload form with no file and answered "pick a photo",
 * which looks like a dead button. The undo control on the drill screen had the same shape
 * and needed the same fix; two forms that happen to sit in one box are two forms.
 */
function PhotoEntry({
  action,
  sampleAction,
}: {
  action: (previous: StartState, formData: FormData) => Promise<StartState>;
  sampleAction: (previous: StartState, formData: FormData) => Promise<StartState>;
}) {
  const [state, formAction] = useActionState(action, {});
  const [filename, setFilename] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="border-rule bg-paper-raised border-2 p-5">
      <p className="label text-ink-faint">A · Photo of your marked work</p>

      <form action={formAction}>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <input
            ref={inputRef}
            type="file"
            name="photo"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label="Photo of your marked work"
            onChange={(event) => {
              setFilename(event.target.files?.[0]?.name ?? null);
              if (event.target.files?.length) event.target.form?.requestSubmit();
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="display border-rule hover:bg-rule hover:text-paper border-2 px-6 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors"
          >
            Choose a photo
          </button>
          <p className="text-ink-mid max-w-sm text-[14px]">
            {filename
              ? filename
              : "It reads the page, keeps only the questions marked wrong, and starts there."}
          </p>
        </div>

        <Pending
          idle=""
          working="Reading the page…"
          slow="Still reading — a dense page takes a few seconds."
        />
        <Problem state={state} />
      </form>

      <SampleRun action={sampleAction} />
    </div>
  );
}

/**
 * A worked example, one click away.
 *
 * Anyone evaluating this almost certainly has no marked quiz to hand, and the photo path is
 * the part hardest to take on trust — so there is a real page here to run it on, and the
 * thumbnail shows exactly what is about to be read.
 */
function SampleRun({
  action,
}: {
  action: (previous: StartState, formData: FormData) => Promise<StartState>;
}) {
  const [state, formAction] = useActionState(action, {});

  return (
    <form action={formAction} className="border-hairline mt-4 border-t pt-4">
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/sample-quiz.jpg"
          alt="A marked algebra quiz: two questions ticked, one crossed out in red"
          className="border-rule h-14 w-24 border object-cover"
        />
        <div className="flex-1">
          <p className="text-ink-mid text-[14px]">No marked homework to hand?</p>
          <SampleSubmit />
        </div>
      </div>
      <Pending
        idle=""
        working="Reading the sample…"
        slow="Still reading — nearly there."
      />
      <Problem state={state} />
    </form>
  );
}

function SampleSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="label text-rust hover:text-ink mt-1 underline-offset-4 transition-colors hover:underline disabled:text-ink-faint disabled:no-underline"
    >
      {pending ? "Reading the sample…" : "Run it on this one →"}
    </button>
  );
}

function TextEntry({
  action,
}: {
  action: (previous: StartState, formData: FormData) => Promise<StartState>;
}) {
  const [state, formAction] = useActionState(action, {});

  return (
    <form action={formAction} className="border-rule bg-paper-raised border-2 p-5">
      <p className="label text-ink-faint">B · Type or paste the question</p>

      <textarea
        name="question"
        rows={3}
        placeholder={"∫ x · eˣ dx\n\nor paste code, or a word problem"}
        className="border-hairline bg-paper text-ink placeholder:text-ink-faint focus:border-rule mt-3 w-full resize-y border-2 px-4 py-3 font-mono text-[14px] leading-relaxed outline-none transition-colors"
      />

      <input
        name="studentAnswer"
        placeholder="what you answered — optional, but it sharpens the diagnosis"
        className="border-hairline bg-paper text-ink placeholder:text-ink-faint focus:border-rule mt-2.5 w-full border-2 px-4 py-2.5 font-mono text-[13px] outline-none transition-colors"
      />

      <div className="mt-3.5 flex flex-wrap items-center gap-4">
        <Submit />
        <p className="label text-ink-faint">Mathematics · Computer science</p>
      </div>

      <Pending
        idle=""
        working="Finding where this sits…"
        slow="This skill is not on the map yet — surveying it. About a minute, and only ever once: the next person to ask gets it instantly."
      />
      <Problem state={state} />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-7 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors disabled:border-hairline disabled:bg-transparent disabled:text-ink-faint"
    >
      {pending ? "Working…" : "Find what broke"}
    </button>
  );
}

/**
 * A wait that explains itself.
 *
 * Locating usually takes two seconds and occasionally takes a minute, and which one you get
 * depends on whether anyone has asked about that skill before. Rather than pick a spinner
 * for the worst case, the message changes at six seconds to say what the long case actually
 * is — a wait someone understands is a different experience from the same wait in silence.
 */
function Pending({ idle, working, slow }: { idle: string; working: string; slow: string }) {
  const { pending } = useFormStatus();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!pending) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), 500);
    return () => clearInterval(timer);
  }, [pending]);

  if (!pending) return idle ? <p className="text-ink-faint mt-3 text-[13px]">{idle}</p> : null;

  return (
    <div className="border-hairline mt-4 border-t pt-3">
      <div className="border-rule h-2.5 w-full max-w-xs border">
        <div className="bg-rust halftone-dense h-full w-1/3 animate-pulse" />
      </div>
      <p className="text-ink-mid mt-2.5 max-w-md text-[14px] leading-relaxed">
        {elapsed > 6000 ? slow : working}
      </p>
    </div>
  );
}

function Problem({ state }: { state: StartState }) {
  if (!state.error) return null;
  return (
    <div className="border-fracture bg-fracture/8 mt-4 border-l-4 py-2.5 pl-4">
      <p className="text-fracture text-[14px] font-semibold">{state.error}</p>
      {state.hint && <p className="text-ink-mid mt-1 text-[13.5px] leading-relaxed">{state.hint}</p>}
    </div>
  );
}
