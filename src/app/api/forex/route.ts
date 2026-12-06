// /api/forex — kuotes forex & emas intraday (Yahoo v8 chart, range 1d /
// interval 5m): XAU/USD via COMEX GC=F (Yahoo tidak lagi menyediakan
// XAUUSD=X spot — proxy futures standar, label diungkap di UI), DXY, dan
// 7 major pairs. Setiap baris membawa sparkline intraday untuk tabel.
// Cache 5 menit + stale-serve (aturan data §4).

import { NextResponse } from 'next/server';
import { demoForex } from '@/lib/demo';
import type { FxRow, FxPayload } from '@/lib/forex';
import { yahooChart, withRetry } from '@/lib/server-quote';

export const dynamic = 'force-dynamic';

const FX_DEFS: { key: string; name: string; yahoo: string }[] = [
  { key: 'xauusd', name: 'EMAS — XAU/USD (COMEX GC=F)', yahoo: 'GC=F' },
  { key: 'dxy', name: 'DXY — INDEKS DOLAR AS', yahoo: 'DX-Y.NYB' },
  { key: 'eurusd', name: 'EUR/USD', yahoo: 'EURUSD=X' },
  { key: 'gbpusd', name: 'GBP/USD', yahoo: 'GBPUSD=X' },
  { key: 'usdjpy', name: 'USD/JPY', yahoo: 'USDJPY=X' },
  { key: 'audusd', name: 'AUD/USD', yahoo: 'AUDUSD=X' },
  { key: 'usdcad', name: 'USD/CAD', yahoo: 'USDCAD=X' },
  { key: 'usdchf', name: 'USD/CHF', yahoo: 'USDCHF=X' },
  { key: 'nzdusd', name: 'NZD/USD', yahoo: 'NZDUSD=X' },
];

let cache: { at: number; payload: FxPayload } | null = null;

async function fetchOne(def: (typeof FX_DEFS)[number]): Promise<FxRow> {
  // Futures/indeks (GC=F, DX-Y.NYB) tidak mengembalikan bar intraday untuk
  // range 1d di luar sesi (mis. akhir pekan) → strategi khusus: perubahan
  // HARIAN dari kandil harian 5d (terakhir vs sebelumnya) + sparkline dari
  // intraday 5d/15m (potongan terakhir). FX pairs tetap 1d/5m.
  if (def.key === 'xauusd' || def.key === 'dxy') {
    const [daily, intra] = await Promise.all([
      withRetry(() => yahooChart(def.yahoo, '5d', '1d')),
      withRetry(() => yahooChart(def.yahoo, '5d', '15m')),
    ]);
    if (daily.last === null) throw new Error(`YAHOO: nilai tidak lengkap ${def.yahoo}`);
    const cs = daily.candles;
    let chg = daily.changePct;
    if (cs.length >= 2 && cs[cs.length - 2].close > 0) {
      chg = ((cs[cs.length - 1].close - cs[cs.length - 2].close) / cs[cs.length - 2].close) * 100;
    }
    const closes = intra.candles
      .slice(-96)
      .map((c) => c.close)
      .filter((v) => Number.isFinite(v) && v > 0);
    return {
      key: def.key,
      name: def.name,
      last: daily.last,
      changePct: chg ?? 0,
      prevClose: cs.length >= 2 ? cs[cs.length - 2].close : daily.prevClose,
      spark: closes.filter((_, i) => i % 2 === 0),
      time: daily.time ?? Date.now(),
      source: 'YAHOO',
    };
  }

  const y = await withRetry(() => yahooChart(def.yahoo, '1d', '5m'));
  if (y.last === null || y.changePct === null) throw new Error(`YAHOO: nilai tidak lengkap ${def.yahoo}`);
  const closes = y.candles.map((c) => c.close).filter((v) => Number.isFinite(v) && v > 0);
  // sparkline dipadatkan ~1 titik / 15 menit agar payload ringan
  const spark = closes.filter((_, i) => i % 3 === 0);
  return {
    key: def.key,
    name: def.name,
    last: y.last,
    changePct: y.changePct,
    prevClose: y.prevClose,
    spark,
    time: y.time ?? Date.now(),
    source: 'YAHOO',
  };
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) {
    return NextResponse.json(demoForex());
  }

  const results = await Promise.allSettled(FX_DEFS.map(fetchOne));
  const rows: FxRow[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') rows.push(r.value);
    else errors.push(`${FX_DEFS[i].key}: ${(r.reason as Error)?.message ?? 'gagal'}`);
  });

  if (rows.length > 0) {
    const payload: FxPayload = { rows, updatedAt: Date.now(), errors, stale: false };
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload);
  }

  if (cache) {
    return NextResponse.json({ ...cache.payload, stale: true });
  }
  return NextResponse.json(
    { rows: [], updatedAt: Date.now(), errors, stale: true } satisfies FxPayload,
    { status: 502 },
  );
}
