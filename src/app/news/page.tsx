'use client';

// HALAMAN NEWS — tabel berita padat gaya terminal: filter kategori,
// pencarian, dampak (rule-based) + terjemahan judul (server).

import { useEffect, useMemo, useState } from 'react';
import { NavBar } from '@/components/terminal/nav-bar';
import { StatusBar } from '@/components/terminal/status-bar';
import { useNews } from '@/hooks/use-news';
import { isDemoActive } from '@/lib/demo';
import type { NewsCategory } from '@/lib/news';
import { fmtDateTime, fmtRelTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RefreshCw } from 'lucide-react';

const CATS: (NewsCategory | 'SEMUA')[] = ['SEMUA', 'MAKRO', 'GEOPOLITIK', 'REGULASI', 'KRIPTO'];

export default function NewsPage() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);
  const news = useNews(demo);
  const [cat, setCat] = useState<(typeof CATS)[number]>('SEMUA');
  const [q, setQ] = useState('');

  const items = useMemo(() => {
    let list = news.data?.items ?? [];
    if (cat !== 'SEMUA') list = list.filter((n) => n.category === cat);
    const s = q.trim().toLowerCase();
    if (s) {
      list = list.filter(
        (n) =>
          (n.titleId ?? '').toLowerCase().includes(s) ||
          n.title.toLowerCase().includes(s) ||
          n.source.toLowerCase().includes(s),
      );
    }
    return list;
  }, [news.data, cat, q]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar demo={demo} ws="connecting" query="" onQuery={() => {}} onSearchEnter={() => {}} />

      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-edge bg-panel-2 px-3">
        <span className="sec-head sec-head-red">NEWS WIRE</span>
        {CATS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={cn(
              'border px-2 py-[2px] font-mono text-[9px] font-semibold tracking-[0.1em]',
              cat === c ? 'border-amber bg-amber text-background' : 'border-edge text-ink-3 hover:text-ink',
            )}
          >
            {c}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="CARI JUDUL / SUMBOL…"
          aria-label="Cari berita"
          className="ml-2 w-44 bg-transparent font-mono text-[10px] tracking-[0.08em] text-ink placeholder:text-ink-4 focus:outline-none"
        />
        <div className="ml-auto flex items-center gap-3">
          {news.data && (
            <span className="tnum text-[9px] text-ink-4">
              {items.length} ITEM · UPDATE {fmtRelTime(news.data.updatedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={news.refreshNow}
            className="flex items-center gap-1 border border-edge px-2 py-[2px] font-mono text-[9px] tracking-[0.1em] text-ink-3 hover:border-amber hover:text-amber"
          >
            <RefreshCw size={10} /> REFRESH
          </button>
        </div>
      </div>

      <main className="min-h-0 flex-1">
        {news.loading && !news.data ? (
          <p className="px-3 py-4 font-mono text-[10px] tracking-[0.12em] text-ink-4">MEMUAT NEWS WIRE…</p>
        ) : news.error && !news.data ? (
          <p className="px-3 py-4 font-mono text-[10px] text-down">GAGAL MEMUAT: {news.error}</p>
        ) : (
          <div className="divide-y divide-edge/60">
            {items.map((n) => (
              <a
                key={n.id}
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block px-3 py-1.5 hover:bg-panel-2"
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="tnum shrink-0 text-[10px] text-ink-4">{fmtDateTime(n.publishedAt)}</span>
                  <span className="w-28 shrink-0 truncate font-mono text-[9px] tracking-[0.08em] text-ink-3">
                    {n.source.toUpperCase()}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 border px-1.5 font-mono text-[8px] tracking-[0.12em]',
                      n.category === 'GEOPOLITIK'
                        ? 'border-down/50 text-down'
                        : n.category === 'MAKRO'
                          ? 'border-amber/50 text-amber'
                          : n.category === 'REGULASI'
                            ? 'border-purple/50 text-purple'
                            : 'border-cyan/50 text-cyan',
                    )}
                  >
                    {n.category}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 font-mono text-[8px] tracking-[0.12em]',
                      n.impact === 'TINGGI' ? 'text-down' : n.impact === 'SEDANG' ? 'text-amber' : 'text-ink-4',
                    )}
                  >
                    DAMPAK {n.impact}
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] font-medium text-ink">{n.titleId ?? n.title}</p>
                {n.titleId && <p className="text-[10px] text-ink-4">{n.title}</p>}
                {n.excerpt && <p className="mt-0.5 max-w-4xl text-[10px] leading-snug text-ink-3">{n.excerpt}</p>}
              </a>
            ))}
            {items.length === 0 && (
              <p className="px-3 py-4 font-mono text-[10px] tracking-[0.1em] text-ink-4">
                TIDAK ADA BERITA PADA FILTER INI.
              </p>
            )}
          </div>
        )}
      </main>

      <StatusBar demo={demo} ws="connecting" sourceOk={news.data ? 1 : 0} sourceTotal={1} fetchedAt={news.data?.updatedAt ?? 0} />
    </div>
  );
}
