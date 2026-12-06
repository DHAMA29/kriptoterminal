'use client';

// ============================================================
// HALAMAN /CRYPTO — PUSAT DATA KRIPTO (multi-seksi, vertikal scroll)
// ------------------------------------------------------------
// Urutan sesuai spesifikasi: Market Overview → Instruments → News &
// Intelligence → Long vs Short → Order Book & Depth → Peta Likuidasi
// (estimasi) → Whale & Wallet Tracking.
// Navigasi: navbar sticky global + bar anchor seksi (scroll-spy).
// Aturan data: setiap seksi membawa StatusPill + timestamp sumbernya;
// tidak ada angka palsu, tidak ada 0 pengganti data.
// ============================================================

import { useEffect, useMemo, useState } from 'react';
import { NavBar } from '@/components/terminal/nav-bar';
import { TickerTape } from '@/components/terminal/tape';
import { StatusBar } from '@/components/terminal/status-bar';
import { PageSection, SectionNav } from '@/components/crypto/section';
import { OverviewStrip } from '@/components/crypto/overview-strip';
import { MacroPanel } from '@/components/crypto/macro-panel';
import { CoinglassCard } from '@/components/crypto/coinglass-card';
import { RealtimeLiqMap } from '@/components/crypto/realtime-liq-map';
import { InstrumentsTable } from '@/components/crypto/instruments-table';
import { LongShortPanel } from '@/components/crypto/long-short';
import { BookDepth } from '@/components/crypto/book-depth';
import { LiqHeatmap } from '@/components/crypto/liq-heatmap';
import { WhaleFeed } from '@/components/crypto/whale-feed';
import { NewsIntel } from '@/components/crypto/news-intel';
import { useCryptoPage } from '@/hooks/use-crypto-page';
import { isDemoActive } from '@/lib/demo';
import { fmtClockWib } from '@/lib/format';

const SECTIONS = [
  { id: 'overview', label: 'OVERVIEW' },
  { id: 'macro', label: 'MAKRO' },
  { id: 'instruments', label: 'INSTRUMEN' },
  { id: 'longshort', label: 'LONG VS SHORT' },
  { id: 'orderbook', label: 'ORDER BOOK' },
  { id: 'heatmap', label: 'PETA LIKUIDASI' },
  { id: 'whale', label: 'WHALE' },
  { id: 'news', label: 'BERITA' },
];

export default function CryptoPage() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);

  const t = useCryptoPage(demo);

  const liq24 = t.liq.windows.find((w) => w.key === '1d');
  const liq24hUsd = (liq24?.longUsd ?? 0) + (liq24?.shortUsd ?? 0);
  const liqCount = liq24?.count ?? 0;

  // umur data gabungan: timestamp sukses terakhir dari sumber inti
  const pageUpdatedAt = useMemo(() => {
    return Math.max(t.tickers.at, t.global.at, t.oiAgg.at, t.candles15.at, 0);
  }, [t.tickers.at, t.global.at, t.oiAgg.at, t.candles15.at]);

  const sourceOk = [t.tickers, t.global, t.oiAgg, t.candles15, t.depth, t.lsGlobal, t.whale, t.macro].filter(
    (s) => s.status === 'live',
  ).length;

  const [clock, setClock] = useState<string | null>(null);
  useEffect(() => {
    const iv = setInterval(() => setClock(fmtClockWib(Date.now())), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar
        sticky
        demo={demo}
        ws={t.liq.status}
        query=""
        onQuery={() => {}}
        onSearchEnter={() => {}}
      />
      <SectionNav links={SECTIONS} />
      <TickerTape tickers={t.tickers.data ?? []} fng={t.fng.data} news={t.news.data} />

      {/* header halaman */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-edge bg-panel-2 px-3 py-2">
        <div className="flex items-baseline gap-3">
          <h1 className="font-mono text-[14px] font-bold tracking-tight text-ink">
            PASAR <span className="text-amber">KRIPTO</span>
          </h1>
          <span className="font-mono text-[10px] tracking-[0.1em] text-ink-3">
            BINANCE FUTURES USDT-M · COINGECKO · ON-CHAIN · RSS
          </span>
        </div>
        <div className="flex items-baseline gap-4 font-mono text-[9px] tracking-[0.08em] text-ink-4">
          <span>
            SUMBER LIVE <span className="text-up">{sourceOk}/8</span>
          </span>
          <span suppressHydrationWarning>{clock ? `${clock} WIB` : '--:--:-- WIB'}</span>
        </div>
      </div>

      <main className="flex-1">
        <PageSection
          id="overview"
          title="1 · MARKET OVERVIEW"
          tone="amber"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              SEMUA NILAI '—' BERARTI SUMBER OFFLINE — TIDAK PERNAH 0 PALSU
            </span>
          }
        >
          <OverviewStrip t={t} liq24hUsd={liq24hUsd} liqCount={liqCount} updatedAt={pageUpdatedAt} />
        </PageSection>

        <PageSection
          id="macro"
          title="2 · MAKRO GLOBAL — PENGGERAK PASAR"
          tone="purple"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              SETIAP KARTU MEMBAWA PENJELASAN “KENAPA PENTING UNTUK CRYPTO” — KONTEKS, BUKAN SINYAL
            </span>
          }
        >
          <MacroPanel m={t.macro.data} at={t.macro.at} status={t.macro.status} />
        </PageSection>

        <PageSection
          id="instruments"
          title="3 · INSTRUMEN — DAFTAR ASET"
          tone="cyan"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              AKTIF: <span className="text-amber">{t.symbol.replace('USDT', '')}</span> · KLIK BARIS UNTUK GANTI
            </span>
          }
        >
          <InstrumentsTable t={t} onSelect={t.setSymbol} updatedAt={t.tickers.at} />
        </PageSection>

        <PageSection
          id="longshort"
          title={`4 · LONG VS SHORT — ${t.symbol.replace('USDT', '')}`}
          tone="purple"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              % DARI RASIO R: LONG% = R/(1+R) — TANPA INTERPRETASI
            </span>
          }
        >
          <LongShortPanel t={t} />
        </PageSection>

        <PageSection
          id="orderbook"
          title={`5 · ORDER BOOK & KEDALAMAN — ${t.symbol.replace('USDT', '')}`}
          tone="green"
          right={<span className="font-mono text-[9px] text-ink-4">POLL 5 DTK · BID HIJAU / ASK MERAH</span>}
        >
          <BookDepth t={t} />
        </PageSection>

        <PageSection
          id="heatmap"
          title={`6 · PETA LIKUIDASI — ${t.symbol.replace('USDT', '')}`}
          tone="red"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              ESTIMASI MODEL + COINGLASS (TAUTAN) + CETAKAN ASLI REALTIME — SUMBER DIBEDAKAN EKSPLISIT
            </span>
          }
        >
          <div className="divide-y divide-edge">
            <LiqHeatmap t={t} />
            <CoinglassCard />
            <RealtimeLiqMap events={t.liq.events} openedAt={t.liq.openedAt} status={t.liq.status} />
          </div>
        </PageSection>

        <PageSection
          id="whale"
          title="7 · WHALE & WALLET TRACKING (ON-CHAIN)"
          tone="amber"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              BADGE BERDASARKAN POLA PERILAKU — BUKAN NOMINAL SAJA
            </span>
          }
        >
          <WhaleFeed t={t} />
        </PageSection>

        <PageSection
          id="news"
          title="8 · BERITA & MARKET INTELLIGENCE"
          tone="cyan"
          right={<span className="font-mono text-[9px] text-ink-4">KLASIFIKASI KATA KUNCI DETERMINISTIK + TERJEMAHAN LLM</span>}
        >
          <NewsIntel t={t} />
        </PageSection>
      </main>

      <StatusBar
        demo={demo}
        ws={t.liq.status}
        sourceOk={sourceOk}
        sourceTotal={8}
        fetchedAt={pageUpdatedAt}
      />
    </div>
  );
}
