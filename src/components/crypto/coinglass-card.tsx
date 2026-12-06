'use client';

// KARTU COINGLASS — PETA LIKUIDASI RESMI (TAUTAN LANGSUNG)
// ------------------------------------------------------------
// Fakta teknis yang diungkap: Coinglass mengirim header
//   X-Frame-Options: SAMEORIGIN + CSP frame-ancestors 'self'
// sehingga halaman https://www.coinglass.com/LiquidationHeatMap/BTC
// TIDAK BISA disematkan via iframe di halaman lain (browser memblokir).
// Solusi jujur: tautan langsung realtime ke tab baru + di terminal ini
// tersedia (1) peta estimasi model di atas, (2) cetakan likuidasi ASLI
// realtime dari stream Binance di bawah — tidak ada data karangan.

import { ExternalLink } from 'lucide-react';

const LINKS: { sym: string; url: string }[] = [
  { sym: 'BTC', url: 'https://www.coinglass.com/LiquidationHeatMap/BTC' },
  { sym: 'ETH', url: 'https://www.coinglass.com/LiquidationHeatMap/ETH' },
  { sym: 'SOL', url: 'https://www.coinglass.com/LiquidationHeatMap/SOL' },
];

export function CoinglassCard() {
  return (
    <div className="px-3 py-3">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-2xl flex-1">
          <div className="mb-1 flex items-center gap-2">
            <span className="border border-amber/60 px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-amber">
              COINGLASS · REALTIME
            </span>
            <span className="border border-edge px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-ink-4">
              PEMBLOK IFRAME DIUNGKAP
            </span>
          </div>
          <p className="font-mono text-[10px] leading-relaxed text-ink-3">
            Peta likuidasi agregat lintas-exchange milik Coinglass <span className="text-ink">tidak dapat disematkan
            langsung di halaman ini</span> — Coinglass mengirim header <span className="text-amber">X-Frame-Options:
            SAMEORIGIN</span> yang memblokir iframe dari domain lain (diperiksa langsung ke server mereka). Gunakan
            tautan di samping untuk membuka peta resmi (diperbarui realtime oleh Coinglass, gratis, tanpa login).
          </p>
          <p className="mt-1.5 font-mono text-[9px] leading-relaxed text-ink-4">
            DI TERMINAL INI SEBAGAI GANTI: (1) PETA LIKUIDASI (ESTIMASI) di atas — model dari volume + OI aktif;
            (2) CETAKAN LIKUIDASI ASLI di bawah — stream forceOrder Binance langsung, akumulasi realtime sejak halaman
            dibuka. Keduanya tanpa API key berbayar.
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          {LINKS.map((l) => (
            <a
              key={l.sym}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 border border-amber/70 bg-amber/10 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-amber transition-colors hover:bg-amber/20"
            >
              <span>
                BUKA HEATMAP {l.sym} <span className="text-ink-4">↗ COINGLASS</span>
              </span>
              <ExternalLink size={12} className="shrink-0" />
            </a>
          ))}
          <a
            href="https://www.coinglass.com/trending"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 border border-edge px-3 py-1.5 font-mono text-[10px] tracking-[0.1em] text-ink-3 transition-colors hover:text-ink"
          >
            <span>LAINNYA (XRP, DOGE…) ↗</span>
            <ExternalLink size={12} className="shrink-0" />
          </a>
        </div>
      </div>
    </div>
  );
}
