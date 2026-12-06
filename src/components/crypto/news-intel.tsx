'use client';

// SEKSI 7 — BERITA & MARKET INTELLIGENCE:
//   • filter per aset (kata kunci deterministik pada judul)
//   • distribusi kategori & dampak dalam % — KATEGORI TERBESAR ditandai
//     amber (tanpa klaim sentimen buy/sell yang tidak bisa dibuktikan)
//   • status sumber RSS transparan (ok/count per sumber)

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtRelTime } from '@/lib/format';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useCryptoPage } from '@/hooks/use-crypto-page';

type CryptoPage = ReturnType<typeof useCryptoPage>;

const ASSETS: { key: string; label: string; words: string[] }[] = [
  { key: 'ALL', label: 'SEMUA', words: [] },
  { key: 'BTC', label: 'BTC', words: ['bitcoin', 'btc'] },
  { key: 'ETH', label: 'ETH', words: ['ethereum', 'ether', 'eth'] },
  { key: 'SOL', label: 'SOL', words: ['solana', 'sol '] },
  { key: 'XRP', label: 'XRP', words: ['xrp', 'ripple'] },
  { key: 'BNB', label: 'BNB', words: ['bnb', 'binance coin'] },
  { key: 'DOGE', label: 'DOGE', words: ['dogecoin', 'doge '] },
];

export function NewsIntel({ t }: { t: CryptoPage }) {
  const [asset, setAsset] = useState('ALL');
  const news = t.news.data;

  const filtered = useMemo(() => {
    if (!news) return [];
    const def = ASSETS.find((a) => a.key === asset) ?? ASSETS[0];
    if (def.words.length === 0) return news.items;
    return news.items.filter((n) => {
      const hay = `${n.title} ${n.titleId ?? ''}`.toLowerCase();
      return def.words.some((w) => hay.includes(w));
    });
  }, [news, asset]);

  // distribusi kategori (rule-based server) dalam %
  const dist = useMemo(() => {
    if (!news) return null;
    const cats = { MAKRO: 0, GEOPOLITIK: 0, REGULASI: 0, KRIPTO: 0 } as Record<string, number>;
    const imp = { TINGGI: 0, SEDANG: 0, RENDAH: 0 } as Record<string, number>;
    for (const n of news.items) {
      cats[n.category] = (cats[n.category] ?? 0) + 1;
      imp[n.impact] = (imp[n.impact] ?? 0) + 1;
    }
    const total = news.items.length || 1;
    const catPct = Object.entries(cats).map(([k, v]) => ({ k, pct: (v / total) * 100, n: v }));
    const impPct = Object.entries(imp).map(([k, v]) => ({ k, pct: (v / total) * 100, n: v }));
    const topCat = catPct.reduce((a, b) => (b.pct > a.pct ? b : a), catPct[0]);
    return { catPct, impPct, topCat, total: news.items.length };
  }, [news]);

  return (
    <div className="grid gap-0 lg:grid-cols-[280px_1fr]">
      {/* intel ringan: distribusi + sumber */}
      <div className="min-w-0 border-b border-edge px-3 py-2 lg:border-b-0 lg:border-r">
        <h3 className="sec-head sec-head-cyan mb-1">DISTRIBUSI KATEGORI (RULE-BASED)</h3>
        {dist ? (
          <>
            {dist.catPct.map((c) => (
              <div key={c.k} className="kv">
                <span className={cn('k', c.k === dist.topCat.k && 'text-amber')}>
                  {c.k === dist.topCat.k ? '▲ ' : ''}{c.k}
                </span>
                <span className={cn('tnum text-[11px]', c.k === dist.topCat.k ? 'font-semibold text-amber' : 'text-ink-2')}>
                  {c.n} · {c.pct.toFixed(0)}%
                </span>
              </div>
            ))}
            <h3 className="sec-head sec-head-amber mb-1 mt-3">DAMPAK (KATA KUNCI)</h3>
            {dist.impPct.map((c) => (
              <div key={c.k} className="kv">
                <span className="k">{c.k}</span>
                <span className="tnum text-[11px] text-ink-2">{c.n} · {c.pct.toFixed(0)}%</span>
              </div>
            ))}
            <p className="mt-2 font-mono text-[8px] leading-relaxed text-ink-4">
              TANPA KLAIM SENTIMEN: arah beli/jual dari judul tidak bisa dibuktikan secara objektif — yang ditampilkan hanya
              distribusi kategori/dampak dari klasifikasi kata kunci deterministik.
            </p>
            <h3 className="sec-head sec-head-dim mb-1 mt-3">STATUS SUMBER RSS</h3>
            {news?.sources.map((s) => (
              <div key={s.name} className="kv">
                <span className="k">{s.name}</span>
                <span className={cn('tnum text-[10px]', s.ok ? 'text-up' : 'text-down')}>{s.ok ? `${s.count} ITEM` : 'GAGAL'}</span>
              </div>
            ))}
            {news?.translated !== undefined && news.translated > 0 && (
              <p className="mt-1 font-mono text-[8px] text-ink-4">{news.translated} JUDUL DITERJEMAHKAN (LLM SERVER)</p>
            )}
          </>
        ) : (
          <p className="font-mono text-[10px] text-ink-4">
            {t.news.loading ? 'MEMUAT BERITA…' : 'BERITA TIDAK TERSEDIA (SUMBER RSS GAGAL / OFFLINE)'}
          </p>
        )}
      </div>

      {/* daftar */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
          <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">ASET</span>
          {ASSETS.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => setAsset(a.key)}
              className={cn(
                'font-mono text-[9px] tracking-[0.1em]',
                asset === a.key ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
              )}
            >
              {a.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <span className="font-mono text-[9px] text-ink-4">{filtered.length} ITEM</span>
            <StatusPill status={t.news.data ? 'live' : t.news.loading ? 'connecting' : 'error'} />
            <UpdatedAt at={news?.updatedAt ?? 0} status={t.news.data ? 'live' : t.news.loading ? 'connecting' : 'error'} />
          </span>
        </div>
        <div className="max-h-[460px] overflow-auto custom-scroll divide-y divide-edge/60">
          {filtered.map((n) => (
            <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-3 px-3 py-1.5 hover:bg-panel-2">
              <span className="tnum w-14 shrink-0 text-[9px] text-ink-4">{fmtRelTime(n.publishedAt)}</span>
              <span className="w-24 shrink-0 truncate font-mono text-[9px] tracking-[0.08em] text-ink-4">{n.source.toUpperCase()}</span>
              <span
                className={cn(
                  'w-20 shrink-0 border px-1 text-center font-mono text-[8px] tracking-[0.1em]',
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
              <span className={cn('w-14 shrink-0 font-mono text-[8px]', n.impact === 'TINGGI' ? 'text-down' : n.impact === 'SEDANG' ? 'text-amber' : 'text-ink-4')}>
                {n.impact === 'TINGGI' ? '▲ TINGGI' : n.impact === 'SEDANG' ? '▶ SEDANG' : '▼ RENDAH'}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink-2" title={n.excerpt}>
                {n.titleId ?? n.title}
              </span>
            </a>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-3 font-mono text-[10px] tracking-[0.08em] text-ink-4">
              TIDAK ADA BERITA {asset !== 'ALL' ? `UNTUK ${asset} ` : ''}DALAM DAFTAR SAAT INI.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
