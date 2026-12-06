'use client';

// ============================================================
// HALAMAN /STOCKS — PUSAT DATA SAHAM (setara dengan /crypto)
// ------------------------------------------------------------
// Overview indeks global (S&P 500, NASDAQ, Dow, FTSE 100, Nikkei 225,
// IHSG) → Instrumen (US + IDX) → Analisis Teknikal → Berita Saham.
// Navigasi sticky + scroll-spy sama seperti halaman kripto.
// ============================================================

import { useEffect, useMemo, useState } from 'react';
import { NavBar } from '@/components/terminal/nav-bar';
import { StatusBar } from '@/components/terminal/status-bar';
import { PageSection, SectionNav } from '@/components/crypto/section';
import { IndicesOverview } from '@/components/stocks/indices-overview';
import { StockTable } from '@/components/stocks/stock-table';
import { StockAnalysis } from '@/components/stocks/stock-analysis';
import { StockNews } from '@/components/stocks/stock-news';
import { useStocksPage } from '@/hooks/use-stocks-page';
import { isDemoActive } from '@/lib/demo';
import { fmtClockWib } from '@/lib/format';

const SECTIONS = [
  { id: 'indices', label: 'INDEKS GLOBAL' },
  { id: 'instruments', label: 'INSTRUMEN' },
  { id: 'analysis', label: 'ANALISIS TEKNIKAL' },
  { id: 'news', label: 'BERITA SAHAM' },
];

export default function StocksPage() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);

  const s = useStocksPage(demo);

  const pageUpdatedAt = useMemo(
    () => Math.max(s.indices.at, s.stocks.at, s.candles.at, s.news.at, 0),
    [s.indices.at, s.stocks.at, s.candles.at, s.news.at],
  );
  const sourceOk = [s.indices, s.stocks, s.candles, s.news].filter((x) => x.status === 'live').length;

  const [clock, setClock] = useState<string | null>(null);
  useEffect(() => {
    const iv = setInterval(() => setClock(fmtClockWib(Date.now())), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar sticky demo={demo} ws={undefined} query="" onQuery={() => {}} onSearchEnter={() => {}} />
      <SectionNav links={SECTIONS} />

      {/* header halaman */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-edge bg-panel-2 px-3 py-2">
        <div className="flex items-baseline gap-3">
          <h1 className="font-mono text-[14px] font-bold tracking-tight text-ink">
            PASAR <span className="text-amber">SAHAM</span>
          </h1>
          <span className="font-mono text-[10px] tracking-[0.1em] text-ink-3">
            AS (NASDAQ/NYSE) · IDX INDONESIA · YAHOO/STOOQ VIA API SERVER
          </span>
        </div>
        <div className="flex items-baseline gap-4 font-mono text-[9px] tracking-[0.08em] text-ink-4">
          <span>
            SUMBER LIVE <span className="text-up">{sourceOk}/4</span>
          </span>
          <span suppressHydrationWarning>{clock ? `${clock} WIB` : '--:--:-- WIB'}</span>
        </div>
      </div>

      <main className="flex-1">
        <PageSection
          id="indices"
          title="1 · MARKET OVERVIEW — INDEKS GLOBAL"
          tone="amber"
          right={<span className="font-mono text-[9px] text-ink-4">STALE = DILAYANI DARI CACHE TERAKHIR (DITANDAI, BUKAN DISEMBUNYIKAN)</span>}
        >
          <IndicesOverview s={s} />
        </PageSection>

        <PageSection
          id="instruments"
          title="2 · INSTRUMEN SAHAM"
          tone="cyan"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              AKTIF: <span className="text-amber">{s.symbol}</span> · KLIK BARIS UNTUK ANALISIS
            </span>
          }
        >
          <StockTable s={s} />
        </PageSection>

        <PageSection
          id="analysis"
          title={`3 · ANALISIS TEKNIKAL — ${s.symbol}`}
          tone="purple"
          right={<span className="font-mono text-[9px] text-ink-4">MA · RSI · MACD · BOLLINGER · VOLUME · S/R — SEMUA DARI DATA</span>}
        >
          <StockAnalysis s={s} />
        </PageSection>

        <PageSection
          id="news"
          title="4 · BERITA SAHAM — EARNINGS · REGULASI · INSIDER · M&A"
          tone="green"
          right={<span className="font-mono text-[9px] text-ink-4">KLASIFIKASI KATA KUNCI DETERMINISTIK</span>}
        >
          <StockNews s={s} />
        </PageSection>
      </main>

      <StatusBar
        demo={demo}
        ws={demo ? 'live' : 'closed'}
        sourceOk={sourceOk}
        sourceTotal={4}
        fetchedAt={pageUpdatedAt}
      />
    </div>
  );
}
