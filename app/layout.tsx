import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

const DESCRIPTION =
  "Strata is a learning diagnostic. When you get a question wrong it does not explain that question — it drills backwards through the prerequisite graph beneath it to find the concept that actually broke, usually years earlier.";

export const metadata: Metadata = {
  title: {
    default: "Strata — every wrong answer has a birthday",
    template: "%s · Strata",
  },
  description: DESCRIPTION,
  applicationName: "Strata",
  openGraph: {
    title: "Strata — every wrong answer has a birthday",
    description: DESCRIPTION,
    type: "website",
    siteName: "Strata",
  },
  twitter: {
    card: "summary_large_image",
    title: "Strata — every wrong answer has a birthday",
    description: DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#e9e3d5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..112,400..800&family=Literata:opsz,wght@7..72,400;7..72,500;7..72,600&family=Space+Mono:wght@400;700&display=swap"
        />
      </head>
      <body className="grain min-h-dvh antialiased">{children}</body>
    </html>
  );
}
