import { Waiting } from "@/components/Waiting";

export default function Loading() {
  return (
    <Waiting
      eyebrow="Classroom"
      title="Aggregating the cohort."
      detail="Replaying every student's scan and grouping where the fractures landed."
      lines={4}
    />
  );
}
