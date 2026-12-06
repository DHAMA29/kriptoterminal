import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Skandinavia Project — Terminal Riset Crypto, Forex & Saham",
  description:
    "Terminal data bergaya Bloomberg: crypto (multi-panel, candlestick multi-timeframe, skor komposit derivatif, peta likuidasi, whale on-chain), forex (XAUUSD & berita), saham (indeks global & IHSG), kalender ekonomi berdampak. Semua angka dari data nyata — tanpa data palsu.",
  keywords: [
    "bitcoin",
    "crypto terminal",
    "bloomberg crypto",
    "analisa teknikal",
    "fear and greed",
    "likuidasi",
    "liquidation heatmap",
    "whale tracking",
    "funding rate",
    "open interest",
    "order book",
    "saham",
    "ihsg",
    "s&p 500",
    "scanner crypto",
  ],
};

export const viewport: Viewport = {
  themeColor: "#080808",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <body
        className={`${plexSans.variable} ${plexMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
