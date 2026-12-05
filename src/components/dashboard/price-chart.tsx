'use client';

import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Card, CardContent } from '@/components/ui/card';
import type { Candle, Timeframe } from '@/lib/binance';
import { fmtPct, fmtPrice, TF_LABEL } from '@/lib/format';

interface PriceChartProps {
  candles: Candle[];
  symbol: string;
  tf: Timeframe;
  changePct: number | null;
}

/** Legenda OHLC ala terminal: huruf + nilai, diwarnai sesuai arah kandil terakhir. */
function OhlcLegend({ c }: { c: Candle }) {
  const up = c.close >= c.open;
  const cls = up ? 'text-up' : 'text-down';
  const items: [string, string][] = [
    ['O', fmtPrice(c.open)],
    ['H', fmtPrice(c.high)],
    ['L', fmtPrice(c.low)],
    ['C', fmtPrice(c.close)],
  ];
  return (
    <span className={`hidden items-baseline gap-2.5 font-mono text-[11px] tabular-nums md:inline-flex ${cls}`}>
      {items.map(([k, v]) => (
        <span key={k}>
          <span className="text-ink-4">{k}</span> {v}
        </span>
      ))}
    </span>
  );
}

export function PriceChart({ candles, symbol, tf, changePct }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#6b7686',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: '#131922' },
        horzLines: { color: '#131922' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: {
        borderColor: '#1c222b',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
      },
      rightPriceScale: { borderColor: '#1c222b' },
    });
    const cs = chart.addSeries(CandlestickSeries, {
      upColor: '#2ebd85',
      downColor: '#f6465d',
      borderVisible: false,
      wickUpColor: '#2ebd85',
      wickDownColor: '#f6465d',
    });
    const vs = chart.addSeries(HistogramSeries, {
      priceScaleId: '',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    chartRef.current = chart;
    candleRef.current = cs;
    volRef.current = vs;
    return () => {
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cs = candleRef.current;
    const vs = volRef.current;
    if (!cs || !vs || candles.length === 0) return;
    cs.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    vs.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(46,189,133,0.30)' : 'rgba(246,70,93,0.30)',
      })),
    );
    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  const last = candles.length > 0 ? candles[candles.length - 1] : null;
  const up = (changePct ?? 0) >= 0;

  return (
    <Card className="border-edge bg-panel">
      <CardContent className="px-4 pb-4 pt-3.5">
        <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-bold tracking-tight text-ink">{symbol}</span>
            <span className="rounded border border-edge-2 bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-ink-3">
              {TF_LABEL[tf]}
            </span>
          </div>
          {last && (
            <>
              <span
                className={`font-mono text-[13px] font-semibold tabular-nums ${up ? 'text-up' : 'text-down'}`}
              >
                {fmtPrice(last.close)}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${up ? 'text-up' : 'text-down'}`}
              >
                {fmtPct(changePct ?? 0)} 24j
              </span>
              <OhlcLegend c={last} />
            </>
          )}
        </div>
        <div ref={containerRef} className="relative h-[300px] w-full md:h-[360px]">
          {candles.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-[11px] leading-relaxed text-ink-4">
              Kandil belum tersedia — sumber harga sedang gagal/rate-limit.
              Grafik muncul otomatis begitu data kembali (refresh tiap 30 dtk).
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
