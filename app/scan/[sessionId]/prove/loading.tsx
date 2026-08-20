import { Waiting } from "@/components/Waiting";

export default function Loading() {
  return (
    <Waiting
      stage="prove"
      eyebrow="Prove it"
      title="Fetching the question you failed."
      detail="The same one. Not a similar one."
      lines={2}
    />
  );
}
