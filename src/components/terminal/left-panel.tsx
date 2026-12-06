'use client';

// PANEL KIRI — Market Overview:
// watchlist simbol besar (klik = pilih), pasar global (mcap/dominansi),
// Fear & Greed speedometer, trending movers. Semua tabel/kv padat, tanpa card.

import { useMemo, useState } from 'react';
import type { Fng, GlobalMcap, TickerAll } from '@/lib/binance';
import { baseAsset, fngColor, fngZoneId, fmtNum, fmtPrice, fmtUsd, isStablePair } from '@/lib/format';
import { PanelFrame, type Tone } from './panel-frame';
import { FngSpeedometer } from './fng-speedometer';

type SortKey = 'vol' | 'chg' | 'sym';

export function LeftPanel({
  tickers,
  global,
  fng,
  symbol,
  onSelect,
  className,
  style,
}: {
  tickers: TickerAll[];
  global: GlobalMcap | null;
  fng: Fng | null;
  symbol: string;
  onSelect: (s: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [sort, setSort] = useState<SortKey>('vol');

  const rows = useMemo(() => {
    let list = tickers.slice().filter((t) => !isStablePair(t.symbol));
    list = list.sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, 14);
    if (sort === 'chg') list = list.slice().sort((a, b) => b.changePct - a.changePct);
    else if (sort === 'sym') list = list.slice().sort((a, b) => a.symbol.localeCompare(b.symbol));
    return list;
  }, [tickers, sort]);

  const trending = useMemo(
    () =>
      tickers
        .slice()
        .filter((t) => !isStablePair(t.symbol))
        .sort((a, b) => b.quoteVolume - a.quoteVolume)
        .slice(0, 40)
        .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
        .slice(0, 5),
    [tickers],
  );

  const sortBtn = (key: SortKey, label: string) => (
    <button
      type="button"
      onClick={() => setSort(key)}
      className={`px-0 font-mono text-[9px] tracking-[0.1em] uppercase hover:text-amber ${
        sort === key ? 'text-amber' : 'text-ink-4'
      }`}
    >
      {label}
      {sort === key ? ' ▾' : ''}
    </button>
  );

  const head = (title: string, tone: Tone, right?: React.ReactNode) => ({ title, tone, right });

  return (
    <div className={`flex min-h-0 flex-col divide-y divide-edge ${className ?? ''}`} style={style}>
      <PanelFrame
        {...head('WATCHLIST', 'cyan', <span className="tnum text-[9px] text-ink-4">{rows.length} SYM</span>)}
        className="min-h-[210px] flex-[3]"
        bodyClass="px-0"
      >
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-panel-2">
            <tr className="text-ink-4">
              <th className="w-[76px] px-2 py-1 text-left font-mono text-[9px] tracking-[0.1em]">
                {sortBtn('sym', 'SYM')}
              </th>
              <th className="px-1 py-1 text-right font-mono text-[9px] tracking-[0.1em]">LAST</th>
              <th className="px-1 py-1 text-right font-mono text-[9px] tracking-[0.1em]">24H%</th>
              <th className="px-2 py-1 text-right font-mono text-[9px] tracking-[0.1em]">
                {sortBtn('vol', 'VOL')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const active = t.symbol === symbol;
              return (
                <tr
                  key={t.symbol}
                  onClick={() => onSelect(t.symbol)}
                  className={`cursor-pointer border-b border-edge/60 ${active ? 'bg-amber/10' : 'hover:bg-panel-2'}`}
                >
                  <td
                    className={`px-2 py-[3px] font-mono text-[10px] font-semibold tracking-[0.06em] ${
                      active ? 'border-l-2 border-amber pl-1.5 text-amber' : 'border-l-2 border-transparent pl-1.5 text-ink'
                    }`}
                  >
                    {baseAsset(t.symbol)}
                  </td>
                  <td className="tnum px-1 py-[3px] text-right text-[10px] text-ink">{fmtPrice(t.lastPrice)}</td>
                  <td className={`tnum px-1 py-[3px] text-right text-[10px] ${t.changePct >= 0 ? 'text-up' : 'text-down'}`}>
                    {t.changePct >= 0 ? '+' : ''}{t.changePct.toFixed(2)}
                  </td>
                  <td className="tnum px-2 py-[3px] text-right text-[10px] text-ink-3">{fmtUsd(t.quoteVolume, 1)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-2 py-3 text-center font-mono text-[10px] text-ink-4">
                  SIMBOL TIDAK DITEMUKAN
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </PanelFrame>

      <PanelFrame {...head('PASAR GLOBAL', 'purple')} className="min-h-[132px] flex-[2]" bodyClass="px-2 py-1">
        {global ? (
          <div className="space-y-0">
            <div className="kv">
              <span className="k">MCAP Global</span>
              <span className="tnum text-[11px] text-ink">{fmtUsd(global.totalUsd, 2)}</span>
            </div>
            <div className="kv">
              <span className="k">Δ 24 Jam</span>
              <span className={`tnum text-[11px] ${global.changePct24h >= 0 ? 'text-up' : 'text-down'}`}>
                {global.changePct24h >= 0 ? '+' : ''}{fmtNum(global.changePct24h, 2)}%
              </span>
            </div>
            <div className="kv">
              <span className="k">Dominasi BTC</span>
              <span className="tnum text-[11px] text-amber">{fmtNum(global.btcDominance, 1)}%</span>
            </div>
            <div className="kv">
              <span className="k">Dominasi ETH</span>
              <span className="tnum text-[11px] text-ink-2">{fmtNum(global.ethDominance, 1)}%</span>
            </div>
            <div className="kv">
              <span className="k">Jml. Koin</span>
              <span className="tnum text-[11px] text-ink-3">{fmtNum(global.coins, 0)}</span>
            </div>
          </div>
        ) : (
          <p className="py-2 font-mono text-[10px] text-ink-4">MEMUAT COINGECKO…</p>
        )}
      </PanelFrame>

      <PanelFrame
        {...head('FEAR & GREED', 'amber', fng ? <span className="tnum text-[10px]" style={{ color: fngColor(fng.value) }}>{fngZoneId(fng.value)}</span> : undefined)}
        className="min-h-[118px] flex-none"
        bodyClass="px-2 py-1"
      >
        {fng ? (
          <div className="flex items-center gap-2">
            <FngSpeedometer value={fng.value} size={124} />
            <div className="min-w-0 flex-1">
              <div className="tnum text-[10px] leading-relaxed text-ink-3">
                <span className="text-down">&lt;25 takut</span> · <span className="text-ink-2">45–55 netral</span> · <span className="text-up">&gt;75 serakah</span>
              </div>
              <div className="mt-1 font-mono text-[8px] tracking-[0.08em] text-ink-4">alternative.me · 600 dtk</div>
            </div>
          </div>
        ) : (
          <p className="py-2 font-mono text-[10px] text-ink-4">MEMUAT INDEKS…</p>
        )}
      </PanelFrame>

      <PanelFrame {...head('TRENDING 24 JAM', 'green')} className="min-h-[124px] flex-[2]" bodyClass="px-2 py-1">
        {trending.length > 0 ? (
          trending.map((t) => (
            <button
              key={t.symbol}
              type="button"
              onClick={() => onSelect(t.symbol)}
              className="kv w-full text-left hover:bg-panel-2"
            >
              <span className="k font-mono text-[10px] text-ink-2">{baseAsset(t.symbol)}</span>
              <span className={`tnum text-[11px] ${t.changePct >= 0 ? 'text-up' : 'text-down'}`}>
                {t.changePct >= 0 ? '+' : ''}{t.changePct.toFixed(2)}%
              </span>
            </button>
          ))
        ) : (
          <p className="py-2 font-mono text-[10px] text-ink-4">MEMUAT…</p>
        )}
      </PanelFrame>
    </div>
  );
}
