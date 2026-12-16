import type { Metadata, Viewport } from "next";
import { Old_Standard_TT, Pixelify_Sans, Press_Start_2P, UnifrakturCook } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press-start",
  display: "swap",
});
const pixelify = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixelify",
  display: "swap",
});
const unifraktur = UnifrakturCook({
  weight: "700",
  subsets: ["latin"],
  variable: "--font-unifraktur",
  display: "swap",
});
const oldStandard = Old_Standard_TT({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-old-standard",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tiny Courtroom",
  description:
    "Two people plead their petty argument. A tiny animal judge slams the gavel and issues an absurdly official ruling.",
};

export const viewport: Viewport = {
  themeColor: "#2B1B3D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${pressStart.variable} ${pixelify.variable} ${unifraktur.variable} ${oldStandard.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
