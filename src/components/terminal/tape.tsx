'use client';

// Ticker tape berjalan di bawah navigasi: harga top simbol, F&G, dan judul
// berita dampak tinggi. Hover = jeda. Konten digandakan untuk loop mulus.

import type { Fng, TickerAll } from '@/lib/binance';
import { baseAsset, fmtPrice, isStablePair } from '@/lib/format';
import type { NewsPayload } from '@/hooks/use-news';

function Chg({ v }: { v: number }) {
  return <span className={`tnum ${v > 0 ? 'text-up' : v < 0 ? 'text-down' : 'text-ink-3'}`}>{v > 0 ? '+' : ''}{v.toFixed(2)}%</span>;
}

export function TickerTape({
  tickers,
  fng,
  news,
}: {
  tickers: TickerAll[];
  fng: { value: number } | null;
  news: NewsPayload | null;
}) {
  const top = tickers
    .slice()
    .filter((t) => !isStablePair(t.symbol))
    .sort((a, b) => b.quoteVolume - a.quoteVolume)
    .slice(0, 12);
  const flash = (news?.items ?? []).filter((n) => n.impact === 'TINGGI').slice(0, 4);

  const items: React.ReactNode[] = [];
  for (const t of top) {
    items.push(
      <span key={`t-${t.symbol}`} className="inline-flex items-baseline gap-1.5 px-3">
        <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-ink-2">{baseAsset(t.symbol)}</span>
        <span className="tnum text-[10px] text-ink">{fmtPrice(t.lastPrice)}</span>
        <Chg v={t.changePct} />
      </span>,
    );
  }
  if (fng) {
    items.push(
      <span key="fng" className="inline-flex items-baseline gap-1.5 px-3">
        <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-amber">F&amp;G</span>
        <span className="tnum text-[10px] text-ink">{fng.value}</span>
      </span>,
    );
  }
  for (const n of flash) {
    items.push(
      <span key={`n-${n.id}`} className="inline-flex items-baseline gap-1.5 px-3">
        <span className="font-mono text-[9px] font-semibold tracking-[0.1em] text-down">NEWS</span>
        <span className="max-w-[420px] truncate text-[10px] text-ink-2" title={n.titleId ?? n.title}>
          {n.titleId ?? n.title}
        </span>
      </span>,
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex h-6 shrink-0 items-center border-b border-edge bg-background px-3 font-mono text-[10px] text-ink-4">
        MENUNGGU DATA PASAR…
      </div>
    );
  }

  return (
    <div className="h-6 shrink-0 overflow-hidden border-b border-edge bg-background">
      <div className="tape-track h-full items-center">
        {items}
        {items.map((el, i) => (
          <span key={`dup-${i}`} className="contents">
            {el}
          </span>
        ))}
      </div>
    </div>
  );
}
