'use client';

// SEKSI 5 — PETA LIKUIDASI (ESTIMASI MATEMATIS, INTERAKTIF)
// ------------------------------------------------------------
// Model di lib/heatmap.ts: distribusi posisi dari volume kandil nyata,
// tier leverage tetap terdokumentasi, bucket log 0,5%. TIDAK ADA API
// likuidasi gratis → judul wajib membawa kata "ESTIMASI".
// Interaksi: filter jendela waktu (1J/4J/12J/24J/48J), sisi (SEMUA/LONG/
// SHORT), hover baris → tooltip notional & jarak %, baris persentase
// TERBESAR diberi tanda amber.

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtNum, fmtPrice, fmtUsd } from '@/lib/format';
import { HEAT_WINDOWS, estimateLiqHeatmap, type HeatBucket } from '@/lib/heatmap';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useCryptoPage } from '@/hooks/use-crypto-page';

type CryptoPage = ReturnType<typeof useCryptoPage>;

type Side = 'all' | 'long' | 'short';

const MAX_DIST = 30; // tampilkan bucket dalam ±30% dari harga sekarang

export function LiqHeatmap({ t }: { t: CryptoPage }) {
  const [winKey, setWinKey] = useState('24h');
  const [side, setSide] = useState<Side>('all');
  const [hover, setHover] = useState<HeatBucket | null>(null);

  const win = HEAT_WINDOWS.find((w) => w.key === winKey) ?? HEAT_WINDOWS[3];
  const oiSymUsd = t.oiAgg.data?.perSymbol.get(t.symbol)?.usd ?? null;
  const heat = useMemo(
    () => estimateLiqHeatmap(t.candles15.data ?? [], t.markPrice, win.bars, oiSymUsd),
    [t.candles15.data, t.markPrice, win.bars, oiSymUsd],
  );

  const view = useMemo(() => {
    if (!heat) return { list: [] as HeatBucket[], excluded: 0 };
    const inView = heat.buckets.filter((b) => Math.abs(b.distPct) <= MAX_DIST);
    const excluded = heat.buckets.length - inView.length;
    return { list: inView.slice().reverse(), excluded }; // harga tertinggi di atas
  }, [heat]);

  const maxShare = heat
    ? Math.max(...view.list.map((b) => (side === 'long' ? b.longUsd : side === 'short' ? b.shortUsd : b.totalUsd)), 1e-9)
    : 1;

  const status = t.candles15.status;

  return (
    <div>
      {/* kontrol */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">JENDELA</span>
        {HEAT_WINDOWS.map((w) => (
          <button
            key={w.key}
            type="button"
            onClick={() => setWinKey(w.key)}
            className={cn(
              'font-mono text-[9px] tracking-[0.1em]',
              winKey === w.key ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
            )}
          >
            {w.label}
          </button>
        ))}
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">SISI</span>
        {(['all', 'long', 'short'] as Side[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={cn(
              'font-mono text-[9px] tracking-[0.1em]',
              side === s ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
            )}
          >
            {s === 'all' ? 'SEMUA' : s === 'long' ? 'LONG' : 'SHORT'}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-3">
          <span className="border border-amber/60 px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-amber">ESTIMASI — BUKAN POSISI AKTUAL</span>
          <StatusPill status={status} />
          <UpdatedAt at={t.candles15.at} status={status} />
        </span>
      </div>

      {!heat ? (
        <p className="px-3 py-4 font-mono text-[10px] tracking-[0.08em] text-ink-4">
          {status === 'connecting'
            ? 'MENGHITUNG… (MENUNGGU KANDIL 15M)'
            : status === 'error'
              ? 'API ERROR — KANDIL BINANCE TIDAK DAPAT DIAMBIL, ESTIMASI TIDAK DIBUAT'
              : t.markPrice === null
                ? 'HARGA TERAKHIR SIMBOL TIDAK TERSEDIA (TICKER GAGAL) — ESTIMASI BUTUH HARGA LIVE, TIDAK DIKARANG'
                : 'DATA UNAVAILABLE — KANDIL BELUM CUKUP UNTUK ESTIMASI'}
        </p>
      ) : (
        <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
          {/* peta batang horizontal per bucket harga */}
          <div className="min-w-0 border-r border-edge px-3 py-2">
            <div className="mb-1 flex justify-between font-mono text-[8px] tracking-[0.1em] text-ink-4">
              <span>HARGA BUCKET (AKUMULASI ESTIMASI)</span>
              <span>% DARI TOTAL BERISIKO</span>
            </div>
            <div className="space-y-px">
              {view.list.length === 0 && (
                <p className="px-1 py-2 font-mono text-[9px] tracking-[0.06em] text-ink-4">
                  SEMUA BUCKET DI LUAR ±{MAX_DIST}% DARI HARGA SEKARANG — ganti jendela waktu untuk rentang lebih lebar.
                </p>
              )}
              {view.list.map((b) => {
                const usd = side === 'long' ? b.longUsd : side === 'short' ? b.shortUsd : b.totalUsd;
                const above = b.price > (t.markPrice ?? 0);
                const w = (usd / maxShare) * 100;
                return (
                  <button
                    key={b.price}
                    type="button"
                    onMouseEnter={() => setHover(b)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(b)}
                    onBlur={() => setHover(null)}
                    className={cn(
                      'group relative flex h-[14px] w-full items-center gap-2 text-left',
                      hover === b && 'bg-panel-2',
                      b.largest && 'outline outline-1 outline-amber/60 -outline-offset-2',
                    )}
                  >
                    <span
                      className={cn(
                        'tnum w-24 shrink-0 text-right text-[9px]',
                        above ? 'text-up/90' : 'text-down/90',
                      )}
                    >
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
                    <span className="tnum w-16 shrink-0 text-[9px] text-ink-3">{fmtNum(b.sharePct, 2)}%</span>
                    <span className={cn('tnum w-20 shrink-0 text-[9px]', b.distPct >= 0 ? 'text-up/70' : 'text-down/70')}>
                      {b.distPct >= 0 ? '+' : ''}
                      {fmtNum(b.distPct, 2)}%
                    </span>
                  </button>
                );
              })}
            </div>
            {view.excluded > 0 && (
              <p className="mt-1 font-mono text-[8px] text-ink-4">
                +{view.excluded} BUCKET DI LUAR ±{MAX_DIST}% DARI HARGA (TIDAK DITAMPILKAN AGAR SKALA JELAS)
              </p>
            )}
            <p className="mt-1 font-mono text-[9px] text-ink-3">
              {hover
                ? `HOVER: ${fmtPrice(hover.price)} · LONG ${fmtUsd(hover.longUsd, 1)} · SHORT ${fmtUsd(hover.shortUsd, 1)} · TOTAL ${fmtUsd(hover.totalUsd, 1)} (${fmtNum(hover.sharePct, 2)}%) · ${hover.distPct >= 0 ? 'DI ATAS' : 'DI BAWAH'} HARGA ${fmtNum(Math.abs(hover.distPct), 2)}%`
                : 'HOVER BARIS UNTUK DETAIL NOTIONAL ESTIMASI PER BUCKET.'}
            </p>
          </div>

          {/* ringkasan samping */}
          <div className="min-w-0 px-3 py-2">
            <h3 className="sec-head sec-head-red mb-1">RINGKASAN ESTIMASI · {win.label}</h3>
            <div className="kv"><span className="k">Simbol</span><span className="tnum text-[11px] text-ink">{t.symbol.replace('USDT', '')} · BINANCE FUTURES</span></div>
            <div className="kv"><span className="k">Harga sekarang</span><span className="tnum text-[11px] text-amber">{fmtPrice(t.markPrice ?? 0)}</span></div>
            <div className="kv"><span className="k">OI aktif (basis skala)</span><span className="tnum text-[11px] text-ink">{heat.scaled ? fmtUsd(heat.oiUsd ?? 0, 1) : '— (PORSI SAJA)'}</span></div>
            <div className="kv"><span className="k">Total long berisiko</span><span className="tnum text-[11px] text-down">{fmtUsd(heat.longTotalUsd, 1)}{heat.scaled ? '' : ' (porsi)'}</span></div>
            <div className="kv"><span className="k">Total short berisiko</span><span className="tnum text-[11px] text-up">{fmtUsd(heat.shortTotalUsd, 1)}{heat.scaled ? '' : ' (porsi)'}</span></div>
            <div className="kv"><span className="k">Volume jendela (USD)</span><span className="tnum text-[11px] text-ink">{fmtUsd(heat.volUsd, 1)} · {heat.bars} × 15M</span></div>
            {heat.largest && (
              <div className="mt-2 border border-amber/50 bg-amber/5 px-2 py-1.5">
                <p className="font-mono text-[9px] tracking-[0.12em] text-amber">PERSIAN TERBESAR</p>
                <p className="tnum text-[12px] text-ink">
                  {fmtPrice(heat.largest.price)} · {fmtNum(heat.largest.sharePct, 1)}% · {fmtUsd(heat.largest.totalUsd, 1)}
                </p>
                <p className="font-mono text-[9px] text-ink-3">
                  {heat.largest.price > (t.markPrice ?? 0) ? 'ZONA LIKUIDASI SHORT' : 'ZONA LIKUIDASI LONG'} ·{' '}
                  {fmtNum(Math.abs(heat.largest.distPct), 2)}% DARI HARGA
                </p>
              </div>
            )}
            <div className="mt-2 space-y-1">
              <div className="kv">
                <span className="k">Zona long terdekat (bawah)</span>
                <span className="tnum text-[11px] text-down">
                  {heat.nearestLong ? `${fmtPrice(heat.nearestLong.price)} (${fmtNum(heat.nearestLong.distPct, 2)}%)` : '—'}
                </span>
              </div>
              <div className="kv">
                <span className="k">Zona short terdekat (atas)</span>
                <span className="tnum text-[11px] text-up">
                  {heat.nearestShort ? `${fmtPrice(heat.nearestShort.price)} (+${fmtNum(heat.nearestShort.distPct, 2)}%)` : '—'}
                </span>
              </div>
            </div>
            <p className="mt-2 font-mono text-[8px] leading-relaxed text-ink-4">
              METODOLOGI: bobot posisi = volume kandil nyata (15m); entry ≈ typical price (H+L+C)/3; tier leverage tetap 10×→40%,
              25×→30%, 50×→20%, 100×→10%; harga likuidasi long = entry×(1−0,995/L), short = entry×(1+0,995/L); bucket log 0,5%;
              skala USD = OI aktif ÷ 2 per sisi. Distribusi leverage agregat riil tidak tersedia gratis — angka adalah ESTIMASI
              konsisten &amp; bisa direplikasi, bukan data posisi aktual.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
