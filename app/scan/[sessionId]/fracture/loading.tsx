import { Waiting } from "@/components/Waiting";

export default function Loading() {
  return (
    <Waiting
      stage="fracture"
      eyebrow="Reading the log"
      title="Working out what actually broke."
      detail="Replaying every answer through the belief network to find the deepest point where the ground still holds."
    />
  );
}
