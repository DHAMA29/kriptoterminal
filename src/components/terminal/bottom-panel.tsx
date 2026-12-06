'use client';

// PANEL BAWAH — Market Intelligence (tab):
// ORDER BOOK | TRADES | DERIVATIF | LIKUIDASI | STATISTIK | BERITA
// Semua tabel padat monospace, baris h-4, tanpa card.

import { useMemo, useState } from 'react';
import type {
  Candle,
  ChartTf,
  DepthFull,
  Fng,
  FundingPoint,
  OiPoint,
  PremiumIndex,
  RatioPoint,
  Ticker24,
  Trade,
} from '@/lib/binance';
import type { LiqEvent, LiqWindow, WsStatus } from '@/hooks/use-liquidations';
import type { NewsPayload } from '@/hooks/use-news';
import {
  atrValues,
  bollingerValues,
  rsiValues,
  sparkPath,
} from '@/lib/indicators';
import { fmtClockWib, fmtNum, fmtPct, fmtPrice, fmtQty, fmtRelTime, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { HeatPanel } from '@/components/terminal/heat-panel';

type Tab = 'book' | 'trades' | 'deriv' | 'liq' | 'heat' | 'stats' | 'news';

const TABS: { key: Tab; label: string }[] = [
  { key: 'book', label: 'ORDER BOOK' },
  { key: 'trades', label: 'TRADES' },
  { key: 'deriv', label: 'DERIVATIF' },
  { key: 'liq', label: 'LIKUIDASI' },
  { key: 'heat', label: 'HEATMAP LIQ' },
  { key: 'stats', label: 'STATISTIK' },
  { key: 'news', label: 'BERITA' },
];

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-3 font-mono text-[10px] tracking-[0.1em] text-ink-4">{children}</p>;
}

// ---------- order book ----------

function BookSide({ rows, maxCum, side }: { rows: { price: number; qty: number }[]; maxCum: number; side: 'bid' | 'ask' }) {
  let cum = 0;
  const rowsCum = rows.map((r) => {
    cum += r.price * r.qty;
    return { ...r, cum };
  });
  const list = side === 'ask' ? rowsCum.slice().reverse() : rowsCum;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between border-b border-edge px-2 py-[2px] font-mono text-[8px] tracking-[0.1em] text-ink-4">
        <span className="w-1/3">{side === 'ask' ? 'HARGA (ASK)' : 'HARGA (BID)'}</span>
        <span className="w-1/3 text-right">QTY</span>
        <span className="w-1/3 text-right">TOTAL</span>
      </div>
      {list.map((r, i) => (
        <div key={`${side}-${i}-${r.price}`} className="relative flex items-baseline justify-between px-2 text-[10px] leading-4">
          <div
            className={`absolute inset-y-0 ${side === 'ask' ? 'right-0 bg-down/10' : 'right-0 bg-up/10'}`}
            style={{ width: `${maxCum > 0 ? (r.cum / maxCum) * 100 : 0}%` }}
          />
          <span className={cn('tnum relative z-10 w-1/3', side === 'ask' ? 'text-down' : 'text-up')}>{fmtPrice(r.price)}</span>
          <span className="tnum relative z-10 w-1/3 text-right text-ink-2">{fmtQty(r.qty)}</span>
          <span className="tnum relative z-10 w-1/3 text-right text-ink-3">{fmtUsd(r.cum, 1)}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- sparkline besar untuk derivatif ----------

function SparkBig({ values, color }: { values: number[]; color: string }) {
  const d = sparkPath(values, 220, 34);
  if (!d) return <span className="font-mono text-[10px] text-ink-4">DATA KURANG</span>;
  return (
    <svg width={220} height={34} viewBox="0 0 220 34" aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth="1.3" />
    </svg>
  );
}

export function BottomPanel({
  symbol,
  tf,
  depth,
  trades,
  premium,
  fundingHist,
  oiHist,
  topLs,
  globalLs,
  taker,
  candles,
  ticker,
  liq,
  news,
  newsLoading,
  className,
  style,
}: {
  symbol: string;
  tf: ChartTf;
  depth: DepthFull | null;
  trades: Trade[];
  premium: PremiumIndex | null;
  fundingHist: FundingPoint[];
  oiHist: OiPoint[];
  topLs: RatioPoint[];
  globalLs: RatioPoint[];
  taker: RatioPoint[];
  candles: Candle[];
  ticker: Ticker24 | null;
  liq: { windows: LiqWindow[]; feed: LiqEvent[]; status: WsStatus; openedAt: number };
  news: NewsPayload | null;
  newsLoading: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [tab, setTab] = useState<Tab>('book');

  const book = useMemo(() => {
    if (!depth || depth.bids.length === 0 || depth.asks.length === 0) return null;
    let cumB = 0;
    for (const r of depth.bids) cumB += r.price * r.qty;
    let cumA = 0;
    for (const r of depth.asks) cumA += r.price * r.qty;
    const maxCum = Math.max(cumB, cumA);
    const spread = depth.asks[0].price - depth.bids[0].price;
    const mid = (depth.asks[0].price + depth.bids[0].price) / 2;
    return { maxCum, spread, mid, spreadPct: (spread / mid) * 100 };
  }, [depth]);

  const liqTotals = useMemo(() => {
    let longUsd = 0;
    let shortUsd = 0;
    for (const e of liq.feed) {
      if (e.side === 'long') longUsd += e.usd;
      else shortUsd += e.usd;
    }
    return { longUsd, shortUsd };
  }, [liq.feed]);

  const techStats = useMemo(() => {
    if (candles.length < 60) return null;
    const closes = candles.map((c) => c.close);
    const rsi = rsiValues(closes);
    const bb = bollingerValues(closes);
    const atr = atrValues(candles);
    const i = closes.length - 1;
    const u = bb.upper[i];
    const l = bb.lower[i];
    const m = bb.mid[i];
    const rets: number[] = [];
    for (let j = 1; j < closes.length; j++) rets.push((closes[j] - closes[j - 1]) / closes[j - 1]);
    const mean = rets.reduce((a, v) => a + v, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((a, v) => a + (v - mean) * (v - mean), 0) / rets.length);
    return {
      rsi: rsi[i],
      bbWidth: u !== null && l !== null && m ? ((u - l) / m) * 100 : null,
      atr: atr[i],
      volPct: sd * 100,
    };
  }, [candles]);

  const fundStats = useMemo(() => {
    if (fundingHist.length < 5) return null;
    const rates = fundingHist.map((f) => f.rate);
    const sorted = rates.slice().sort((a, b) => a - b);
    return {
      mean: rates.reduce((a, v) => a + v, 0) / rates.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      median: sorted[Math.floor(sorted.length / 2)],
    };
  }, [fundingHist]);

  return (
    <section className={cn('flex min-h-0 flex-col border-t-0 border-edge bg-panel', className)} style={style}>
      <div className="flex h-7 shrink-0 items-stretch border-b border-edge bg-panel-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`border-b-2 px-3 font-mono text-[10px] font-semibold tracking-[0.12em] transition-colors ${
              tab === t.key ? 'border-amber text-amber' : 'border-transparent text-ink-4 hover:text-ink-2'
            }`}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto flex items-center pr-3 font-mono text-[9px] tracking-[0.1em] text-ink-4">
          {symbol.replace('USDT', '')} · {symbol === 'ALL' ? 'PASAR' : 'BINANCE FUTURES'}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto custom-scroll">
        {/* ---------------- ORDER BOOK ---------------- */}
        {tab === 'book' &&
          (book && depth ? (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex min-h-0 flex-1">
                <BookSide rows={depth.asks.slice(0, 12)} maxCum={book.maxCum} side="ask" />
                <BookSide rows={depth.bids.slice(0, 12)} maxCum={book.maxCum} side="bid" />
              </div>
              <div className="flex shrink-0 items-center justify-between border-t border-edge bg-panel-2 px-3 py-1 font-mono text-[9px] tracking-[0.06em] text-ink-3">
                <span>
                  MID <span className="tnum text-ink">{fmtPrice(book.mid)}</span>
                </span>
                <span>
                  SPREAD <span className="tnum text-ink">{fmtPrice(book.spread)}</span>{' '}
                  <span className="tnum text-ink-4">({fmtNum(book.spreadPct, 3)}%)</span>
                </span>
                <span className="hidden sm:inline">PITA ±0,5% · 20 LEVEL</span>
              </div>
            </div>
          ) : (
            <Empty>ORDER BOOK BELUM TERSEDIA…</Empty>
          ))}

        {/* ---------------- TRADES ---------------- */}
        {tab === 'trades' &&
          (trades.length > 0 ? (
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-panel-2">
                <tr className="font-mono text-[8px] tracking-[0.1em] text-ink-4">
                  <th className="px-3 py-1 text-left">WAKTU</th>
                  <th className="px-2 py-1 text-right">HARGA</th>
                  <th className="px-2 py-1 text-right">QTY</th>
                  <th className="px-3 py-1 text-right">SISI</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => (
                  <tr key={t.id} className="border-b border-edge/50 text-[10px] leading-4">
                    <td className="tnum px-3 text-ink-4">{fmtClockWib(t.time)}</td>
                    <td className={`tnum px-2 text-right ${t.isSell ? 'text-down' : 'text-up'}`}>{fmtPrice(t.price)}</td>
                    <td className="tnum px-2 text-right text-ink-2">{fmtQty(t.qty)}</td>
                    <td className={`px-3 text-right font-mono text-[9px] ${t.isSell ? 'text-down' : 'text-up'}`}>
                      {t.isSell ? 'JUAL AGRESIF' : 'BELI AGRESIF'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>TRADES BELUM MASUK…</Empty>
          ))}

        {/* ---------------- DERIVATIF ---------------- */}
        {tab === 'deriv' && (
          <div className="grid gap-x-6 gap-y-2 px-3 py-2 md:grid-cols-3">
            <div className="min-w-0">
              <h3 className="sec-head sec-head-amber mb-1">FUNDING RATE (8 JAM)</h3>
              <div className="flex items-baseline gap-2">
                <span className={cn('tnum text-[16px] font-semibold', (premium?.lastFundingRate ?? 0) >= 0 ? 'text-up' : 'text-down')}>
                  {premium ? fmtPct(premium.lastFundingRate * 100, 4) : '—'}
                </span>
                {fundingHist.length > 0 && <SparkBig values={fundingHist.map((f) => f.rate * 1e4)} color="#38c8dc" />}
              </div>
              {fundStats && (
                <p className="mt-0.5 font-mono text-[9px] text-ink-4">
                  RERATA {fmtPct(fundStats.mean * 100, 3)} · MEDIAN {fmtPct(fundStats.median * 100, 3)} · MIN {fmtPct(fundStats.min * 100, 3)} · MAX {fmtPct(fundStats.max * 100, 3)} (90×8J)
                </p>
              )}
              <p className="text-[9px] leading-snug text-ink-3">
                Positif = long membayar short (ramai long). Sangat positif &amp; lama = rawan long squeeze.
              </p>
            </div>
            <div className="min-w-0">
              <h3 className="sec-head mb-1">OPEN INTEREST (NOTIONAL)</h3>
              <div className="flex items-baseline gap-2">
                <span className="tnum text-[16px] font-semibold text-ink">
                  {oiHist.length > 0 ? fmtUsd(oiHist[oiHist.length - 1].value, 2) : '—'}
                </span>
                {oiHist.length > 5 && <SparkBig values={oiHist.map((o) => o.value)} color="#ffb000" />}
              </div>
              {oiHist.length > 6 && (
                <p className="mt-0.5 font-mono text-[9px] text-ink-4">
                  Δ {oiHist.length - 1} PERIODE:{' '}
                  <span className={cn('tnum', oiHist[oiHist.length - 1].value >= oiHist[0].value ? 'text-up' : 'text-down')}>
                    {fmtPct(((oiHist[oiHist.length - 1].value - oiHist[0].value) / oiHist[0].value) * 100, 2)}
                  </span>
                </p>
              )}
              <p className="text-[9px] leading-snug text-ink-3">
                OI naik + harga naik = posisi baru mendukung tren. OI naik + harga turun = short baru agresif.
              </p>
            </div>
            <div className="min-w-0">
              <h3 className="sec-head sec-head-purple mb-1">RASIO LONG/SHORT &amp; TAKER</h3>
              <div className="grid grid-cols-3 gap-x-2">
                <div className="kv flex-col items-start gap-0">
                  <span className="k">Top Trader</span>
                  <span className="tnum text-[12px] text-ink-2">{topLs.length ? `${fmtNum(topLs[topLs.length - 1].ratio, 2)}×` : '—'}</span>
                </div>
                <div className="kv flex-col items-start gap-0">
                  <span className="k">Global</span>
                  <span className="tnum text-[12px] text-ink-2">{globalLs.length ? `${fmtNum(globalLs[globalLs.length - 1].ratio, 2)}×` : '—'}</span>
                </div>
                <div className="kv flex-col items-start gap-0">
                  <span className="k">Taker B/J</span>
                  <span className={cn('tnum text-[12px]', (taker[taker.length - 1]?.ratio ?? 1) >= 1 ? 'text-up' : 'text-down')}>
                    {taker.length ? `${fmtNum(taker[taker.length - 1].ratio, 2)}×` : '—'}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-[9px] leading-snug text-ink-3">
                Rasio ekstrem satu sisi = crowding; skor komposit memakainya sebagai faktor kontrarian.
              </p>
            </div>
          </div>
        )}

        {/* ---------------- LIKUIDASI ---------------- */}
        {tab === 'liq' && (
          <div className="flex h-full min-h-0">
            <div className="w-[240px] shrink-0 border-r border-edge px-3 py-2">
              <h3 className="sec-head sec-head-red mb-1">
                AGREGAT {liq.status === 'live' ? <span className="text-up">● LIVE</span> : liq.status === 'connecting' || liq.status === 'idle' ? <span className="text-amber">● SYNC{liq.status === 'idle' ? ' · NODATA' : ''}</span> : <span className="text-down">● PUTUS</span>}
              </h3>
              <div className="space-y-0">
                {liq.windows.map((w) => (
                  <div key={w.key} className="border-b border-edge/60 py-1 last:border-0">
                    <div className="flex justify-between font-mono text-[9px] tracking-[0.1em] text-ink-2">
                      <span>{w.key.toUpperCase()}</span>
                      <span className="tnum text-ink-4">{w.count} EVT</span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span className="tnum text-down">L {fmtUsd(w.longUsd, 1)}</span>
                      <span className="tnum text-up">S {fmtUsd(w.shortUsd, 1)}</span>
                    </div>
                    {w.coveredMs < w.windowMs * 0.9 && (
                      <p className="font-mono text-[8px] text-ink-4">
                        JENDELA BARU {Math.max(1, Math.round(w.coveredMs / 60000))} MENIT (AGREGAT SEJAK HALAMAN DIBUKA)
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[9px] leading-snug text-ink-4">
                Binance tidak menyediakan riwayat liquidasi via REST publik — agregat dihitung sejak halaman dibuka.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              {liq.feed.length > 0 ? (
                <table className="w-full border-collapse">
                  <thead className="sticky top-0 bg-panel-2">
                    <tr className="font-mono text-[8px] tracking-[0.1em] text-ink-4">
                      <th className="px-3 py-1 text-left">WAKTU</th>
                      <th className="px-2 py-1 text-left">SIMBOL</th>
                      <th className="px-2 py-1 text-left">SISI</th>
                      <th className="px-2 py-1 text-right">HARGA</th>
                      <th className="px-3 py-1 text-right">NILAI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liq.feed.slice(0, 40).map((e) => (
                      <tr key={e.id} className="border-b border-edge/50 text-[10px] leading-4">
                        <td className="tnum px-3 text-ink-4">{fmtClockWib(e.ts)}</td>
                        <td className="px-2 font-mono text-[10px] text-ink-2">{e.symbol.replace('USDT', '')}</td>
                        <td className={`px-2 font-mono text-[9px] ${e.side === 'long' ? 'text-down' : 'text-up'}`}>
                          {e.side === 'long' ? 'LONG LIQ' : 'SHORT LIQ'}
                        </td>
                        <td className="tnum px-2 text-right text-ink-3">{fmtPrice(e.price)}</td>
                        <td className={cn('tnum px-3 text-right font-semibold', e.side === 'long' ? 'text-down' : 'text-up')}>
                          {fmtUsd(e.usd, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>
                  BELUM ADA EVENT LIKUIDASI SEJAK HALAMAN DIBUKA · SESI {Math.max(1, Math.round((Date.now() - liq.openedAt) / 60000))} MENIT ·
                  TOTAL {fmtUsd(liqTotals.longUsd + liqTotals.shortUsd, 1)}
                </Empty>
              )}
            </div>
          </div>
        )}

        {/* ---------------- HEATMAP LIKUIDASI ---------------- */}
        {tab === 'heat' && (
          <HeatPanel
            symbol={symbol}
            tf={tf}
            candles={candles}
            ticker={ticker}
            premium={premium}
            oiHist={oiHist}
            liq={liq}
          />
        )}

        {/* ---------------- STATISTIK ---------------- */}
        {tab === 'stats' && (
          <div className="grid gap-x-8 gap-y-1 px-3 py-2 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <h3 className="sec-head sec-head-cyan mb-1">24 JAM</h3>
              <div className="kv"><span className="k">Tertinggi</span><span className="tnum text-[11px] text-ink">{ticker ? fmtPrice(ticker.high) : '—'}</span></div>
              <div className="kv"><span className="k">Terendah</span><span className="tnum text-[11px] text-ink">{ticker ? fmtPrice(ticker.low) : '—'}</span></div>
              <div className="kv"><span className="k">Volume (quote)</span><span className="tnum text-[11px] text-ink">{ticker ? fmtUsd(ticker.quoteVolume, 2) : '—'}</span></div>
              <div className="kv"><span className="k">Perubahan</span><span className={cn('tnum text-[11px]', (ticker?.changePct ?? 0) >= 0 ? 'text-up' : 'text-down')}>{ticker ? fmtPct(ticker.changePct, 2) : '—'}</span></div>
            </div>
            <div>
              <h3 className="sec-head sec-head-purple mb-1">STRUKTUR TEKNIKAL</h3>
              <div className="kv"><span className="k">RSI(14) terkini</span><span className="tnum text-[11px] text-ink">{techStats?.rsi?.toFixed(1) ?? '—'}</span></div>
              <div className="kv"><span className="k">Lebar Bollinger</span><span className="tnum text-[11px] text-ink">{techStats?.bbWidth ? `${fmtNum(techStats.bbWidth, 2)}%` : '—'}</span></div>
              <div className="kv"><span className="k">ATR(14)</span><span className="tnum text-[11px] text-ink">{techStats?.atr ? fmtPrice(techStats.atr) : '—'}</span></div>
              <div className="kv"><span className="k">Vol. per kandil (σ)</span><span className="tnum text-[11px] text-ink">{techStats ? `${fmtNum(techStats.volPct, 3)}%` : '—'}</span></div>
            </div>
            <div>
              <h3 className="sec-head mb-1">RIWAYAT FUNDING (90×8J)</h3>
              <div className="kv"><span className="k">Rerata</span><span className="tnum text-[11px] text-ink">{fundStats ? fmtPct(fundStats.mean * 100, 4) : '—'}</span></div>
              <div className="kv"><span className="k">Median</span><span className="tnum text-[11px] text-ink">{fundStats ? fmtPct(fundStats.median * 100, 4) : '—'}</span></div>
              <div className="kv"><span className="k">Min / Max</span><span className="tnum text-[11px] text-ink">{fundStats ? `${fmtPct(fundStats.min * 100, 3)} / ${fmtPct(fundStats.max * 100, 3)}` : '—'}</span></div>
              <div className="kv"><span className="k">Titik data</span><span className="tnum text-[11px] text-ink">{fundingHist.length || '—'}</span></div>
            </div>
          </div>
        )}

        {/* ---------------- BERITA ---------------- */}
        {tab === 'news' &&
          (newsLoading && !news ? (
            <Empty>MEMUAT BERITA…</Empty>
          ) : news && news.items.length > 0 ? (
            <div className="divide-y divide-edge/60">
              {news.items.slice(0, 18).map((n) => (
                <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-3 px-3 py-1 hover:bg-panel-2">
                  <span className="tnum w-10 shrink-0 text-[9px] text-ink-4">{fmtRelTime(n.publishedAt)}</span>
                  <span className="w-24 shrink-0 truncate font-mono text-[9px] tracking-[0.08em] text-ink-4">{n.source.toUpperCase()}</span>
                  <span
                    className={cn(
                      'w-16 shrink-0 border px-1 text-center font-mono text-[8px] tracking-[0.1em]',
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
                  <span className={cn('shrink-0 font-mono text-[8px]', n.impact === 'TINGGI' ? 'text-down' : 'text-ink-4')}>
                    {n.impact === 'TINGGI' ? '▲ TINGGI' : n.impact === 'SEDANG' ? '▶ SEDANG' : '▼ RENDAH'}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-ink-2" title={n.titleId ?? n.title}>
                    {n.titleId ?? n.title}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <Empty>BERITA TIDAK TERSEDIA (SUMBER RSS GAGAL / OFFLINE)</Empty>
          ))}
      </div>
    </section>
  );
}
