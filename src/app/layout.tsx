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
  title: "KriptoTerminal — Terminal Riset Kripto Institusional",
  description:
    "Terminal trading kripto bergaya Bloomberg: multi-panel data-dense dengan candlestick multi-timeframe, indikator teknikal (EMA, RSI, MACD, Bollinger), skor komposit derivatif anti-bias, order book & trades real-time, funding, open interest, likuidasi live, dan berita makro-geopolitik yang menggerakkan harga.",
  keywords: [
    "bitcoin",
    "crypto terminal",
    "bloomberg crypto",
    "analisa teknikal",
    "fear and greed",
    "likuidasi",
    "funding rate",
    "open interest",
    "order book",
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
