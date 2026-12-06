'use client';

// PANEL TENGAH — chart candlestick utama + volume + EMA/Bollinger,
// sub-panel RSI(14) & MACD(12,26,9) tersinkron, level S/R, marker sinyal.
// TF: 1m 5m 15m 1h 4h 1d 1w. Toggle indikator via chip.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  CHART_TFS,
  type Candle,
  type ChartTf,
  type PremiumIndex,
  type Ticker24,
} from '@/lib/binance';
import {
  bollingerValues,
  detectSignals,
  emaValues,
  macdValues,
  rsiValues,
  srLevels,
  techSummary,
} from '@/lib/indicators';
import { fmtClockWib, fmtNum, fmtPrice, fmtQty, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/utils';

const C = {
  bg: '#0b0b0c',
  text: '#646e7a',
  grid: '#16191e',
  border: '#1e2228',
  up: '#2ebd85',
  down: '#f6465d',
  amber: '#ffb000',
  cyan: '#38c8dc',
  purple: '#a684f8',
};

const CHART_BASE = {
  layout: {
    background: { type: ColorType.Solid, color: C.bg },
    textColor: C.text,
    fontSize: 10,
    fontFamily: "'IBM Plex Mono', ui-monospace, Menlo, monospace",
    attributionLogo: false, // matikan logo TV bawaan v5
  },
  grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
  crosshair: { mode: CrosshairMode.Normal },
  rightPriceScale: { borderColor: C.border, scaleMargins: { top: 0.08, bottom: 0.28 } },
  timeScale: { borderColor: C.border, timeVisible: true, secondsVisible: false },
  autoSize: true,
};

const TF_LABEL: Record<ChartTf, string> = {
  '1m': '1M',
  '5m': '5M',
  '15m': '15M',
  '1h': '1H',
  '4h': '4H',
  '1d': '1D',
  '1w': '1W',
};

interface Series {
  candle: ISeriesApi<'Candlestick'>;
  vol: ISeriesApi<'Histogram'>;
  ema20: ISeriesApi<'Line'>;
  ema50: ISeriesApi<'Line'>;
  ema200: ISeriesApi<'Line'>;
  bbUp: ISeriesApi<'Line'>;
  bbMid: ISeriesApi<'Line'>;
  bbLow: ISeriesApi<'Line'>;
  markers: ISeriesMarkersPluginApi<Time>;
  srLines: IPriceLine[];
}

interface HoverCandle {
  time: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export function ChartPanel({
  symbol,
  tf,
  onTf,
  candles,
  ticker,
  premium,
  oiUsd,
  loading,
}: {
  symbol: string;
  tf: ChartTf;
  onTf: (t: ChartTf) => void;
  candles: Candle[];
  ticker: Ticker24 | null;
  premium: PremiumIndex | null;
  oiUsd: number | null;
  loading: boolean;
}) {
  const [showEma, setShowEma] = useState(true);
  const [showBb, setShowBb] = useState(false);
  const [showSr, setShowSr] = useState(true);
  const [showSig, setShowSig] = useState(true);
  const [showVol, setShowVol] = useState(true);
  const [hoverC, setHoverC] = useState<HoverCandle | null>(null);

  const mainDiv = useRef<HTMLDivElement | null>(null);
  const rsiDiv = useRef<HTMLDivElement | null>(null);
  const macdDiv = useRef<HTMLDivElement | null>(null);
  const mainChart = useRef<IChartApi | null>(null);
  const rsiChart = useRef<IChartApi | null>(null);
  const macdChart = useRef<IChartApi | null>(null);
  const s = useRef<Partial<Series>>({});
  const rsiLine = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHist = useRef<ISeriesApi<'Histogram'> | null>(null);
  const macdLine = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSig = useRef<ISeriesApi<'Line'> | null>(null);
  const syncing = useRef(false);
  const fittedKey = useRef('');

  // ---------- derived analytics ----------
  const closes = useMemo(() => candles.map((c) => c.close), [candles]);
  const tech = useMemo(() => techSummary(candles), [candles]);
  const sr = useMemo(() => srLevels(candles), [candles]);
  const sigs = useMemo(() => detectSignals(candles), [candles]);
  const e20 = useMemo(() => emaValues(closes, 20), [closes]);
  const e50 = useMemo(() => emaValues(closes, 50), [closes]);
  const e200 = useMemo(() => emaValues(closes, 200), [closes]);
  const bb = useMemo(() => bollingerValues(closes), [closes]);
  const rsiS = useMemo(() => rsiValues(closes), [closes]);
  const macdS = useMemo(() => macdValues(closes), [closes]);

  const last = candles[candles.length - 1];
  const up = (ticker?.changePct ?? 0) >= 0;

  // kandil legend: yang di-hover crosshair, atau kandil terakhir
  const L: HoverCandle | null =
    hoverC ??
    (last
      ? { time: last.time, o: last.open, h: last.high, l: last.low, c: last.close, v: last.volume }
      : null);
  const Lidx = L ? candles.findIndex((c) => c.time === L.time) : -1;
  const prevC = Lidx > 0 ? candles[Lidx - 1] : null;
  const chg = L && prevC ? ((L.c - prevC.close) / prevC.close) * 100 : null;
  const e20v = Lidx >= 0 ? e20[Lidx] : null;
  const e50v = Lidx >= 0 ? e50[Lidx] : null;
  const e200v = Lidx >= 0 ? e200[Lidx] : null;

  const toLine = (vals: (number | null)[]) => {
    const out: { time: UTCTimestamp; value: number }[] = [];
    candles.forEach((c, i) => {
      const v = vals[i];
      if (v !== null && v !== undefined) out.push({ time: c.time as UTCTimestamp, value: v });
    });
    return out;
  };

  // ---------- create charts once ----------
  useEffect(() => {
    if (!mainDiv.current || !rsiDiv.current || !macdDiv.current) return;
    const mc = createChart(mainDiv.current, CHART_BASE);
    const rc = createChart(rsiDiv.current, {
      ...CHART_BASE,
      rightPriceScale: { borderColor: C.border, scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { ...CHART_BASE.timeScale, visible: false },
      handleScroll: false,
      handleScale: false,
    });
    const dcc = createChart(macdDiv.current, {
      ...CHART_BASE,
      rightPriceScale: { borderColor: C.border, scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { ...CHART_BASE.timeScale, visible: false },
      handleScroll: false,
      handleScale: false,
    });

    const candle = mc.addSeries(CandlestickSeries, {
      upColor: C.up,
      downColor: C.down,
      borderUpColor: C.up,
      borderDownColor: C.down,
      wickUpColor: C.up,
      wickDownColor: C.down,
    });
    const vol = mc.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });

    const line = (color: string, width: 1 | 2 = 1, style?: LineStyle) =>
      mc.addSeries(LineSeries, {
        color,
        lineWidth: width,
        lineStyle: style ?? LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

    const ema20 = line(C.amber);
    const ema50 = line(C.cyan);
    const ema200 = line(C.purple, 1, LineStyle.Solid);
    const bbUp = line(C.purple, 1, LineStyle.Dashed);
    const bbMid = line('#6f5bb0', 1, LineStyle.Dotted);
    const bbLow = line(C.purple, 1, LineStyle.Dashed);

    const markers = createSeriesMarkers(candle, []);

    const rl = rc.addSeries(
      LineSeries,
      { color: C.purple, lineWidth: 2, priceLineVisible: false, lastValueVisible: true },
    );
    rl.createPriceLine({ price: 70, color: '#464e58', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
    rl.createPriceLine({ price: 50, color: '#2a3038', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false });
    rl.createPriceLine({ price: 30, color: '#464e58', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });

    const mh = dcc.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false });
    const ml = dcc.addSeries(LineSeries, { color: C.amber, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const ms = dcc.addSeries(LineSeries, { color: C.cyan, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });

    mainChart.current = mc;
    rsiChart.current = rc;
    macdChart.current = dcc;
    s.current = { candle, vol, ema20, ema50, ema200, bbUp, bbMid, bbLow, markers, srLines: [] };
    rsiLine.current = rl;
    macdHist.current = mh;
    macdLine.current = ml;
    macdSig.current = ms;

    // legend mengikuti crosshair: tampilkan nilai kandil yang di-hover
    mc.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverC(null);
        return;
      }
      const cd = param.seriesData.get(candle) as
        | { open?: number; high?: number; low?: number; close?: number }
        | undefined;
      const vd = param.seriesData.get(vol) as { value?: number } | undefined;
      if (!cd || cd.open === undefined || cd.close === undefined) {
        setHoverC(null);
        return;
      }
      setHoverC({
        time: param.time as unknown as number,
        o: cd.open,
        h: cd.high ?? cd.open,
        l: cd.low ?? cd.open,
        c: cd.close,
        v: vd?.value ?? 0,
      });
    });

    // sinkron rentang: chart utama → sub chart
    mc.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r || syncing.current) return;
      syncing.current = true;
      try {
        rc.timeScale().setVisibleLogicalRange(r);
        dcc.timeScale().setVisibleLogicalRange(r);
      } catch {
        // abaikan
      }
      syncing.current = false;
    });

    return () => {
      mc.remove();
      rc.remove();
      dcc.remove();
      mainChart.current = null;
      rsiChart.current = null;
      macdChart.current = null;
      s.current = {};
    };
  }, []);

  // ---------- push data ----------
  useEffect(() => {
    const st = s.current;
    if (!st.candle || candles.length === 0) return;
    st.candle.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    st.vol?.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(46,189,133,0.4)' : 'rgba(246,70,93,0.4)',
      })),
    );
    st.ema20?.setData(toLine(e20));
    st.ema50?.setData(toLine(e50));
    st.ema200?.setData(toLine(e200));
    st.bbUp?.setData(toLine(bb.upper));
    st.bbMid?.setData(toLine(bb.mid));
    st.bbLow?.setData(toLine(bb.lower));
    rsiLine.current?.setData(toLine(rsiS));
    macdHist.current?.setData(
      candles.flatMap((c, i) => {
        const v = macdS.hist[i];
        return v === null || v === undefined
          ? []
          : [{ time: c.time as UTCTimestamp, value: v, color: v >= 0 ? 'rgba(46,189,133,0.55)' : 'rgba(246,70,93,0.55)' }];
      }),
    );
    macdLine.current?.setData(toLine(macdS.macd));
    macdSig.current?.setData(toLine(macdS.signal));

    const key = `${symbol}|${tf}`;
    if (fittedKey.current !== key) {
      fittedKey.current = key;
      const from = Math.max(0, candles.length - 160);
      mainChart.current?.timeScale().setVisibleLogicalRange({ from, to: candles.length + 4 });
    }

  }, [candles, e20, e50, e200, bb, rsiS, macdS, symbol, tf]);

  // ---------- marker sinyal ----------
  useEffect(() => {
    const mk = s.current.markers;
    if (!mk) return;
    const list: SeriesMarker<Time>[] = showSig
      ? sigs.map((g) => ({
          time: g.time as UTCTimestamp,
          position: g.type === 'buy' ? 'belowBar' : 'aboveBar',
          shape: g.type === 'buy' ? 'arrowUp' : 'arrowDown',
          color: g.type === 'buy' ? C.up : C.down,
          text: g.label,
          size: 1,
        }))
      : [];
    mk.setMarkers(list);
  }, [sigs, showSig]);

  // ---------- garis S/R ----------
  useEffect(() => {
    const st = s.current;
    if (!st.candle) return;
    for (const pl of st.srLines ?? []) {
      try {
        st.candle.removePriceLine(pl);
      } catch {
        // abaikan
      }
    }
    const lines: IPriceLine[] = [];
    if (showSr) {
      for (const l of sr.slice(0, 6)) {
        lines.push(
          st.candle.createPriceLine({
            price: l.price,
            color: l.kind === 'resistance' ? 'rgba(255,176,0,0.55)' : 'rgba(56,200,220,0.55)',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: l.kind === 'resistance' ? 'R' : 'S',
          }),
        );
      }
    }
    st.srLines = lines;
  }, [sr, showSr]);

  // ---------- toggle visibilitas ----------
  useEffect(() => {
    s.current.ema20?.applyOptions({ visible: showEma });
    s.current.ema50?.applyOptions({ visible: showEma });
    s.current.ema200?.applyOptions({ visible: showEma });
  }, [showEma]);
  useEffect(() => {
    s.current.vol?.applyOptions({ visible: showVol });
  }, [showVol]);
  useEffect(() => {
    s.current.bbUp?.applyOptions({ visible: showBb });
    s.current.bbMid?.applyOptions({ visible: showBb });
    s.current.bbLow?.applyOptions({ visible: showBb });
  }, [showBb]);

  const toggle = (on: boolean, set: (v: boolean) => void, label: string) => (
    <button
      type="button"
      onClick={() => set(!on)}
      aria-pressed={on}
      className={`border px-1.5 py-[2px] font-mono text-[9px] tracking-[0.1em] transition-colors ${
        on ? 'border-amber/60 text-amber' : 'border-edge text-ink-4 hover:text-ink-2'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-panel">
      {/* header instrumen */}
      <div className="flex h-11 shrink-0 flex-wrap items-center gap-x-5 gap-y-0.5 border-b border-edge bg-panel-2 px-3">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[15px] font-bold tracking-tight text-ink">{symbol.replace('USDT', '')}</span>
          <span className="hidden border border-edge px-1 py-px font-mono text-[8px] tracking-[0.14em] text-ink-4 sm:inline">
            USDT-PERP
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className={`tnum text-[16px] font-semibold ${up ? 'text-up' : 'text-down'}`}>
            {ticker ? fmtPrice(ticker.lastPrice) : last ? fmtPrice(last.close) : '—'}
          </span>
          {ticker && (
            <span className={`tnum text-[11px] ${up ? 'text-up' : 'text-down'}`}>
              {up ? '▲' : '▼'} {up ? '+' : ''}{fmtNum(ticker.changePct, 2)}%
            </span>
          )}
        </div>
        <div className="hidden items-center gap-x-4 gap-y-0 md:flex">
          <span className="font-mono text-[9px] tracking-[0.08em] text-ink-4">
            24H H <span className="tnum text-[10px] text-ink-2">{ticker ? fmtPrice(ticker.high) : '—'}</span>
          </span>
          <span className="font-mono text-[9px] tracking-[0.08em] text-ink-4">
            24H L <span className="tnum text-[10px] text-ink-2">{ticker ? fmtPrice(ticker.low) : '—'}</span>
          </span>
          <span className="font-mono text-[9px] tracking-[0.08em] text-ink-4">
            VOL <span className="tnum text-[10px] text-ink-2">{ticker ? fmtUsd(ticker.quoteVolume, 1) : '—'}</span>
          </span>
          <span className="font-mono text-[9px] tracking-[0.08em] text-ink-4">
            FUNDING{' '}
            <span className={`tnum text-[10px] ${(premium?.lastFundingRate ?? 0) >= 0 ? 'text-up' : 'text-down'}`}>
              {premium ? `${(premium.lastFundingRate * 100).toFixed(4)}%` : '—'}
            </span>
          </span>
          <span className="font-mono text-[9px] tracking-[0.08em] text-ink-4">
            OI <span className="tnum text-[10px] text-ink-2">{oiUsd ? fmtUsd(oiUsd, 1) : '—'}</span>
          </span>
        </div>
        <span className="ml-auto hidden font-mono text-[9px] tracking-[0.08em] text-ink-4 lg:inline">
          BINANCE FUTURES
        </span>
      </div>

      {/* toolbar TF + indikator (scroll horizontal di layar sempit) */}
      <div className="flex h-8 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-edge px-2 custom-scroll">
        {CHART_TFS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onTf(t)}
            className={`shrink-0 border px-1.5 py-[2px] font-mono text-[10px] font-semibold tracking-[0.08em] ${
              t === tf ? 'border-amber bg-amber text-background' : 'border-edge text-ink-3 hover:text-ink'
            }`}
          >
            {TF_LABEL[t]}
          </button>
        ))}
        <span className="mx-1 h-4 w-px shrink-0 bg-edge" />
        {toggle(showEma, setShowEma, 'EMA')}
        {toggle(showVol, setShowVol, 'VOL')}
        {toggle(showBb, setShowBb, 'BB')}
        {toggle(showSr, setShowSr, 'S/R')}
        {toggle(showSig, setShowSig, 'SINYAL')}
        <span className="ml-auto hidden shrink-0 pl-2 font-mono text-[9px] tracking-[0.08em] text-ink-4 sm:inline">
          {tech ? `RSI ${tech.rsi?.toFixed(1) ?? '—'} · ${tech.emaTrend}` : ''}
        </span>
      </div>

      {/* chart utama + sub panel */}
      <div className="relative min-h-0 flex-1">
        {candles.length === 0 && loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-panel font-mono text-[10px] tracking-[0.14em] text-ink-4">
            MEMUAT KANDIL…
          </div>
        )}
        {candles.length === 0 && !loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-panel px-6 text-center font-mono text-[10px] leading-relaxed tracking-[0.1em] text-ink-3">
            DATA KANDIL TIDAK TERSEDIA.
            <br />
            Binance mungkin membatasi akses IP — coba muat ulang beberapa saat lagi.
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-1 z-10 font-mono text-[9px] leading-4 text-ink-3">
          {L && (
            <>
              <span>
                {hoverC ? fmtClockWib(L.time * 1000) + ' · ' : ''}
                O <span className="tnum text-ink-2">{fmtPrice(L.o)}</span> H{' '}
                <span className="tnum text-ink-2">{fmtPrice(L.h)}</span> L{' '}
                <span className="tnum text-ink-2">{fmtPrice(L.l)}</span> C{' '}
                <span className={`tnum ${L.c >= L.o ? 'text-up' : 'text-down'}`}>{fmtPrice(L.c)}</span>
                {chg !== null && (
                  <span className={`tnum ${chg >= 0 ? 'text-up' : 'text-down'}`}>
                    {' '}({chg >= 0 ? '+' : ''}{fmtNum(chg, 2)}%)
                  </span>
                )}
              </span>
              {showVol && (
                <div>
                  VOL{' '}
                  <span className={cn('tnum', L.c >= L.o ? 'text-up/90' : 'text-down/90')}>
                    {fmtQty(L.v)}
                  </span>
                  <span className="tnum text-ink-4"> ≈ {fmtUsd(L.v * L.c, 1)}</span>
                </div>
              )}
            </>
          )}
          {showEma && (
            <div>
              EMA20 <span className="tnum" style={{ color: C.amber }}>{e20v ? fmtPrice(e20v) : '—'}</span>
              {' · '}EMA50 <span className="tnum" style={{ color: C.cyan }}>{e50v ? fmtPrice(e50v) : '—'}</span>
              {' · '}EMA200 <span className="tnum" style={{ color: C.purple }}>{e200v ? fmtPrice(e200v) : '—'}</span>
            </div>
          )}
        </div>
        <div ref={mainDiv} className="h-full w-full" />
      </div>

      <div className="flex h-[86px] shrink-0 items-stretch border-t border-edge">
        <div className="flex w-14 shrink-0 flex-col justify-center border-r border-edge bg-panel-2 px-1.5">
          <span className="font-mono text-[9px] tracking-[0.1em] text-purple">RSI 14</span>
          <span className={`tnum text-[11px] ${tech && (tech.rsi ?? 50) >= 70 ? 'text-down' : (tech?.rsi ?? 50) <= 30 ? 'text-up' : 'text-ink-2'}`}>
            {tech?.rsi?.toFixed(1) ?? '—'}
          </span>
          <span className="font-mono text-[8px] text-ink-4">{tech?.rsiZone ?? ''}</span>
        </div>
        <div ref={rsiDiv} className="min-w-0 flex-1" />
      </div>

      <div className="flex h-[92px] shrink-0 items-stretch border-t border-edge">
        <div className="flex w-14 shrink-0 flex-col justify-center border-r border-edge bg-panel-2 px-1.5">
          <span className="font-mono text-[9px] tracking-[0.1em] text-purple">MACD</span>
          <span className="tnum text-[9px] text-ink-4">12·26·9</span>
          <span className={`font-mono text-[8px] ${tech?.macdState === 'BULLISH' || tech?.macdState === 'CROSS NAIK' ? 'text-up' : tech?.macdState === 'BEARISH' || tech?.macdState === 'CROSS TURUN' ? 'text-down' : 'text-ink-4'}`}>
            {tech?.macdState ?? ''}
          </span>
        </div>
        <div ref={macdDiv} className="min-w-0 flex-1" />
      </div>
    </section>
  );
}
