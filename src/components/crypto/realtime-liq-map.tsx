'use client';

// PETA CETAKAN LIKUIDASI ASLI — REALTIME (BUKAN ESTIMASI)
// ------------------------------------------------------------
// Sumber data: stream publik Binance `!forceOrder@arr` (WebSocket) yang
// sudah berjalan di hook useLiquidations — SETIAP CETAKAN likuidasi
// nyata diakumulasi lalu dikelompokkan per bucket harga (log 0,5%, sama
// dengan lib/heatmap.ts). Jendela waktu: 15m / 1h / 4h / 24h.
//
// Kejujuran data yang diungkap:
//   • Riwayat likuidasi Binance tidak tersedia via REST publik → peta ini
//     hanya mencakup SEJAK HALAMAN DIBUKA (cakupan ditampilkan eksplisit).
//   • Harga referensi = harga cetakan likuidasi terakhir simbol tsb.
//   • Peta agregat lintas-exchange penuh: Coinglass (kartu tautan di atas).
// Warna: LONG di-airkan (forced SELL) = MERAH · SHORT di-airkan (forced
// BUY) = HIJAU. Bucket terbesar diberi tanda amber (persentase terbesar).

import { useMemo, useState } from 'react';
import { useNow } from '@/lib/conn';
import { fmtClockWib, fmtNum, fmtPrice, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LiqEvent, WsStatus } from '@/hooks/use-liquidations';

const BUCKET = 0.005; // lebar bucket 0,5% (log)
const MAX_DIST = 12; // tampilkan bucket dalam ±12% dari harga referensi

const WINS: { key: string; label: string; ms: number }[] = [
  { key: '15m', label: '15 MENIT', ms: 15 * 60_000 },
  { key: '1h', label: '1 JAM', ms: 3_600_000 },
  { key: '4h', label: '4 JAM', ms: 4 * 3_600_000 },
  { key: '1d', label: '24 JAM', ms: 24 * 3_600_000 },
];

const SYMS = ['BTCUSDT', 'ETHUSDT'] as const;
type Sym = (typeof SYMS)[number];

interface RTBucket {
  price: number;
  longUsd: number;
  shortUsd: number;
  totalUsd: number;
  distPct: number;
  largest: boolean;
}

export function RealtimeLiqMap({
  events,
  openedAt,
  status,
}: {
  events: LiqEvent[];
  openedAt: number;
  status: WsStatus;
}) {
  const [sym, setSym] = useState<Sym>('BTCUSDT');
  const [winKey, setWinKey] = useState('1h');
  const [hover, setHover] = useState<RTBucket | null>(null);
  const now = useNow(1000) || Date.now();

  const win = WINS.find((w) => w.key === winKey) ?? WINS[1];

  const inWin = useMemo(
    () => events.filter((e) => e.symbol === sym && e.ts >= now - win.ms),
    [events, sym, win.ms, now],
  );

  // harga referensi: harga dari cetakan likuidasi terakhir simbol ini
  const refPrice = useMemo(() => {
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].symbol === sym && events[i].price > 0) return events[i].price;
    }
    return null;
  }, [events, sym]);

  const { view, totals, coveredMs, lastTs } = useMemo(() => {
    let longUsd = 0;
    let shortUsd = 0;
    let last = 0;
    const acc = new Map<number, { long: number; short: number }>();
    for (const e of inWin) {
      if (!(e.price > 0)) continue;
      last = Math.max(last, e.ts);
      const idx = Math.round(Math.log(e.price) / Math.log(1 + BUCKET));
      const a = acc.get(idx) ?? { long: 0, short: 0 };
      if (e.side === 'long') {
        a.long += e.usd;
        longUsd += e.usd;
      } else {
        a.short += e.usd;
        shortUsd += e.usd;
      }
      acc.set(idx, a);
    }
    let maxIdx = -1;
    let maxTotal = 0;
    for (const [idx, v] of acc) {
      const t = v.long + v.short;
      if (t > maxTotal) {
        maxTotal = t;
        maxIdx = idx;
      }
    }
    const list: RTBucket[] = [];
    for (const [idx, v] of acc) {
      const price = Math.exp(idx * Math.log(1 + BUCKET));
      const total = v.long + v.short;
      const dist = refPrice ? (price / refPrice - 1) * 100 : 0;
      if (Math.abs(dist) > MAX_DIST) continue;
      list.push({
        price,
        longUsd: v.long,
        shortUsd: v.short,
        totalUsd: total,
        distPct: dist,
        largest: idx === maxIdx,
      });
    }
    list.sort((a, b) => b.price - a.price);
    return {
      view: list,
      totals: { longUsd, shortUsd, count: inWin.length },
      coveredMs: Math.max(0, now - openedAt),
      lastTs: last,
    };
  }, [inWin, refPrice, now, openedAt]);

  const maxUsd = Math.max(...view.map((b) => b.totalUsd), 1e-9);
  const wsLive = status === 'live';
  const covered = coveredMs < win.ms;

  return (
    <div>
      {/* kontrol */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-edge bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">SIMBOL</span>
        {SYMS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSym(s)}
            className={cn(
              'font-mono text-[9px] tracking-[0.1em]',
              sym === s ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
            )}
          >
            {s.replace('USDT', '')}
          </button>
        ))}
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">JENDELA</span>
        {WINS.map((w) => (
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
        <span className="ml-auto flex items-center gap-3">
          <span className="border border-up/60 px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-up">
            CETAKAN ASLI Binance forceOrder — BUKAN ESTIMASI
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold tracking-[0.1em]',
              wsLive ? 'text-up' : status === 'connecting' ? 'text-amber' : 'text-down',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5',
                wsLive ? 'bg-up dot-live' : status === 'connecting' ? 'bg-amber dot-live' : 'bg-down',
              )}
            />
            {wsLive ? 'STREAM LIVE' : status === 'connecting' ? 'MENGHUBUNGKAN' : 'STREAM PUTUS'}
          </span>
        </span>
      </div>

      {!refPrice ? (
        <p className="px-3 py-4 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-ink-4">
          {status === 'connecting'
            ? 'MENGHUBUNGKAN STREAM LIKUIDASI BINANCE… CETAKAN PERTAMA AKAN MEMBUAT PETA.'
            : `BELUM ADA CETAKAN LIKUIDASI ${sym.replace('USDT', '')} SEJAK HALAMAN DIBUKA — peta terisi otomatis begitu ada likuidasi nyata di stream Binance. Tidak ada data karangan.`}
        </p>
      ) : (
        <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0 border-r border-edge px-3 py-2">
            <div className="mb-1 flex justify-between font-mono text-[8px] tracking-[0.1em] text-ink-4">
              <span>HARGA BUCKET · MERAH = LONG DI-AIRKAN (SELL) · HIJAU = SHORT DI-AIRKAN (BUY)</span>
              <span>USD TERCETAK</span>
            </div>
            <div className="space-y-px">
              {view.length === 0 && (
                <p className="px-1 py-2 font-mono text-[9px] tracking-[0.06em] text-ink-4">
                  SEMUA CETAKAN DI LUAR ±{MAX_DIST}% DARI HARGA REFERENSI — perbesar jendela waktu.
                </p>
              )}
              {view.map((b) => {
                const w = (b.totalUsd / maxUsd) * 100;
                const wLong = b.totalUsd > 0 ? (b.longUsd / b.totalUsd) * 100 : 0;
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
                    <span className={cn('tnum w-24 shrink-0 text-right text-[9px]', b.distPct >= 0 ? 'text-up/80' : 'text-down/80')}>
                      {fmtPrice(b.price)}
                    </span>
                    <span className="relative h-2.5 min-w-0 flex-1 bg-track">
                      <span className="absolute inset-y-0 left-0 bg-down/60" style={{ width: `${(wLong * w) / 100}%` }} />
                      <span
                        className="absolute inset-y-0 bg-up/60"
                        style={{ left: `${(wLong * w) / 100}%`, width: `${((100 - wLong) * w) / 100}%` }}
                      />
                      {b.largest && (
                        <span className="absolute inset-y-0 right-1 font-mono text-[8px] leading-3 text-amber">
                          ▲ TERBESAR
                        </span>
                      )}
                    </span>
                    <span className="tnum w-16 shrink-0 text-[9px] text-ink-3">{fmtUsd(b.totalUsd, 1)}</span>
                    <span className={cn('tnum w-16 shrink-0 text-[9px]', b.distPct >= 0 ? 'text-up/70' : 'text-down/70')}>
                      {b.distPct >= 0 ? '+' : ''}
                      {fmtNum(b.distPct, 2)}%
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 font-mono text-[9px] text-ink-3">
              {hover
                ? `HOVER: ${fmtPrice(hover.price)} · LONG ${fmtUsd(hover.longUsd, 1)} · SHORT ${fmtUsd(hover.shortUsd, 1)} · TOTAL ${fmtUsd(hover.totalUsd, 1)} · ${hover.distPct >= 0 ? '+' : ''}${fmtNum(hover.distPct, 2)}% DARI HARGA`
                : 'HOVER BARIS UNTUK DETAIL USD PER BUCKET.'}
            </p>
          </div>

          {/* ringkasan samping */}
          <div className="min-w-0 px-3 py-2">
            <h3 className="sec-head sec-head-green mb-1">RINGKASAN CETAKAN · {win.label}</h3>
            <div className="kv"><span className="k">Simbol</span><span className="tnum text-[11px] text-ink">{sym.replace('USDT', 'USDT-PERP')}</span></div>
            <div className="kv"><span className="k">Harga referensi (cetakan terakhir)</span><span className="tnum text-[11px] text-amber">{fmtPrice(refPrice)}</span></div>
            <div className="kv"><span className="k">Cetakan terakhir</span><span className="tnum text-[11px] text-ink">{lastTs ? `${fmtClockWib(lastTs)} WIB` : '—'}</span></div>
            <div className="kv"><span className="k">Jumlah cetakan</span><span className="tnum text-[11px] text-ink">{totals.count}</span></div>
            <div className="kv"><span className="k">Long di-airkan (sell)</span><span className="tnum text-[11px] text-down">{fmtUsd(totals.longUsd, 1)}</span></div>
            <div className="kv"><span className="k">Short di-airkan (buy)</span><span className="tnum text-[11px] text-up">{fmtUsd(totals.shortUsd, 1)}</span></div>
            <div className="kv">
              <span className="k">Cakupan data</span>
              <span className={cn('tnum text-[11px]', covered ? 'text-amber' : 'text-up')}>
                {covered ? `${Math.round(coveredMs / 60_000)} / ${Math.round(win.ms / 60_000)} MENIT` : 'PENUH'}
              </span>
            </div>
            <p className="mt-2 font-mono text-[8px] leading-relaxed text-ink-4">
              METODOLOGI: setiap cetakan likuidasi nyata dari stream forceOrder Binance dikelompokkan per bucket harga
              log 0,5% dan dijumlahkan USD-nya per jendela waktu. Riwayat likuidasi tidak tersedia via REST publik →
              akumulasi hanya SEJAK HALAMAN DIBUKA (cakupan diungkap di atas, bukan klaim 24 jam penuh). Peta agregat
              lintas-exchange lengkap: Coinglass (tautan di atas).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
