import { Waiting } from "@/components/Waiting";

export default function Loading() {
  return (
    <Waiting
      eyebrow="Loading"
      title="Getting the questions ready."
      detail="Counting what sits beneath each one."
    />
  );
}
