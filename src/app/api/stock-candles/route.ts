// /api/stock-candles — kandil harian utk analisis teknikal saham.
// Yahoo utama (1y harian, meta 52w), Stooq cadangan. Cache 10 menit
// per simbol (Map), stale-serve per simbol.

import { NextResponse } from 'next/server';
import { demoStockCandles } from '@/lib/demo';
import type { StockCandles } from '@/lib/stocks';
import { stooqQuote, yahooChart } from '@/lib/server-quote';

export const dynamic = 'force-dynamic';

const TTL_MS = 10 * 60_000;
const cache = new Map<string, { at: number; payload: StockCandles }>();

function parseSymbol(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/[^A-Z0-9.^-]/g, '');
  return s.length >= 1 && s.length <= 12 ? s : null;
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const symbol = parseSymbol(url.searchParams.get('symbol') ?? '');
  if (!symbol) {
    return NextResponse.json({ error: 'PARAM SYMBOL TIDAK VALID' }, { status: 400 });
  }
  if (url.searchParams.has('demo')) return NextResponse.json(demoStockCandles(symbol));

  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < TTL_MS) return NextResponse.json(hit.payload);

  const days = Math.min(365, Math.max(30, Number(url.searchParams.get('days') ?? 180)));
  const range = days > 180 ? '1y' : '6mo';
  const errors: string[] = [];

  try {
    const y = await yahooChart(symbol, range as '1y' | '6mo');
    const payload: StockCandles = {
      symbol,
      name: null,
      currency: y.currency,
      candles: y.candles,
      fiftyTwoHigh: y.fiftyTwoHigh,
      fiftyTwoLow: y.fiftyTwoLow,
      source: 'YAHOO',
      updatedAt: Date.now(),
      stale: false,
    };
    cache.set(symbol, { at: Date.now(), payload });
    return NextResponse.json(payload);
  } catch (e) {
    errors.push(`yahoo: ${(e as Error).message}`);
  }

  try {
    const s = await stooqQuote(symbol === 'BRK-B' ? 'brk-b.us' : `${symbol.toLowerCase()}.us`);
    const payload: StockCandles = {
      symbol,
      name: null,
      currency: null,
      candles: s.candles.slice(-days),
      fiftyTwoHigh: s.fiftyTwoHigh,
      fiftyTwoLow: s.fiftyTwoLow,
      source: 'STOOQ',
      updatedAt: Date.now(),
      stale: false,
    };
    cache.set(symbol, { at: Date.now(), payload });
    return NextResponse.json(payload);
  } catch (e) {
    errors.push(`stooq: ${(e as Error).message}`);
  }

  if (hit) return NextResponse.json({ ...hit.payload, stale: true });
  return NextResponse.json({ error: errors.join(' | ') }, { status: 502 });
}
