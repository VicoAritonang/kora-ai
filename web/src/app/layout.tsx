import type { Metadata, Viewport } from "next";
import { Amiri, Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { AppShell } from "@/features/shell/AppShell";
import { MARKET, isSaudi } from "@/lib/market";

const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const arabic = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--font-amiri", display: "swap" });

export const metadata: Metadata = isSaudi
  ? {
      title: "Rihla — Umrah and Saudi journeys planned from your budget",
      description:
        "An AI travel planner for Umrah and spiritual journeys to Makkah and Madinah, and trips to Jeddah, from any airport in the world: flights, hotels near the Haram, ziyarah and a day-by-day plan in Budget, Balanced and Comfort packages with live and estimated costs. English and Indonesian.",
    }
  : {
      title: "Kora — Japan journeys that start from your budget",
      description:
        "An AI travel agent: tell Kora your budget and destination; it explores flights and hotels and builds Budget, Balanced and Comfort packages with live and estimated costs. Available in English and Indonesian.",
    };

export const viewport: Viewport = { themeColor: isSaudi ? "#071d1f" : "#0d1226" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-market={MARKET} className={`${display.variable} ${sans.variable} ${arabic.variable}`}>
      <body className="font-sans antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
