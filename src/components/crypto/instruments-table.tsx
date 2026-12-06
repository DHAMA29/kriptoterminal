'use client';

// SEKSI 2 — INSTRUMEN (tabel penuh): harga live, 24j%, volume, mcap,
// OI (6 aset utama), funding 8j. Sort kolom, cari simbol, dan penanda
// PERGERAKAN TERBESAR (|24h%| paling besar di tampilan — "persentase
// terbesar" ditonjolkan). Baris kosong menampilkan '—' (bukan 0).

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { baseAsset, fmtNum, fmtPct, fmtPrice, fmtUsd } from '@/lib/format';
import { isNum, useNow } from '@/lib/conn';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useCryptoPage } from '@/hooks/use-crypto-page';

type CryptoPage = ReturnType<typeof useCryptoPage>;

type SortKey = 'vol' | 'chg' | 'mcap' | 'oi' | 'sym' | 'fund';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'vol', label: 'VOLUME' },
  { key: 'chg', label: '24H %' },
  { key: 'mcap', label: 'MCAP' },
  { key: 'oi', label: 'OI' },
  { key: 'fund', label: 'FUNDING' },
  { key: 'sym', label: 'SIMBOL' },
];

interface Row {
  symbol: string;
  base: string;
  price: number;
  changePct: number;
  volumeUsd: number;
  high: number;
  low: number;
  funding: number | null;
  oiUsd: number | null;
  mcapUsd: number | null;
  capRank: number | null;
}

export function InstrumentsTable({
  t,
  onSelect,
  updatedAt,
}: {
  t: CryptoPage;
  onSelect: (s: string) => void;
  updatedAt: number;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('vol');
  const [topN, setTopN] = useState(50);
  useNow(5000);

  const rows = useMemo(() => {
    const q = query.trim().toUpperCase();
    let list: Row[] = t.instruments
      .filter((i) => isNum(i.price) && i.price > 0)
      .filter((i) => (q ? i.symbol.includes(q) : true));
    switch (sort) {
      case 'vol':
        list = list.slice().sort((a, b) => b.volumeUsd - a.volumeUsd);
        break;
      case 'chg':
        list = list.slice().sort((a, b) => b.changePct - a.changePct);
        break;
      case 'mcap':
        list = list.slice().sort((a, b) => (b.mcapUsd ?? 0) - (a.mcapUsd ?? 0));
        break;
      case 'oi':
        list = list.slice().sort((a, b) => (b.oiUsd ?? 0) - (a.oiUsd ?? 0));
        break;
      case 'fund':
        list = list.slice().sort((a, b) => (b.funding ?? -9) - (a.funding ?? -9));
        break;
      case 'sym':
        list = list.slice().sort((a, b) => a.symbol.localeCompare(b.symbol));
        break;
    }
    const shown = list.slice(0, topN);
    // persentase terbesar di tampilan (absolute 24h%)
    let maxRow: Row | null = null;
    for (const r of shown) if (!maxRow || Math.abs(r.changePct) > Math.abs(maxRow.changePct)) maxRow = r;
    return { shown, maxRow, total: list.length };
  }, [t.instruments, query, sort, topN]);

  return (
    <div>
      {/* kontrol */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          placeholder="CARI SIMBOL…"
          aria-label="Cari simbol instrumen"
          className="w-36 bg-transparent font-mono text-[10px] tracking-[0.08em] text-ink placeholder:text-ink-4 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] tracking-[0.1em] text-ink-4">URUT</span>
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSort(s.key)}
              className={cn(
                'font-mono text-[9px] tracking-[0.1em] uppercase',
                sort === s.key ? 'text-amber' : 'text-ink-4 hover:text-ink-2',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {[25, 50, 100].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTopN(n)}
              className={cn(
                'border px-1.5 font-mono text-[9px] tracking-[0.08em]',
                topN === n ? 'border-amber/60 text-amber' : 'border-edge text-ink-4 hover:text-ink-2',
              )}
            >
              TOP {n}
            </button>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-3">
          <span className="font-mono text-[9px] text-ink-4">{rows.total} SIMBOL</span>
          <StatusPill status={t.tickers.status} />
          <UpdatedAt at={updatedAt} status={t.tickers.status} />
        </span>
      </div>

      {/* tabel */}
      <div className="max-h-[520px] overflow-auto custom-scroll">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-panel-2">
            <tr className="font-mono text-[8px] tracking-[0.12em] text-ink-4">
              <th className="px-2 py-1.5 text-left">#</th>
              <th className="px-2 py-1.5 text-left">SIMBOL</th>
              <th className="px-2 py-1.5 text-right">HARGA</th>
              <th className="px-2 py-1.5 text-right">24H %</th>
              <th className="px-2 py-1.5 text-right">VOLUME 24J</th>
              <th className="hidden px-2 py-1.5 text-right md:table-cell">MARKET CAP</th>
              <th className="hidden px-2 py-1.5 text-right sm:table-cell">OI (USD)</th>
              <th className="px-2 py-1.5 text-right">FUNDING 8J</th>
              <th className="px-2 py-1.5 text-right">HIGH / LOW 24J</th>
              <th className="px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {rows.shown.map((r, i) => {
              const isMax = rows.maxRow?.symbol === r.symbol;
              const selected = t.symbol === r.symbol;
              return (
                <tr
                  key={r.symbol}
                  className={cn(
                    'cursor-pointer border-b border-edge/50 text-[11px] leading-5 hover:bg-panel-2',
                    selected && 'bg-panel-2',
                  )}
                  onClick={() => onSelect(r.symbol)}
                >
                  <td className="tnum px-2 text-ink-4">{i + 1}</td>
                  <td className="px-2">
                    <span className={cn('font-mono text-[11px] font-semibold', selected ? 'text-amber' : 'text-ink')}>
                      {baseAsset(r.symbol)}
                    </span>
                    <span className="ml-1 font-mono text-[9px] text-ink-4">PERP</span>
                    {isMax && (
                      <span className="ml-2 border border-amber/60 px-1 font-mono text-[8px] tracking-[0.08em] text-amber">
                        ▲ TERBESAR {fmtNum(Math.abs(r.changePct), 2)}%
                      </span>
                    )}
                  </td>
                  <td className="tnum px-2 text-right text-ink">{fmtPrice(r.price)}</td>
                  <td className={cn('tnum px-2 text-right font-semibold', r.changePct >= 0 ? 'text-up' : 'text-down')}>
                    {fmtPct(r.changePct)}
                  </td>
                  <td className="tnum px-2 text-right text-ink-2">{fmtUsd(r.volumeUsd, 1)}</td>
                  <td className="tnum hidden px-2 text-right md:table-cell">
                    {r.mcapUsd !== null ? (
                      <span className="text-ink-2">
                        {fmtUsd(r.mcapUsd, 1)}
                        {r.capRank !== null && <span className="ml-1 text-ink-4">#{r.capRank}</span>}
                      </span>
                    ) : (
                      <span className="text-ink-4">—</span>
                    )}
                  </td>
                  <td className="tnum hidden px-2 text-right sm:table-cell">
                    {r.oiUsd !== null ? <span className="text-ink-2">{fmtUsd(r.oiUsd, 1)}</span> : <span className="text-ink-4">—</span>}
                  </td>
                  <td className={cn('tnum px-2 text-right', r.funding === null ? 'text-ink-4' : r.funding >= 0 ? 'text-up' : 'text-down')}>
                    {r.funding === null ? '—' : fmtPct(r.funding * 100, 4)}
                  </td>
                  <td className="tnum hidden px-2 text-right text-ink-4 lg:table-cell">
                    {fmtPrice(r.low)} – {fmtPrice(r.high)}
                  </td>
                  <td className="px-2 text-right">
                    {selected && <span className="font-mono text-[8px] tracking-[0.1em] text-amber">AKTIF ▸</span>}
                  </td>
                </tr>
              );
            })}
            {rows.shown.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-4 text-center font-mono text-[10px] tracking-[0.1em] text-ink-4">
                  {t.tickers.status === 'connecting' ? 'MENGHUBUNGKAN KE BINANCE…' : 'DATA UNAVAILABLE — TICKER BINANCE TIDAK MERESPONS'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="border-t border-edge px-3 py-1 font-mono text-[9px] leading-relaxed text-ink-4">
        OI hanya dihitung untuk 6 aset utama (BTC, ETH, SOL, BNB, XRP, DOGE) — simbol lain menampilkan '—', bukan 0. Market cap dari
        CoinGecko untuk koin terpetakan. Klik baris untuk memakai simbol di panel Order Book, L/S &amp; Peta Likuidasi.
      </p>
    </div>
  );
}
