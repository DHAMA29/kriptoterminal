'use client';

// HALAMAN SCANNER — analisa derivatif per-coin (tahap pengembangan berikutnya:
// screener multi-coin, heatmap funding, alert). Saat ini: skor komposit satu
// simbol + faktor kontribusi + grafik + likuidasi real-time simbol terpilih.

import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { DemoBanner } from '@/components/demo-banner';
import { SiteHeader } from '@/components/site-header';
import { FactorTable } from '@/components/dashboard/factor-table';
import { Header } from '@/components/dashboard/header';
import { LiquidationPanel } from '@/components/dashboard/liquidation-panel';
import { MarketCards } from '@/components/dashboard/market-cards';
import { Methodology } from '@/components/dashboard/methodology';
import { PriceChart } from '@/components/dashboard/price-chart';
import { ScoreGauge } from '@/components/dashboard/score-gauge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useLiquidations } from '@/hooks/use-liquidations';
import { useFng, useMarketData } from '@/hooks/use-market-data';
import { TIMEFRAMES, type Timeframe } from '@/lib/binance';
import { isDemoActive } from '@/lib/demo';

export default function ScannerPage() {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [tf, setTf] = useState<Timeframe>('15m');
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);

  const liq = useLiquidations(symbol, demo);
  const liqAgg = useMemo(() => liq.windows.find((w) => w.key === tf), [liq.windows, tf]);
  const { snap, composite, loading, refreshIn, refreshNow } = useMarketData(symbol, tf, demo, liqAgg);
  const fng = useFng(demo);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader demo={demo} ws={liq.status} />
      {demo && <DemoBanner />}

      <Header
        symbol={symbol}
        onSymbol={setSymbol}
        ticker={snap?.ticker ?? null}
        fng={fng}
        refreshIn={refreshIn}
        onRefresh={refreshNow}
        loading={loading}
        errors={snap?.errors ?? []}
        fetchedAt={snap?.fetchedAt ?? null}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-3 px-4 py-3">
        {/* Catatan tahap pengembangan */}
        <div className="flex items-center gap-2 border border-edge bg-panel px-3 py-2 text-[11px] text-ink-2">
          <Info size={13} className="shrink-0 text-amber" />
          Halaman scanner &amp; analisa crypto — pengembangan tahap berikutnya. Saat ini berisi
          analisis derivatif satu simbol (skor komposit deterministik, kontribusi tiap faktor,
          likuidasi). Berikutnya: screener multi-coin &amp; alert.
        </div>

        {/* Tab timeframe */}
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={tf} onValueChange={(v) => setTf(v as Timeframe)}>
            <TabsList
              aria-label="Pilih timeframe analisis"
              className="h-8 gap-0.5 rounded border border-edge bg-panel p-0.5"
            >
              {TIMEFRAMES.map((t) => (
                <TabsTrigger
                  key={t}
                  value={t}
                  className="h-7 rounded-[4px] border-none px-3 font-mono text-[11px] text-ink-3 shadow-none data-[state=active]:bg-panel-2 data-[state=active]:text-ink"
                >
                  {t}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <span className="text-[11px] text-ink-4">
            rentang trading futures 15 menit – 1 hari · skor dihitung ulang per timeframe
          </span>
        </div>

        {/* Skor + grafik */}
        <div className="grid gap-3 lg:grid-cols-5">
          <div className="min-w-0 lg:col-span-2">
            <ScoreGauge composite={composite} tf={tf} />
          </div>
          <div className="min-w-0 lg:col-span-3">
            {!snap && loading ? (
              <Skeleton className="h-[350px] w-full rounded border-edge bg-panel" />
            ) : (
              <PriceChart
                candles={snap?.candles ?? []}
                symbol={symbol}
                tf={tf}
                changePct={snap?.ticker?.changePct ?? null}
              />
            )}
          </div>
        </div>

        {/* Faktor & kontribusi */}
        <FactorTable composite={composite} />

        {/* Kartu pasar */}
        <MarketCards snap={snap} composite={composite} tf={tf} fng={fng} />

        {/* Liquidasi */}
        <LiquidationPanel
          windows={liq.windows}
          feed={liq.feed}
          status={liq.status}
          symbol={symbol}
          openedAt={liq.openedAt}
        />

        {/* Metodologi */}
        <Methodology />
      </main>

      <footer className="mt-auto border-t border-edge">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[10px] text-ink-4">
          <span>
            Data: Binance Futures API publik (tanpa API key) · Fear &amp; Greed: alternative.me
          </span>
          <span>
            Refresh 30 dtk · Algoritma deterministik z-score + tanh ·{' '}
            <b className="text-ink-3">Bukan nasihat keuangan</b>
          </span>
        </div>
      </footer>
    </div>
  );
}
