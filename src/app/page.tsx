'use client';

// ============================================================
// SKANDINAVIA PROJECT — HALAMAN UTAMA (Terminal Dashboard)
// ------------------------------------------------------------
// Layout multi-panel ala Bloomberg/Eikon:
//   NAV atas + ticker tape
//   KIRI   : watchlist · pasar global · Fear & Greed · trending
//   TENGAH : chart candlestick (1m–1W) + RSI + MACD
//   KANAN  : skor komposit · faktor · teknikal · R/R · probabilitas · berita
//   BAWAH  : order book · trades · derivatif · likuidasi · statistik · berita
//   STATUS : koneksi & sumber data
// Panel kiri/kanan/bawah bisa diresize (drag), tersimpan di localStorage.
// ============================================================

import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChartPanel } from '@/components/terminal/chart-panel';
import { BottomPanel } from '@/components/terminal/bottom-panel';
import { LeftPanel } from '@/components/terminal/left-panel';
import { NavBar } from '@/components/terminal/nav-bar';
import { RightPanel } from '@/components/terminal/right-panel';
import { StatusBar } from '@/components/terminal/status-bar';
import { HResizer, VResizer } from '@/components/terminal/resizer';
import { TickerTape } from '@/components/terminal/tape';
import { useTerminal } from '@/hooks/use-terminal';
import { isDemoActive } from '@/lib/demo';
import { analysisTf } from '@/lib/binance';
import { clampNum } from '@/lib/format';

const LS_KEY = 'skandinavia.layout';

interface Layout {
  leftW: number;
  rightW: number;
  bottomH: number;
}

const DEFAULT_LAYOUT: Layout = { leftW: 252, rightW: 322, bottomH: 230 };

export default function TerminalPage() {
  return (
    <Suspense>
      <TerminalInner />
    </Suspense>
  );
}

function TerminalInner() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);

  const t = useTerminal(demo);
  const searchParams = useSearchParams();

  // dukung deep-link simbol dari pencari navbar halaman lain: /?sym=ETHUSDT
  useEffect(() => {
    const s = searchParams.get('sym');
    if (s) t.setSymbol(s.toUpperCase());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);

  // muat layout tersimpan setelah mount (hindari mismatch SSR)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) setLayout({ ...DEFAULT_LAYOUT, ...(JSON.parse(raw) as Partial<Layout>) });
      } catch {
        // abaikan
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const persist = useCallback((next: Layout) => {
    setLayout(next);
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(next));
    } catch {
      // abaikan
    }
  }, []);

  // notional OI terakhir (OI base × harga) untuk header chart
  const oiUsd = useMemo(() => {
    if (t.oiHist.length === 0 || t.candles.length === 0) return null;
    return t.oiHist[t.oiHist.length - 1].value;
  }, [t.oiHist, t.candles.length]);

  const atf = analysisTf(t.tf);

  return (
    <div className="flex flex-col bg-background lg:h-screen lg:overflow-hidden">
      <NavBar demo={demo} ws={t.liq.status} onPickSymbol={t.setSymbol} />
      <TickerTape tickers={t.tickersAll} fng={t.fng} news={t.news} />

      {/* AREA PANEL UTAMA */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <LeftPanel
          className="w-full lg:hidden"
          tickers={t.tickersAll}
          global={t.global}
          fng={t.fng}
          symbol={t.symbol}
          onSelect={t.setSymbol}
        />

        {/* desktop: panel kiri ber-lebar tetap + resizer */}
        <div className="hidden lg:flex lg:min-h-0 lg:flex-col" style={{ width: layout.leftW }}>
          <LeftPanel
            className="h-full w-full"
            tickers={t.tickersAll}
            global={t.global}
            fng={t.fng}
            symbol={t.symbol}
            onSelect={t.setSymbol}
          />
        </div>
        <VResizer
          onDelta={(dx) =>
            persist({ ...layout, leftW: clampNum(layout.leftW + dx, 190, 420) })
          }
        />

        <div className="flex min-h-0 flex-1 flex-col">
          <ChartPanel
            symbol={t.symbol}
            tf={t.tf}
            onTf={t.setTf}
            candles={t.candles}
            ticker={t.ticker}
            premium={t.premium}
            oiUsd={oiUsd}
            loading={t.loadingChart}
          />
        </div>

        <VResizer
          onDelta={(dx) =>
            persist({ ...layout, rightW: clampNum(layout.rightW - dx, 240, 520) })
          }
        />
        <div className="hidden lg:flex lg:min-h-0 lg:flex-col" style={{ width: layout.rightW }}>
          <RightPanel
            className="h-full w-full"
            composite={t.composite}
            candles={t.candles}
            tf={t.tf}
            atf={atf}
            fng={t.fng}
            news={t.news}
          />
        </div>
        {/* mobile: panel kanan di bawah chart */}
        <div className="lg:hidden">
          <RightPanel
            className="w-full"
            composite={t.composite}
            candles={t.candles}
            tf={t.tf}
            atf={atf}
            fng={t.fng}
            news={t.news}
          />
        </div>
      </div>

      <HResizer
        onDelta={(dy) => persist({ ...layout, bottomH: clampNum(layout.bottomH - dy, 140, 460) })}
      />

      <div className="hidden lg:flex" style={{ height: layout.bottomH }}>
        <BottomPanel
          className="h-full w-full"
          symbol={t.symbol}
          tf={t.tf}
          depth={t.depth}
          trades={t.trades}
          premium={t.premium}
          fundingHist={t.fundingHist}
          oiHist={t.oiHist}
          topLs={t.topLs}
          globalLs={t.globalLs}
          taker={t.taker}
          candles={t.candles}
          ticker={t.ticker}
          liq={t.liq}
          news={t.news}
          newsLoading={t.newsLoading}
        />
      </div>
      <div className="flex h-[360px] flex-col lg:hidden">
        <BottomPanel
          className="h-full w-full"
          symbol={t.symbol}
          tf={t.tf}
          depth={t.depth}
          trades={t.trades}
          premium={t.premium}
          fundingHist={t.fundingHist}
          oiHist={t.oiHist}
          topLs={t.topLs}
          globalLs={t.globalLs}
          taker={t.taker}
          candles={t.candles}
          ticker={t.ticker}
          liq={t.liq}
          news={t.news}
          newsLoading={t.newsLoading}
        />
      </div>

      <StatusBar
        demo={demo}
        ws={t.liq.status}
        sourceOk={t.sourceOk}
        sourceTotal={t.sourceTotal}
        fetchedAt={t.fetchedAt}
      />
    </div>
  );
}
