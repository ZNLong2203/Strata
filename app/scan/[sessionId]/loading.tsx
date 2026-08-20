import { Waiting } from "@/components/Waiting";

/**
 * Between answers. Usually instant — the probe is already stored — but a concept nobody has
 * been asked about before has its question written now, which takes a few seconds.
 */
export default function Loading() {
  return (
    <Waiting
      stage="scan"
      eyebrow="Drilling"
      title="Choosing the next question."
      detail="Each one is picked to halve what is still in doubt, so it depends on the answer you just gave."
      lines={4}
    />
  );
}
