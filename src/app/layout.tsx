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
  title: "KriptoTerminal — Terminal Riset Kripto & Saham Institusional",
  description:
    "Terminal trading bergaya Bloomberg: halaman kripto (multi-panel data-dense, candlestick multi-timeframe, indikator teknikal, skor komposit derivatif anti-bias, order book, peta likuidasi estimasi, whale on-chain) dan halaman saham (indeks global & IHSG, instrumen US/IDX, analisis teknikal, berita). Semua angka dari data nyata — tanpa data palsu.",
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
