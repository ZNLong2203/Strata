import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Strata — every wrong answer has a birthday",
  description:
    "Strata finds the concept that actually broke — usually years before the question you just got wrong.",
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
