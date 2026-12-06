// ============================================================
// HELPER KUOTES SERVER — Yahoo Finance v8 & Stooq (tanpa key)
// ------------------------------------------------------------
// Yahoo & Stooq tidak membuka CORS untuk browser → semua fetch di sisi
// server (API routes kita), dengan User-Agent yang wajar.
// Semua nilai non-finite → null. Tidak ada fallback sintetis.
// ============================================================

import type { Candle } from './binance';
import { isNum } from './data-status';

const UA = "Mozilla/5.0 (compatible; SkandinaviaProject/1.0; +research)";

async function getJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { 'User-Agent': UA, Accept: 'application/json,text/plain,*/*' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function getText(url: string, timeoutMs = 15000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { 'User-Agent': UA, Accept: 'text/csv,text/plain,*/*' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Satu kali coba ulang dgn jeda — Yahoo kadang blip/drossle saat cold-start. */
export async function withRetry<T>(fn: () => Promise<T>, tries = 2, delayMs = 600): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < tries - 1) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw last;
}

function n(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return isNum(x) ? x : null;
}

// ---------- Yahoo v8 chart ----------

interface YahooChart {
  chart: {
    result: {
      meta: {
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        currency?: string;
        exchangeName?: string;
        shortName?: string;
        symbol?: string;
      };
      timestamp?: number[];
      indicators: {
        quote: {
          open?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          close?: (number | null)[];
          volume?: (number | null)[];
        }[];
      };
    }[];
    error: unknown;
  };
}

export interface YahooQuote {
  last: number | null;
  prevClose: number | null;
  changePct: number | null;
  volume: number | null; // volume hari terakhir (daily) — untuk range 1d bisa besar
  dayHigh: number | null;
  dayLow: number | null;
  time: number | null;
  currency: string | null;
  fiftyTwoHigh: number | null;
  fiftyTwoLow: number | null;
  candles: Candle[];
}

/** Chart Yahoo: 5d harian utk kuotes, 1d/5m utk sparkline intraday, 1y utk analisis. */
export async function yahooChart(
  symbol: string,
  range: '1d' | '5d' | '6mo' | '1y' = '5d',
  interval: '1d' | '1h' | '15m' | '5m' = '1d',
): Promise<YahooQuote> {
  const d = await getJson<YahooChart>(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol,
    )}?range=${range}&interval=${interval}&includePrePost=false`,
  );
  const r = d.chart?.result?.[0];
  if (!r) throw new Error(`YAHOO: data kosong utk ${symbol}`);
  const q = r.indicators?.quote?.[0] ?? {};
  const candles: Candle[] = [];
  const ts = r.timestamp ?? [];
  for (let i = 0; i < ts.length; i++) {
    const o = n(q.open?.[i]);
    const h = n(q.high?.[i]);
    const l = n(q.low?.[i]);
    const c = n(q.close?.[i]);
    const v = n(q.volume?.[i]);
    if (o === null || h === null || l === null || c === null) continue; // baris kosong dibuang
    candles.push({ time: ts[i], open: o, high: h, low: l, close: c, volume: v ?? 0 });
  }
  const last = n(r.meta.regularMarketPrice);
  const prev = n(r.meta.chartPreviousClose) ?? n(r.meta.previousClose);
  return {
    last,
    prevClose: prev,
    changePct: last !== null && prev !== null && prev > 0 ? ((last - prev) / prev) * 100 : null,
    volume: candles.length > 0 ? candles[candles.length - 1].volume : null,
    dayHigh: candles.length > 0 ? candles[candles.length - 1].high : null,
    dayLow: candles.length > 0 ? candles[candles.length - 1].low : null,
    time: n(r.meta.regularMarketTime) !== null ? (n(r.meta.regularMarketTime) as number) * 1000 : null,
    currency: r.meta.currency ?? null,
    fiftyTwoHigh: n(r.meta.fiftyTwoWeekHigh),
    fiftyTwoLow: n(r.meta.fiftyTwoWeekLow),
    candles,
  };
}

// ---------- Stooq (CSV) ----------

const STOOQ_INDEX: Record<string, string> = {
  spx: '^spx',
  ndq: '^ndq',
  dji: '^dji',
  ftse: '^ukx',
  nkx: '^nkx',
  jkse: '^jkse',
};

export function stooqIndexSymbol(key: string): string | null {
  return STOOQ_INDEX[key] ?? null;
}

/** CSV harian Stooq: Date,Open,High,Low,Close,Volume → Candle[] (menaik waktu). */
export async function stooqDaily(symbol: string): Promise<Candle[]> {
  const csv = await getText(`https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol)}&i=d`);
  const lines = csv.trim().split('\n');
  if (lines.length < 3) throw new Error(`STOOQ: CSV kosong utk ${symbol}`);
  const out: Candle[] = [];
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(',');
    if (c.length < 5) continue;
    const date = Date.parse(`${c[0]}T00:00:00Z`);
    const o = n(c[1]);
    const h = n(c[2]);
    const l = n(c[3]);
    const cl = n(c[4]);
    const v = n(c[5]);
    if (!Number.isFinite(date) || o === null || h === null || l === null || cl === null) continue;
    out.push({ time: Math.floor(date / 1000), open: o, high: h, low: l, close: cl, volume: v ?? 0 });
  }
  if (out.length === 0) throw new Error(`STOOQ: baris tidak valid utk ${symbol}`);
  return out;
}

/** Kuotes harian Stooq utk satu simbol (2 kandil terakhir → last/prev/change). */
export async function stooqQuote(symbol: string): Promise<YahooQuote> {
  const candles = await stooqDaily(symbol);
  const lastC = candles[candles.length - 1];
  const prevC = candles.length >= 2 ? candles[candles.length - 2] : null;
  const last = lastC.close;
  const prev = prevC ? prevC.close : null;
  return {
    last,
    prevClose: prev,
    changePct: prev !== null && prev > 0 ? ((last - prev) / prev) * 100 : null,
    volume: lastC.volume,
    dayHigh: lastC.high,
    dayLow: lastC.low,
    time: lastC.time * 1000,
    currency: null,
    fiftyTwoHigh: null,
    fiftyTwoLow: null,
    candles: candles.slice(-250),
  };
}
