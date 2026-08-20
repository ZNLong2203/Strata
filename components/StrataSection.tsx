/**
 * A stratigraphic cross-section, drawn rather than decorated.
 *
 * Beds young at the top and old at the bottom, a fault running up from grade six to the
 * surface, and the years labelled down the side. It is the whole product as one diagram:
 * the thing that broke is at the bottom, and the crack reaches everything above it.
 *
 * SVG so the fault line is a real path with real geometry — the fracture has to look drawn
 * by a surveyor, not applied as a filter.
 */
const BEDS = [
  { grade: 12, fill: "var(--color-bed-12)", height: 30 },
  { grade: 11, fill: "var(--color-bed-11)", height: 26 },
  { grade: 10, fill: "var(--color-bed-10)", height: 30 },
  { grade: 9, fill: "var(--color-bed-9)", height: 24 },
  { grade: 8, fill: "var(--color-bed-8)", height: 34 },
  { grade: 7, fill: "var(--color-bed-7)", height: 28 },
  { grade: 6, fill: "var(--color-bed-6)", height: 38 },
  { grade: 5, fill: "var(--color-bed-5)", height: 26 },
  { grade: 4, fill: "var(--color-bed-4)", height: 44 },
];

export function StrataSection({
  className,
  horizontal,
}: {
  className?: string;
  /** Beds run left-to-right instead of top-to-bottom, for narrow screens. */
  horizontal?: boolean;
}) {
  const total = BEDS.reduce((sum, bed) => sum + bed.height, 0);
  let cursor = 0;
  const rows = BEDS.map((bed) => {
    const y = cursor;
    cursor += bed.height;
    return { ...bed, y };
  });

  // The fault: opens at grade 6 and tears upward, widening as it climbs.
  const faultTop = rows.find((r) => r.grade === 6)!;
  const fault = `M 152 ${faultTop.y + faultTop.height - 4}
    L 148 ${faultTop.y + 6}
    L 156 ${rows.find((r) => r.grade === 8)!.y + 10}
    L 146 ${rows.find((r) => r.grade === 10)!.y + 8}
    L 154 ${rows.find((r) => r.grade === 12)!.y + 6}
    L 149 0`;

  return (
    <figure
      className={`m-0 ${className ?? ""}`}
      aria-label="Stratigraphic cross-section with a fault reaching the surface"
    >
      <svg
        viewBox={`0 0 300 ${total}`}
        className={`h-full w-full ${horizontal ? "-rotate-90" : ""}`}
        preserveAspectRatio="none"
      >
        {rows.map((bed) => (
          <rect
            key={bed.grade}
            x="0"
            y={bed.y}
            width="300"
            height={bed.height}
            fill={bed.fill}
            stroke="var(--color-rule)"
            strokeWidth="0.6"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={fault}
          stroke="var(--color-fracture)"
          strokeWidth="2.5"
          fill="none"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
    </figure>
  );
}

/** The years down the side of the section, as a survey sheet labels its beds. */
export function StrataScale({ className }: { className?: string }) {
  return (
    <ol className={`flex flex-col justify-between ${className ?? ""}`} aria-hidden="true">
      {BEDS.map((bed) => (
        <li key={bed.grade} className="label text-ink-faint leading-none">
          {String(bed.grade).padStart(2, "0")}
        </li>
      ))}
    </ol>
  );
}
