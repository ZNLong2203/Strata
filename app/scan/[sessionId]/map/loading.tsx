import { Waiting } from "@/components/Waiting";

export default function Loading() {
  return (
    <Waiting
      eyebrow="Technical view"
      title="Laying out the graph and the trace."
      detail="Every candidate, every question asked, and the posterior it ended on."
      lines={5}
    />
  );
}
