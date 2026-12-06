// /api/stocks — daftar instrumen saham (US + IDX). Satu request Yahoo
// per simbol (chart 5d harian: harga, prev close, volume, high/low).
// P/E, EPS, Dividend Yield TIDAK tersedia di endpoint publik Yahoo
// tanpa key → tidak pernah dikirim dari sini (UI menandai UNAVAILABLE).
// Cache 5 menit + stale-serve.

import { NextResponse } from 'next/server';
import { demoStocks } from '@/lib/demo';
import type { StockRow, StocksPayload } from '@/lib/stocks';
import { yahooChart, withRetry } from '@/lib/server-quote';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60_000;

/** Daftar instrumen tetap & terdokumentasi (12 US + 10 IDX). */
export const STOCK_LIST: { symbol: string; name: string; exchange: 'US' | 'IDX' }[] = [
  { symbol: 'AAPL', name: 'Apple', exchange: 'US' },
  { symbol: 'MSFT', name: 'Microsoft', exchange: 'US' },
  { symbol: 'NVDA', name: 'NVIDIA', exchange: 'US' },
  { symbol: 'GOOGL', name: 'Alphabet', exchange: 'US' },
  { symbol: 'AMZN', name: 'Amazon', exchange: 'US' },
  { symbol: 'META', name: 'Meta Platforms', exchange: 'US' },
  { symbol: 'TSLA', name: 'Tesla', exchange: 'US' },
  { symbol: 'BRK-B', name: 'Berkshire Hathaway B', exchange: 'US' },
  { symbol: 'JPM', name: 'JPMorgan Chase', exchange: 'US' },
  { symbol: 'V', name: 'Visa', exchange: 'US' },
  { symbol: 'XOM', name: 'Exxon Mobil', exchange: 'US' },
  { symbol: 'JNJ', name: 'Johnson & Johnson', exchange: 'US' },
  { symbol: 'BBCA.JK', name: 'Bank Central Asia', exchange: 'IDX' },
  { symbol: 'BBRI.JK', name: 'Bank Rakyat Indonesia', exchange: 'IDX' },
  { symbol: 'BMRI.JK', name: 'Bank Mandiri', exchange: 'IDX' },
  { symbol: 'BBNI.JK', name: 'Bank Negara Indonesia', exchange: 'IDX' },
  { symbol: 'TLKM.JK', name: 'Telkom Indonesia', exchange: 'IDX' },
  { symbol: 'ASII.JK', name: 'Astra International', exchange: 'IDX' },
  { symbol: 'AMRT.JK', name: 'Sumber Alfaria Trijaya', exchange: 'IDX' },
  { symbol: 'ADRO.JK', name: 'Adaro Andalan Indonesia', exchange: 'IDX' },
  { symbol: 'UNVR.JK', name: 'Unilever Indonesia', exchange: 'IDX' },
  { symbol: 'GOTO.JK', name: 'GoTo Gojek Tokopedia', exchange: 'IDX' },
];

let cache: { at: number; payload: StocksPayload } | null = null;

async function fetchRow(def: (typeof STOCK_LIST)[number]): Promise<StockRow> {
  try {
    const y = await withRetry(() => yahooChart(def.symbol, '5d'));
    if (y.last === null) throw new Error('YAHOO: harga tidak ada');
    return {
      symbol: def.symbol,
      name: def.name,
      exchange: def.exchange,
      currency: y.currency,
      last: y.last,
      changePct: y.changePct,
      prevClose: y.prevClose,
      volume: y.volume,
      dayHigh: y.dayHigh,
      dayLow: y.dayLow,
      time: y.time,
      source: 'YAHOO',
    };
  } catch {
    // fallback Stooq: saham US memakai akhiran .us
    const s = def.exchange === 'US' ? await stooqQuoteSafe(def.symbol.toLowerCase()) : null;
    if (s && s.last !== null) {
      return {
        symbol: def.symbol,
        name: def.name,
        exchange: def.exchange,
        currency: null,
        last: s.last,
        changePct: s.changePct,
        prevClose: s.prevClose,
        volume: s.volume,
        dayHigh: s.dayHigh,
        dayLow: s.dayLow,
        time: s.time,
        source: 'STOOQ',
      };
    }
    throw new Error(`${def.symbol}: tidak tersedia dari semua sumber`);
  }
}

async function stooqQuoteSafe(sym: string) {
  try {
    const { stooqQuote } = await import('@/lib/server-quote');
    return await stooqQuote(`${sym}.us`);
  } catch {
    return null;
  }
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) return NextResponse.json(demoStocks());

  // konkurensi dibatasi (batch 6) agar tidak memicu throttle Yahoo
  const rows: StockRow[] = [];
  const errors: string[] = [];
  const BATCH = 6;
  for (let i = 0; i < STOCK_LIST.length; i += BATCH) {
    const batch = STOCK_LIST.slice(i, i + BATCH);
    const results = await Promise.allSettled(batch.map(fetchRow));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') rows.push(r.value);
      else errors.push((r.reason as Error)?.message ?? batch[j].symbol);
    });
  }

  if (rows.length > 0) {
    const payload: StocksPayload = { rows, updatedAt: Date.now(), errors, stale: false };
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload);
  }
  if (cache) return NextResponse.json({ ...cache.payload, stale: true });
  return NextResponse.json(
    { rows: [], updatedAt: Date.now(), errors, stale: true } satisfies StocksPayload,
    { status: 502 },
  );
}
