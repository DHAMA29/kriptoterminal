'use client';

// TAB HEATMAP LIQ (panel bawah terminal) — PETA LIKUIDASI ESTIMASI + FEED REALTIME
// ------------------------------------------------------------
// Estimasi: lib/heatmap.ts (distribusi posisi dari volume kandil nyata, tier
// leverage tetap terdokumentasi, bucket log 0,5%, bucket PERSENTASE TERBESAR
// ditandai). Bukan data posisi aktual — Binance tidak menyediakannya gratis.
// Jendela waktu mengikuti TF chart aktif (bars = durasi jendela / TF).
// Feed realtime: forceOrder WS (mode ALL, difilter klien utk simbol aktif).

import { useMemo, useState } from 'react';
import type { Candle, ChartTf, OiPoint, PremiumIndex, Ticker24 } from '@/lib/binance';
import type { LiqEvent, LiqWindow, WsStatus } from '@/hooks/use-liquidations';
import { estimateLiqHeatmap, type HeatBucket } from '@/lib/heatmap';
import { fmtNum, fmtPrice, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/utils';

const TF_MS: Record<ChartTf, number> = {
  '1m': 60e3,
  '5m': 300e3,
  '15m': 900e3,
  '1h': 3600e3,
  '4h': 14400e3,
  '1d': 86400e3,
  '1w': 604800e3,
};

const WINS: { key: string; label: string; ms: number }[] = [
  { key: '1h', label: '1J', ms: 3600e3 },
  { key: '4h', label: '4J', ms: 4 * 3600e3 },
  { key: '24h', label: '24J', ms: 86400e3 },
  { key: '48h', label: '48J', ms: 2 * 86400e3 },
];

const MAX_DIST = 30; // tampilkan bucket dalam ±30% dari harga sekarang

export function HeatPanel({
  symbol,
  tf,
  candles,
  ticker,
  premium,
  oiHist,
  liq,
}: {
  symbol: string;
  tf: ChartTf;
  candles: Candle[];
  ticker: Ticker24 | null;
  premium: PremiumIndex | null;
  oiHist: OiPoint[];
  liq: { windows: LiqWindow[]; feed: LiqEvent[]; status: WsStatus; openedAt: number };
}) {
  const [winKey, setWinKey] = useState('24h');
  const [side, setSide] = useState<'all' | 'long' | 'short'>('all');
  const [hover, setHover] = useState<HeatBucket | null>(null);

  const win = WINS.find((w) => w.key === winKey) ?? WINS[2];
  // harga acuan: mark price → ticker → penutupan kandil terakhir (semua data nyata,
  // tanpa mengarang; label sumber ditampilkan di ringkasan)
  const lastCandle = candles.length ? candles[candles.length - 1] : null;
  const priceSrc = premium?.markPrice ? 'MARK' : ticker?.lastPrice ? 'TICKER' : lastCandle ? 'LAST KANDIL' : null;
  const price = premium?.markPrice ?? ticker?.lastPrice ?? (lastCandle ? lastCandle.close : null);
  const oiUsd = oiHist.length ? oiHist[oiHist.length - 1].value : null;
  const bars = Math.round(win.ms / TF_MS[tf]);

  const heat = useMemo(
    () => estimateLiqHeatmap(candles, price, bars, oiUsd),
    [candles, price, bars, oiUsd],
  );

  const view = useMemo(() => {
    if (!heat) return { list: [] as HeatBucket[], excluded: 0 };
    const inView = heat.buckets.filter((b) => Math.abs(b.distPct) <= MAX_DIST);
    return { list: inView.slice().reverse(), excluded: heat.buckets.length - inView.length };
  }, [heat]);

  const maxShare = heat
    ? Math.max(
        ...view.list.map((b) => (side === 'long' ? b.longUsd : side === 'short' ? b.shortUsd : b.totalUsd)),
        1e-9,
      )
    : 1;

  // feed likuidasi realtime utk simbol aktif saja (stream ALL difilter klien)
  const symFeed = useMemo(() => liq.feed.filter((e) => e.symbol === symbol), [liq.feed, symbol]);
  const symLong = useMemo(() => symFeed.filter((e) => e.side === 'long').reduce((a, e) => a + e.usd, 0), [symFeed]);
  const symShort = useMemo(() => symFeed.filter((e) => e.side === 'short').reduce((a, e) => a + e.usd, 0), [symFeed]);

  return (
    <div className="flex h-full min-h-0">
      {/* ---------- peta bucket ---------- */}
      <div className="flex min-w-0 flex-1 flex-col border-r border-edge px-3 py-2">
        <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <h3 className="sec-head sec-head-red !mb-0">HEATMAP LIKUIDASI · ESTIMASI</h3>
          <span className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.1em] text-ink-4">
            JENDELA
            {WINS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => setWinKey(w.key)}
                className={cn(
                  'border px-1 py-px font-mono text-[9px] tracking-[0.08em]',
                  winKey === w.key ? 'border-amber/60 text-amber' : 'border-edge text-ink-4 hover:text-ink-2',
                )}
              >
                {w.label}
              </button>
            ))}
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.1em] text-ink-4">
            SISI
            {(['all', 'long', 'short'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={cn(
                  'border px-1 py-px font-mono text-[9px] tracking-[0.08em]',
                  side === s ? 'border-amber/60 text-amber' : 'border-edge text-ink-4 hover:text-ink-2',
                )}
              >
                {s === 'all' ? 'SEMUA' : s === 'long' ? 'LONG' : 'SHORT'}
              </button>
            ))}
          </span>
          <span className="ml-auto border border-amber/60 px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-amber">
            ESTIMASI — BUKAN POSISI AKTUAL
          </span>
          <a
            href="https://www.coinglass.com/LiquidationHeatMap/BTC"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 border border-edge px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-ink-3 transition-colors hover:text-amber"
            title="Peta likuidasi agregat Coinglass (iframe diblokir oleh Coinglass → buka tab baru)"
          >
            COINGLASS ↗
          </a>
        </div>

        {!heat ? (
          <p className="flex flex-1 items-center px-1 font-mono text-[10px] tracking-[0.08em] text-ink-4">
            {candles.length < 3
              ? 'MENGHITUNG… (MENUNGGU KANDIL)'
              : price === null
                ? 'HARGA LIVE TIDAK TERSEDIA — ESTIMASI TIDAK DIKARANG'
                : 'DATA TIDAK CUKUP UNTUK ESTIMASI'}
          </p>
        ) : (
          <>
            <div className="flex justify-between font-mono text-[8px] tracking-[0.1em] text-ink-4">
              <span>HARGA BUCKET (±{MAX_DIST}% DARI HARGA)</span>
              <span>% DARI TOTAL BERISIKO</span>
            </div>
            <div className="custom-scroll min-h-0 flex-1 space-y-px overflow-y-auto pr-1">
              {view.list.length === 0 && (
                <p className="px-1 py-2 font-mono text-[9px] tracking-[0.06em] text-ink-4">
                  SEMUA BUCKET DI LUAR ±{MAX_DIST}% — ganti jendela waktu.
                </p>
              )}
              {view.list.map((b) => {
                const usd = side === 'long' ? b.longUsd : side === 'short' ? b.shortUsd : b.totalUsd;
                const above = b.price > (price ?? 0);
                const w = (usd / maxShare) * 100;
                return (
                  <button
                    key={b.price}
                    type="button"
                    onMouseEnter={() => setHover(b)}
                    onMouseLeave={() => setHover(null)}
                    className={cn(
                      'group relative flex h-[13px] w-full items-center gap-2 text-left',
                      hover === b && 'bg-panel-2',
                      b.largest && 'outline outline-1 outline-amber/60 -outline-offset-2',
                    )}
                  >
                    <span className={cn('tnum w-20 shrink-0 text-right text-[9px]', above ? 'text-up/90' : 'text-down/90')}>
                      {fmtPrice(b.price)}
                    </span>
                    <span className="relative h-2.5 min-w-0 flex-1 bg-track">
                      <span
                        className={cn('absolute inset-y-0 left-0', above ? 'bg-up/70' : 'bg-down/70')}
                        style={{ width: `${Math.max(1, w)}%` }}
                      />
                      {b.largest && (
                        <span className="absolute inset-y-0 right-1 font-mono text-[8px] leading-3 text-amber">
                          ▲ TERBESAR {fmtNum(b.sharePct, 1)}%
                        </span>
                      )}
                    </span>
                    <span className="tnum w-14 shrink-0 text-[9px] text-ink-3">{fmtNum(b.sharePct, 2)}%</span>
                    <span className={cn('tnum w-16 shrink-0 text-[9px]', b.distPct >= 0 ? 'text-up/70' : 'text-down/70')}>
                      {b.distPct >= 0 ? '+' : ''}
                      {fmtNum(b.distPct, 2)}%
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-0.5 shrink-0 font-mono text-[8px] leading-snug text-ink-4">
              {hover
                ? `HOVER: ${fmtPrice(hover.price)} · LONG ${fmtUsd(hover.longUsd, 1)} · SHORT ${fmtUsd(hover.shortUsd, 1)} · ${fmtNum(hover.sharePct, 2)}% · ${hover.distPct >= 0 ? 'DI ATAS' : 'DI BAWAH'} HARGA ${fmtNum(Math.abs(hover.distPct), 2)}%`
                : `MODEL: posisi ∝ volume kandil nyata (${heat.bars}×${tf.toUpperCase()}) · tier leverage tetap 10×/25×/50×/100× = 40/30/20/10% · likuidasi = entry×(1±0,995/L) · skala USD = OI aktif${heat.scaled ? '' : ' (TAK TERSEDIA → PORSI SAJA)'}`}
            </p>
          </>
        )}
      </div>

      {/* ---------- ringkasan + realtime ---------- */}
      <div className="flex w-[300px] shrink-0 flex-col px-3 py-2">
        <h3 className="sec-head sec-head-cyan mb-1">RINGKASAN ESTIMASI · {win.label}</h3>
        <div className="kv"><span className="k">Harga acuan ({priceSrc === 'MARK' ? 'mark' : priceSrc === 'TICKER' ? 'last' : 'kandil terakhir'})</span><span className="tnum text-[11px] text-amber">{price ? fmtPrice(price) : '—'}</span></div>
        <div className="kv"><span className="k">Long berisiko</span><span className="tnum text-[11px] text-down">{heat ? fmtUsd(heat.longTotalUsd, 1) + (heat.scaled ? '' : ' (porsi)') : '—'}</span></div>
        <div className="kv"><span className="k">Short berisiko</span><span className="tnum text-[11px] text-up">{heat ? fmtUsd(heat.shortTotalUsd, 1) + (heat.scaled ? '' : ' (porsi)') : '—'}</span></div>
        <div className="kv"><span className="k">OI basis skala</span><span className="tnum text-[11px] text-ink">{oiUsd ? fmtUsd(oiUsd, 1) : '—'}</span></div>
        {heat?.largest && (
          <div className="mt-1.5 border border-amber/50 bg-amber/5 px-2 py-1">
            <p className="font-mono text-[8px] tracking-[0.12em] text-amber">PORSI TERBESAR (PERSENTASE TERTINGGI)</p>
            <p className="tnum text-[11px] text-ink">
              {fmtPrice(heat.largest.price)} · {fmtNum(heat.largest.sharePct, 1)}% · {fmtUsd(heat.largest.totalUsd, 1)}
            </p>
            <p className="font-mono text-[8px] text-ink-3">
              {heat.largest.price > (price ?? 0) ? 'ZONA LIQ SHORT (MAGNET NAIK)' : 'ZONA LIQ LONG (MAGNET TURUN)'} · {fmtNum(Math.abs(heat.largest.distPct), 2)}%
            </p>
          </div>
        )}

        <h3 className="sec-head sec-head-red mb-1 mt-2">
          LIKUIDASI REALTIME {symbol.replace('USDT', '')}{' '}
          {liq.status === 'live' ? <span className="text-up">● LIVE</span> : liq.status === 'connecting' || liq.status === 'idle' ? <span className="text-amber">● SYNC{liq.status === 'idle' ? ' · NODATA' : ''}</span> : <span className="text-down">● PUTUS</span>}
        </h3>
        <div className="kv"><span className="k">Sejak halaman dibuka</span><span className="tnum text-[11px] text-down">L {fmtUsd(symLong, 1)}</span></div>
        <div className="kv"><span className="k">{symFeed.length} event forceOrder</span><span className="tnum text-[11px] text-up">S {fmtUsd(symShort, 1)}</span></div>
        <div className="custom-scroll mt-1 min-h-0 flex-1 overflow-y-auto">
          {symFeed.length === 0 ? (
            <p className="py-1 font-mono text-[9px] leading-snug text-ink-4">
              BELUM ADA LIKUIDASI SIMBOL INI SEJAK HALAMAN DIBUKA. Riwayat likuidasi Binance tidak tersedia via REST publik — feed hanya realtime.
            </p>
          ) : (
            symFeed.slice(0, 12).map((e) => (
              <div key={e.id} className="flex items-baseline justify-between border-b border-edge/40 py-px text-[10px] leading-4">
                <span className={cn('font-mono text-[9px]', e.side === 'long' ? 'text-down' : 'text-up')}>
                  {e.side === 'long' ? 'L-LIQ' : 'S-LIQ'}
                </span>
                <span className="tnum text-ink-3">{fmtPrice(e.price)}</span>
                <span className="tnum font-semibold text-ink-2">{fmtUsd(e.usd, 1)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
