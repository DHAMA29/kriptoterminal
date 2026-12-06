'use client';

// SEKSI SAHAM 4 — BERITA SAHAM: earnings, regulasi, insider, M&A.
// Filter kategori + ticker chip. Sumber RSS Yahoo/MarketWatch/CNBC via
// /api/stock-news. Kategori rule-based deterministik (kata kunci).

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtRelTime } from '@/lib/format';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useStocksPage } from '@/hooks/use-stocks-page';
import type { StockNewsCat } from '@/lib/stocks';

type StocksPage = ReturnType<typeof useStocksPage>;

const CATS: (StockNewsCat | 'ALL')[] = ['ALL', 'EARNINGS', 'REGULASI', 'INSIDER', 'M&A', 'KORPORAT'];

const CAT_CLASS: Record<StockNewsCat, string> = {
  EARNINGS: 'border-up/50 text-up',
  REGULASI: 'border-down/50 text-down',
  INSIDER: 'border-purple/50 text-purple',
  'M&A': 'border-amber/50 text-amber',
  KORPORAT: 'border-cyan/50 text-cyan',
};

export function StockNews({ s }: { s: StocksPage }) {
  const [cat, setCat] = useState<StockNewsCat | 'ALL'>('ALL');
  const items = s.news.data?.items ?? [];

  const filtered = useMemo(() => (cat === 'ALL' ? items : items.filter((n) => n.category === cat)), [items, cat]);
  // distribusi + kategori terbesar
  const dist = useMemo(() => {
    if (items.length === 0) return null;
    const counts = new Map<string, number>();
    for (const n of items) counts.set(n.category, (counts.get(n.category) ?? 0) + 1);
    const arr = [...counts.entries()].map(([k, v]) => ({ k, v, pct: (v / items.length) * 100 }));
    const top = arr.reduce((a, b) => (b.v > a.v ? b : a));
    return { arr, top };
  }, [items]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">KATEGORI</span>
        {CATS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={cn(
              'font-mono text-[9px] tracking-[0.1em]',
              cat === c ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
            )}
          >
            {c === 'ALL' ? 'SEMUA' : c}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2">
          <span className="font-mono text-[9px] text-ink-4">{filtered.length} ITEM</span>
          <StatusPill status={s.news.status} />
          <UpdatedAt at={s.news.at} status={s.news.status} />
        </span>
      </div>

      {dist && (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-b border-edge px-3 py-1.5 font-mono text-[9px] text-ink-4">
          {dist.arr.map((c) => (
            <span key={c.k} className={c.k === dist.top.k ? 'font-semibold text-amber' : ''}>
              {c.k === dist.top.k ? '▲ ' : ''}
              {c.k} {c.pct.toFixed(0)}%
            </span>
          ))}
          <span className="text-ink-4">· KATEGORI TERBESAR: {dist.top.k} ({dist.top.pct.toFixed(0)}%)</span>
        </div>
      )}

      <div className="max-h-[400px] overflow-auto custom-scroll divide-y divide-edge/60">
        {filtered.map((n) => (
          <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-3 px-3 py-1.5 hover:bg-panel-2">
            <span className="tnum w-14 shrink-0 text-[9px] text-ink-4">{fmtRelTime(n.publishedAt)}</span>
            <span className="w-24 shrink-0 truncate font-mono text-[9px] tracking-[0.08em] text-ink-4">{n.source.toUpperCase()}</span>
            <span className={cn('w-20 shrink-0 border px-1 text-center font-mono text-[8px] tracking-[0.1em]', CAT_CLASS[n.category])}>{n.category}</span>
            {n.tickers.length > 0 && (
              <span className="w-20 shrink-0 truncate font-mono text-[8px] text-amber">{n.tickers.join(' ')}</span>
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] text-ink-2" title={n.excerpt}>
              {n.title}
            </span>
          </a>
        ))}
        {filtered.length === 0 && (
          <p className="px-3 py-3 font-mono text-[10px] tracking-[0.08em] text-ink-4">
            {s.news.status === 'connecting' ? 'MEMUAT BERITA SAHAM…' : 'BERITA TIDAK TERSEDIA (SEMUA FEED RSS GAGAL)'}
          </p>
        )}
      </div>

      {s.news.data && s.news.data.sources.some((x) => !x.ok) && (
        <p className="border-t border-edge px-3 py-1 font-mono text-[9px] text-amber">
          FEED GAGAL: {s.news.data.sources.filter((x) => !x.ok).map((x) => x.name).join(' · ')} — item dari feed mati tidak diganti sumber lain palsu.
        </p>
      )}
    </div>
  );
}
