import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Strata — every wrong answer has a birthday";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BEDS = [
  { fill: "#CCD4D9", h: 62 },
  { fill: "#BFC8C4", h: 54 },
  { fill: "#C5C6AB", h: 62 },
  { fill: "#CFC195", h: 50 },
  { fill: "#D4B480", h: 70 },
  { fill: "#CB9C6D", h: 58 },
  { fill: "#C0865B", h: 78 },
  { fill: "#AF714E", h: 54 },
  { fill: "#985B40", h: 92 },
];

/**
 * The link preview: the cross-section and the line, nothing else.
 *
 * Whoever sees this sees it at thumbnail size in a feed, so it carries one image and one
 * sentence. Everything that needs explaining is on the page it links to.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#E9E3D5",
          color: "#1A1714",
          padding: 64,
          border: "12px solid #1A1714",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              fontSize: 22,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: "#995332",
            }}
          >
            Strata
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 28, fontSize: 68, fontWeight: 700, lineHeight: 1.04 }}>
            <span style={{ color: "#6B645C" }}>You didn&apos;t fail algebra.</span>
            <span>
              You failed <span style={{ color: "#BD321E" }}>fractions</span>.
            </span>
            <span style={{ color: "#6B645C" }}>Four years ago.</span>
          </div>
          <div style={{ display: "flex", marginTop: 32, fontSize: 26, color: "#56504A", maxWidth: 700 }}>
            A learning diagnostic that drills backwards to find the concept that actually broke.
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", width: 200, border: "4px solid #1A1714", position: "relative" }}>
          {BEDS.map((bed, index) => (
            <div
              key={index}
              style={{ display: "flex", height: bed.h, background: bed.fill, borderBottom: "1px solid #1A1714" }}
            />
          ))}
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 240,
              left: 96,
              width: 6,
              height: 260,
              background: "#BD321E",
            }}
          />
        </div>
      </div>
    ),
    size,
  );
}
