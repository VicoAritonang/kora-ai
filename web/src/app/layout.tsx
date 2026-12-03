import type { Metadata, Viewport } from "next";
import { Amiri, Bodoni_Moda, Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { AppShell } from "@/features/shell/AppShell";
import { BRAND, MARKET, isSaudi } from "@/lib/market";

const display = Bodoni_Moda({ subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"], variable: "--font-bodoni", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const arabic = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--font-amiri", display: "swap" });

export const metadata: Metadata = isSaudi
  ? {
      title: `${BRAND} — Umrah, planned around your prayers`,
      description:
        "Niyvaru plans Umrah and journeys to Makkah, Madinah and Jeddah from any airport in the world. Rihla, its AI companion, finds flights, hotels steps from the Haram, the Haramain train and a day-by-day plan, then prices three packages with every figure sourced. Walk both holy cities in 3D before you go. English and Indonesian.",
    }
  : {
      title: "Kora — Japan journeys that start from your budget",
      description:
        "An AI travel agent: tell Kora your budget and destination; it explores flights and hotels and builds Budget, Balanced and Comfort packages with live and estimated costs. Available in English and Indonesian.",
    };

export const viewport: Viewport = { themeColor: "#0f0e0b" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-market={MARKET} className={`${display.variable} ${sans.variable} ${mono.variable} ${arabic.variable}`}>
      <body className="font-sans antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
