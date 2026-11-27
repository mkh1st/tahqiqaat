import type { Metadata, Viewport } from "next";
import { Amiri, Hind_Siliguri } from "next/font/google";
import { Pwa } from "@/components/pwa";
import "./globals.css";

// next/font self-hosts and emits per-subset @font-face with unicode-range,
// so Arabic words inside Bangla text switch to Naskh automatically (no layout shift).
const bn = Hind_Siliguri({
  variable: "--font-bn",
  subsets: ["bengali", "latin"],
  weight: ["400", "700"],
  display: "swap",
});

const ar = Amiri({
  variable: "--font-ar",
  subsets: ["arabic"],
  weight: ["400"],
  preload: false, // fetched on demand via unicode-range only when a page contains Arabic
  display: "swap",
});

export const metadata: Metadata = {
  title: "তাহকীকাত — Tahqiqaat",
  description: "সহযোগিতামূলক ইসলামী গবেষণা ও ফতোয়া আর্কাইভ",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b5d3f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" className={`${bn.variable} ${ar.variable}`}>
      <body className="min-h-dvh">{children}<Pwa /></body>
    </html>
  );
}
