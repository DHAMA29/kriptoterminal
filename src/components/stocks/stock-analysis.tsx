'use client';

// SEKSI SAHAM 3 — ANALISIS TEKNIKAL (indikator matematika murni, reuse
// indicators.ts): MA20/50/200, RSI(14), MACD(12,26,9), Bollinger %B,
// analisis volume (vs rerata 20 hari), Support/Resistance (pivot cluster),
// kinerja multi-periode (1M/3M/6M/1T) — PERIODE TERBESAR ditandai.
// Chart kandil SVG ringan + volume. Kandil dari /api/stock-candles
// (Yahoo→Stooq). Data kurang → '—' (tidak pernah asumsi netral).

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtNum, fmtPct, fmtPrice } from '@/lib/format';
import { isNum } from '@/lib/conn';
import { StatusPill, UpdatedAt, UnavailableNote } from '@/components/terminal/status';
import type { useStocksPage } from '@/hooks/use-stocks-page';
import {
  atrValues,
  bollingerValues,
  emaValues,
  macdValues,
  rsiValues,
  srLevels,
  smaValues,
  type SrLevel,
} from '@/lib/indicators';
import type { Candle } from '@/lib/binance';

type StocksPage = ReturnType<typeof useStocksPage>;

const UP = '#2ebd85';
const DOWN = '#f6465d';

/** Chart kandil harian ringan (SVG) + bar volume bawah. */
function MiniCandles({ candles, currency }: { candles: Candle[]; currency: string | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 900;
  const H = 260;
  const use = candles.slice(-140);
  if (use.length < 5) return null;
  let hi = -Infinity;
  let lo = Infinity;
  let maxVol = 0;
  for (const c of use) {
    hi = Math.max(hi, c.high);
    lo = Math.min(lo, c.low);
    maxVol = Math.max(maxVol, c.volume);
  }
  const pad = (hi - lo) * 0.06 || 1;
  hi += pad;
  lo -= pad;
  const chartH = 190;
  const volTop = 205;
  const step = W / use.length;
  const bw = Math.max(1.5, step * 0.62);
  const y = (p: number) => chartH - ((p - lo) / (hi - lo)) * (chartH - 10) - 5;
  const ma20 = smaValues(use.map((c) => c.close), 20);
  const ma50 = smaValues(use.map((c) => c.close), 50);
  const linePath = (vals: (number | null)[]): string => {
    let d = '';
    vals.forEach((v, i) => {
      if (v === null) return;
      d += `${d ? 'L' : 'M'}${(i * step + step / 2).toFixed(1)},${y(v).toFixed(1)}`;
    });
    return d;
  };
  const hc = hover !== null ? use[hover] : null;

  return (
    <div className="relative border-b border-edge">
      <svg
        width="100%"
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const vx = ((e.clientX - rect.left) / rect.width) * W;
          setHover(Math.max(0, Math.min(use.length - 1, Math.floor(vx / step))));
        }}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} y1={(chartH - 10) * f + 5} x2={W} y2={(chartH - 10) * f + 5} stroke="#16191e" strokeWidth="1" />
        ))}
        {use.map((c, i) => {
          const up = c.close >= c.open;
          const col = up ? UP : DOWN;
          const x = i * step + step / 2;
          const bodyTop = y(Math.max(c.open, c.close));
          const bodyBot = y(Math.min(c.open, c.close));
          return (
            <g key={c.time} opacity={hover === null || hover === i ? 1 : 0.82}>
              <line x1={x} y1={y(c.high)} x2={x} y2={y(c.low)} stroke={col} strokeWidth="1" />
              <rect x={x - bw / 2} y={bodyTop} width={bw} height={Math.max(1, bodyBot - bodyTop)} fill={up ? 'rgba(46,189,133,0.85)' : 'rgba(246,70,93,0.85)'} stroke={col} strokeWidth="0.5" />
              <rect x={x - bw / 2} y={volTop + (35 * (1 - c.volume / (maxVol || 1)))} width={bw} height={35 * (c.volume / (maxVol || 1))} fill={up ? 'rgba(46,189,133,0.35)' : 'rgba(246,70,93,0.35)'} />
            </g>
          );
        })}
        <path d={linePath(ma20)} fill="none" stroke="#38c8dc" strokeWidth="1.2" />
        <path d={linePath(ma50)} fill="none" stroke="#ffb000" strokeWidth="1.2" />
        <text x={6} y={14} fill="#646e7a" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          MA20 CYAN · MA50 AMBER · VOLUME 20% BAWAH
        </text>
        {hc && (
          <text x={W - 6} y={14} textAnchor="end" fill="#d8dce2" fontSize="10" fontFamily="IBM Plex Mono, monospace">
            {new Date(hc.time * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' })} · O {fmtPrice(hc.open)} H {fmtPrice(hc.high)} L {fmtPrice(hc.low)} C {fmtPrice(hc.close)} {currency ?? ''}
          </text>
        )}
        <text x={6} y={volTop + 12} fill="#646e7a" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          VOL
        </text>
      </svg>
    </div>
  );
}

function PeriodPerf({ candles }: { candles: Candle[] }) {
  const per: { label: string; days: number }[] = [
    { label: '1 MINGGU', days: 5 },
    { label: '1 BULAN', days: 21 },
    { label: '3 BULAN', days: 63 },
    { label: '6 BULAN', days: 126 },
  ];
  const last = candles[candles.length - 1]?.close;
  const rows = per.map(({ label, days }) => {
    const idx = candles.length - 1 - days;
    if (idx < 0 || last === undefined) return { label, pct: null, n: candles.length };
    const past = candles[idx].close;
    return { label, pct: past > 0 ? ((last - past) / past) * 100 : null, n: days };
  });
  const valid = rows.filter((r) => r.pct !== null);
  const biggest = valid.length > 0 ? valid.reduce((a, b) => (Math.abs(b.pct as number) > Math.abs(a.pct as number) ? b : a)) : null;
  return (
    <div>
      <h3 className="sec-head sec-head-cyan mb-1">KINERJA MULTI-PERIODE (KANDIL HARIAN)</h3>
      {rows.map((r) => (
        <div key={r.label} className="kv">
          <span className={cn('k', biggest?.label === r.label && 'text-amber')}>{biggest?.label === r.label ? '▲ ' : ''}{r.label}</span>
          <span className={cn('tnum text-[11px]', r.pct === null ? 'text-ink-4' : r.pct >= 0 ? 'text-up' : 'text-down', biggest?.label === r.label && 'font-semibold')}>
            {r.pct === null ? '— (riwayat kurang)' : fmtPct(r.pct)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function StockAnalysis({ s }: { s: StocksPage }) {
  const [tab, setTab] = useState<'chart' | 'indicators'>('chart');
  const d = s.candles.data;
  const candles = d?.candles ?? [];

  const tech = useMemo(() => {
    if (candles.length < 60) return null;
    const closes = candles.map((c) => c.close);
    const i = closes.length - 1;
    const rsi = rsiValues(closes);
    const macd = macdValues(closes);
    const ema20 = emaValues(closes, 20);
    const ema50 = emaValues(closes, 50);
    const ema200 = emaValues(closes, 200);
    const bb = bollingerValues(closes);
    const atr = atrValues(candles);
    const px = closes[i];
    const u = bb.upper[i];
    const l = bb.lower[i];
    const pB = u !== null && l !== null && u - l > 0 ? (px - l) / (u - l) : null;
    // volume analysis: 20 hari terakhir vs rerata sebelumnya
    const vols = candles.map((c) => c.volume);
    const v20 = vols.slice(-20);
    const vPrev = vols.slice(-40, -20);
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null);
    const vAvg20 = avg(v20);
    const vAvgPrev = avg(vPrev);
    const volDelta = vAvg20 !== null && vAvgPrev !== null && vAvgPrev > 0 ? (vAvg20 / vAvgPrev - 1) * 100 : null;
    const lastVolDelta = vAvg20 !== null && vAvg20 > 0 ? (vols[i] / vAvg20 - 1) * 100 : null;
    const levels: SrLevel[] = srLevels(candles, 5);
    const res = levels.find((lv) => lv.price > px)?.price ?? null;
    const sup = [...levels].reverse().find((lv) => lv.price < px)?.price ?? null;
    const e20 = ema20[i];
    const e50 = ema50[i];
    return {
      rsi: rsi[i],
      macdHist: macd.hist[i],
      macdState: macd.hist[i] !== null && (macd.hist[i - 1] ?? 0) <= 0 && (macd.hist[i] as number) > 0 ? 'CROSS NAIK' : (macd.hist[i] as number) !== null && (macd.hist[i - 1] ?? 0) >= 0 && (macd.hist[i] as number) < 0 ? 'CROSS TURUN' : (macd.hist[i] as number) !== null && (macd.hist[i] as number) > 0 ? 'BULLISH' : (macd.hist[i] as number) !== null ? 'BEARISH' : null,
      e20,
      e50,
      e200: ema200[i],
      trend: e20 !== null && e50 !== null ? (e20 > e50 * 1.001 ? 'NAIK' : e20 < e50 * 0.999 ? 'TURUN' : 'FLAT') : null,
      pB,
      atrPct: atr[i] !== null && isNum(atr[i]) ? ((atr[i] as number) / px) * 100 : null,
      volDelta,
      lastVolDelta,
      sup,
      res,
      supTouches: levels.find((lv) => lv.price === sup)?.touches ?? null,
      resTouches: levels.find((lv) => lv.price === res)?.touches ?? null,
      px,
    };
  }, [candles]);

  return (
    <div>
      {/* header simbol */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[12px] font-bold text-amber">{s.symbol}</span>
        <span className="font-mono text-[9px] tracking-[0.1em] text-ink-3">ANALISIS TEKNIKAL · KANDIL HARIAN ({candles.length} BAR)</span>
        <span className="ml-auto flex items-center gap-2">
          {(['chart', 'indicators'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn(
                'font-mono text-[9px] tracking-[0.1em]',
                tab === k ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
              )}
            >
              {k === 'chart' ? 'CHART' : 'INDIKATOR'}
            </button>
          ))}
          <StatusPill status={s.candles.status} />
          <UpdatedAt at={s.candles.at} status={s.candles.status} />
        </span>
      </div>

      {candles.length === 0 ? (
        <div className="px-3 py-4">
          <UnavailableNote>
            {s.candles.status === 'connecting'
              ? `MENGHUBUNGKAN… (KANDIL ${s.symbol})`
              : s.candles.status === 'error'
                ? `API ERROR — KANDIL ${s.symbol} TIDAK DAPAT DIAMBIL: ${s.candles.error ?? ''}`
                : `DATA UNAVAILABLE — KANDIL ${s.symbol} KOSONG DARI SEMUA SUMBER`}
          </UnavailableNote>
        </div>
      ) : (
        <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0 lg:border-r lg:border-edge">
            {tab === 'chart' ? (
              <MiniCandles candles={candles} currency={d?.currency ?? null} />
            ) : (
              <div className="grid gap-x-6 gap-y-3 px-3 py-3 sm:grid-cols-2">
                <div>
                  <h3 className="sec-head sec-head-purple mb-1">MA &amp; TREN</h3>
                  <div className="kv"><span className="k">MA20</span><span className="tnum text-[11px] text-cyan">{tech?.e20 !== null && tech?.e20 !== undefined ? fmtPrice(tech.e20) : '—'}</span></div>
                  <div className="kv"><span className="k">MA50</span><span className="tnum text-[11px] text-amber">{tech?.e50 !== null && tech?.e50 !== undefined ? fmtPrice(tech.e50) : '—'}</span></div>
                  <div className="kv"><span className="k">MA200</span><span className="tnum text-[11px] text-ink">{tech?.e200 !== null && tech?.e200 !== undefined ? fmtPrice(tech.e200) : '— (riwayat < 200)'}</span></div>
                  <div className="kv"><span className="k">Tren EMA20/50</span><span className={cn('tnum text-[11px] font-semibold', tech?.trend === 'NAIK' ? 'text-up' : tech?.trend === 'TURUN' ? 'text-down' : 'text-ink')}>{tech?.trend ?? '—'}</span></div>
                  <div className="kv"><span className="k">Harga</span><span className="tnum text-[11px] text-ink">{tech ? fmtPrice(tech.px) : '—'}</span></div>
                </div>
                <div>
                  <h3 className="sec-head sec-head-green mb-1">MOMENTUM</h3>
                  <div className="kv"><span className="k">RSI(14)</span><span className={cn('tnum text-[11px]', tech?.rsi === null || tech?.rsi === undefined ? 'text-ink-4' : (tech.rsi as number) >= 70 ? 'text-down' : (tech.rsi as number) <= 30 ? 'text-up' : 'text-ink')}>{tech?.rsi !== null && tech?.rsi !== undefined ? fmtNum(tech.rsi, 1) : '—'}</span></div>
                  <div className="kv"><span className="k">MACD hist</span><span className={cn('tnum text-[11px]', (tech?.macdHist ?? 0) > 0 ? 'text-up' : 'text-down')}>{tech?.macdHist !== null && tech?.macdHist !== undefined ? fmtNum(tech.macdHist, 3) : '—'}</span></div>
                  <div className="kv"><span className="k">Status MACD</span><span className="tnum text-[11px] text-ink">{tech?.macdState ?? '—'}</span></div>
                  <div className="kv"><span className="k">Bollinger %B</span><span className="tnum text-[11px] text-ink">{tech?.pB !== null && tech?.pB !== undefined ? `${fmtNum(tech.pB * 100, 0)}%` : '—'}</span></div>
                  <div className="kv"><span className="k">ATR(14) %</span><span className="tnum text-[11px] text-ink">{tech?.atrPct !== null && tech?.atrPct !== undefined ? `${fmtNum(tech.atrPct, 2)}%` : '—'}</span></div>
                </div>
                <div>
                  <h3 className="sec-head sec-head-amber mb-1">ANALISIS VOLUME</h3>
                  <div className="kv"><span className="k">Rerata 20h vs 20h sebelum</span><span className={cn('tnum text-[11px]', tech?.volDelta === null || tech?.volDelta === undefined ? 'text-ink-4' : (tech.volDelta as number) >= 0 ? 'text-up' : 'text-down')}>{tech?.volDelta !== null && tech?.volDelta !== undefined ? fmtPct(tech.volDelta) : '—'}</span></div>
                  <div className="kv"><span className="k">Volume hari ini vs rerata 20h</span><span className="tnum text-[11px] text-ink">{tech?.lastVolDelta !== null && tech?.lastVolDelta !== undefined ? fmtPct(tech.lastVolDelta) : '—'}</span></div>
                  <p className="mt-1 font-mono text-[8px] leading-relaxed text-ink-4">
                    Volume di atas rerata + harga naik = konfirmasi; di atas rerata + harga turun = distribusi. Semua dari data nyata.
                  </p>
                </div>
                <div>
                  <h3 className="sec-head sec-head-red mb-1">SUPPORT &amp; RESISTANCE (PIVOT CLUSTER)</h3>
                  <div className="kv"><span className="k">Resistensi terdekat</span><span className="tnum text-[11px] text-down">{tech?.res !== null && tech?.res !== undefined ? `${fmtPrice(tech.res)}${tech.resTouches ? ` (${tech.resTouches}× sentuh)` : ''}` : '—'}</span></div>
                  <div className="kv"><span className="k">Support terdekat</span><span className="tnum text-[11px] text-up">{tech?.sup !== null && tech?.sup !== undefined ? `${fmtPrice(tech.sup)}${tech.supTouches ? ` (${tech.supTouches}× sentuh)` : ''}` : '—'}</span></div>
                  <div className="kv"><span className="k">52W High / Low</span><span className="tnum text-[11px] text-ink">{d?.fiftyTwoHigh != null && d?.fiftyTwoLow != null ? `${fmtPrice(d.fiftyTwoLow)} – ${fmtPrice(d.fiftyTwoHigh)}` : '—'}</span></div>
                </div>
              </div>
            )}
          </div>
          <div className="min-w-0 px-3 py-3">
            <PeriodPerf candles={candles} />
            <div className="mt-3">
              <h3 className="sec-head sec-head-dim mb-1">SUMBER &amp; BATASAN</h3>
              <p className="font-mono text-[8px] leading-relaxed text-ink-4">
                Kandil harian: {d?.source ?? '—'} via /api/stock-candles (cache 10 mnt). Indikator: rumus standar (EMA, RSI Wilder,
                MACD, BB, ATR) dari indicators.ts — deterministik, tanpa curve-fitting. Fundamental (P/E, EPS) tidak tersedia tanpa
                key → TIDAK dihitung. Skor/label tidak dijual sebagai prediksi.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
