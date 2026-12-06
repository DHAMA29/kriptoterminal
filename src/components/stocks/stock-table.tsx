'use client';

// SEKSI SAHAM 2 — INSTRUMEN SAHAM (US + IDX):
// harga, 24j%, volume, high/low + kolom P/E, EPS, DIV YIELD yang SELALU
// "DATA UNAVAILABLE" (Yahoo endpoint publik tidak menyediakannya tanpa
// key — transparan, bukan 0). Pemfilter bursa, pencarian, urut kolom,
// penanda PERGERAKAN TERBESAR. Klik baris → analisis teknikal di bawah.

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtNum, fmtPct, fmtPrice } from '@/lib/format';
import { isNum } from '@/lib/conn';
import { StatusPill, UpdatedAt, UnavailableNote } from '@/components/terminal/status';
import type { useStocksPage } from '@/hooks/use-stocks-page';
import type { StockRow } from '@/lib/stocks';

type StocksPage = ReturnType<typeof useStocksPage>;

type Ex = 'ALL' | 'US' | 'IDX';
type SortKey = 'sym' | 'chg' | 'vol' | 'px';

export function StockTable({ s }: { s: StocksPage }) {
  const [ex, setEx] = useState<Ex>('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('sym');

  const rows = useMemo(() => {
    let list = (s.stocks.data?.rows ?? []).filter((r) => (ex === 'ALL' ? true : r.exchange === ex));
    const q = query.trim().toUpperCase();
    if (q) list = list.filter((r) => r.symbol.includes(q) || r.name.toUpperCase().includes(q));
    switch (sort) {
      case 'chg':
        list = list.slice().sort((a, b) => (b.changePct ?? -9) - (a.changePct ?? -9));
        break;
      case 'vol':
        list = list.slice().sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
        break;
      case 'px':
        list = list.slice().sort((a, b) => (b.last ?? 0) - (a.last ?? 0));
        break;
      case 'sym':
        list = list.slice().sort((a, b) => a.symbol.localeCompare(b.symbol));
        break;
    }
    return list;
  }, [s.stocks.data, ex, query, sort]);

  const maxRow = useMemo(() => {
    let best: StockRow | null = null;
    for (const r of rows) {
      if (r.changePct === null) continue;
      if (!best || Math.abs(r.changePct) > Math.abs(best.changePct ?? 0)) best = r;
    }
    return best;
  }, [rows]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          placeholder="CARI SAHAM…"
          aria-label="Cari saham"
          className="w-36 bg-transparent font-mono text-[10px] tracking-[0.08em] text-ink placeholder:text-ink-4 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] tracking-[0.1em] text-ink-4">BURSA</span>
          {(['ALL', 'US', 'IDX'] as Ex[]).map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEx(e)}
              className={cn('font-mono text-[9px] tracking-[0.1em]', ex === e ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2')}
            >
              {e === 'ALL' ? 'SEMUA' : e === 'US' ? 'AS (NASDAQ/NYSE)' : 'IDX (INDONESIA)'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] tracking-[0.1em] text-ink-4">URUT</span>
          {(
            [
              ['sym', 'SIMBOL'],
              ['chg', '24H %'],
              ['vol', 'VOLUME'],
              ['px', 'HARGA'],
            ] as [SortKey, string][]
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSort(k)}
              className={cn('font-mono text-[9px] tracking-[0.1em] uppercase', sort === k ? 'text-amber' : 'text-ink-4 hover:text-ink-2')}
            >
              {l}
            </button>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-3">
          <span className="font-mono text-[9px] text-ink-4">{rows.length} SIMBOL</span>
          <StatusPill status={s.stocks.status} />
          <UpdatedAt at={s.stocks.at} status={s.stocks.status} />
        </span>
      </div>

      <div className="max-h-[460px] overflow-auto custom-scroll">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-panel-2">
            <tr className="font-mono text-[8px] tracking-[0.12em] text-ink-4">
              <th className="px-2 py-1.5 text-left">SIMBOL</th>
              <th className="px-2 py-1.5 text-left">NAMA</th>
              <th className="px-2 py-1.5 text-right">HARGA</th>
              <th className="px-2 py-1.5 text-right">24H %</th>
              <th className="px-2 py-1.5 text-right">VOLUME</th>
              <th className="hidden px-2 py-1.5 text-right sm:table-cell">HIGH / LOW</th>
              <th className="px-2 py-1.5 text-right">P/E</th>
              <th className="px-2 py-1.5 text-right">EPS</th>
              <th className="px-2 py-1.5 text-right">DIV YLD</th>
              <th className="px-2 py-1.5 text-right">SUMBER</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.symbol}
                onClick={() => s.setSymbol(r.symbol)}
                className={cn(
                  'cursor-pointer border-b border-edge/50 text-[11px] leading-5 hover:bg-panel-2',
                  s.symbol === r.symbol && 'bg-panel-2',
                )}
              >
                <td className="px-2">
                  <span className={cn('font-mono text-[11px] font-semibold', s.symbol === r.symbol ? 'text-amber' : 'text-ink')}>{r.symbol}</span>
                  {maxRow?.symbol === r.symbol && (
                    <span className="ml-2 border border-amber/60 px-1 font-mono text-[8px] tracking-[0.08em] text-amber">▲ TERBESAR</span>
                  )}
                </td>
                <td className="max-w-[180px] truncate px-2 text-ink-2">{r.name}</td>
                <td className="tnum px-2 text-right text-ink">
                  {r.last !== null ? fmtPrice(r.last) : '—'}
                  <span className="ml-1 font-mono text-[8px] text-ink-4">{r.currency ?? ''}</span>
                </td>
                <td className={cn('tnum px-2 text-right font-semibold', r.changePct === null ? 'text-ink-4' : r.changePct >= 0 ? 'text-up' : 'text-down')}>
                  {r.changePct !== null ? fmtPct(r.changePct) : '—'}
                </td>
                <td className="tnum px-2 text-right text-ink-2">{r.volume !== null ? fmtNum(r.volume, 0) : '—'}</td>
                <td className="tnum hidden px-2 text-right text-ink-4 sm:table-cell">
                  {r.dayHigh !== null && r.dayLow !== null ? `${fmtPrice(r.dayLow)} – ${fmtPrice(r.dayHigh)}` : '—'}
                </td>
                <td className="px-2 text-right"><span className="font-mono text-[9px] text-ink-4" title="Butuh API key — tidak dihitung">N/A</span></td>
                <td className="px-2 text-right"><span className="font-mono text-[9px] text-ink-4" title="Butuh API key — tidak dihitung">N/A</span></td>
                <td className="px-2 text-right"><span className="font-mono text-[9px] text-ink-4" title="Butuh API key — tidak dihitung">N/A</span></td>
                <td className="px-2 text-right font-mono text-[9px] text-ink-4">{r.source ?? '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-4 text-center font-mono text-[10px] tracking-[0.1em] text-ink-4">
                  {s.stocks.status === 'connecting' ? 'MENGHUBUNGKAN…' : 'DATA UNAVAILABLE — SERVER KUOTES SAHAM TIDAK MERESPONS'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 border-t border-edge px-3 py-2">
        {s.stocks.data && s.stocks.data.errors.length > 0 && (
          <UnavailableNote>
            SEBAGIAN SIMBOL GAGAL: {s.stocks.data.errors.slice(0, 4).join(' · ')}
            {s.stocks.data.errors.length > 4 ? ` +${s.stocks.data.errors.length - 4} LAIN` : ''} — TIDAK DITAMPILKAN SEBAGAI 0.
          </UnavailableNote>
        )}
        <UnavailableNote>
          P/E, EPS &amp; DIVIDEND YIELD: endpoint publik Yahoo tanpa key tidak menyediakan fundamental ini → kolom selalu N/A
          (DATA UNAVAILABLE), BUKAN angka karangan. Fundamental lengkap membutuhkan provider berbayar (FMP/Polygon — API key).
        </UnavailableNote>
      </div>
    </div>
  );
}
