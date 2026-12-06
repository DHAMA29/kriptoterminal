// /api/indices — indeks saham global (S&P 500, NASDAQ, Dow, FTSE 100,
// Nikkei 225, IHSG). Yahoo utama, Stooq cadangan — keduanya tanpa key,
// diambil di sisi server. Cache 5 menit + stale-serve (aturan §4:
// bila sumber mati, kirim data terakhir ditandai stale, bukan angka palsu).

import { NextResponse } from 'next/server';
import { demoIndices } from '@/lib/demo';
import type { IndexRow, IndicesPayload } from '@/lib/stocks';
import { stooqQuote, stooqIndexSymbol, yahooChart, withRetry } from '@/lib/server-quote';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60_000;

const INDEX_DEFS: { key: string; name: string; yahoo: string }[] = [
  { key: 'spx', name: 'S&P 500', yahoo: '^GSPC' },
  { key: 'ndq', name: 'NASDAQ', yahoo: '^IXIC' },
  { key: 'dji', name: 'DOW JONES', yahoo: '^DJI' },
  { key: 'ftse', name: 'FTSE 100', yahoo: '^FTSE' },
  { key: 'nkx', name: 'NIKKEI 225', yahoo: '^N225' },
  { key: 'jkse', name: 'IHSG', yahoo: '^JKSE' },
];

let cache: { at: number; payload: IndicesPayload } | null = null;

async function fetchOne(def: (typeof INDEX_DEFS)[number]): Promise<IndexRow> {
  try {
    const y = await withRetry(() => yahooChart(def.yahoo, '5d'));
    if (y.last === null || y.changePct === null) throw new Error('YAHOO: nilai tidak lengkap');
    return {
      key: def.key,
      name: def.name,
      last: y.last,
      changePct: y.changePct,
      prevClose: y.prevClose ?? y.last - (y.last * y.changePct) / 100,
      time: y.time ?? Date.now(),
      source: 'YAHOO',
    };
  } catch {
    const sq = stooqIndexSymbol(def.key);
    if (!sq) throw new Error(`${def.key}: tidak ada fallback Stooq`);
    const s = await withRetry(() => stooqQuote(sq));
    if (s.last === null || s.changePct === null) throw new Error(`STOOQ: nilai tidak lengkap ${sq}`);
    return {
      key: def.key,
      name: def.name,
      last: s.last,
      changePct: s.changePct,
      prevClose: s.prevClose ?? s.last,
      time: s.time ?? Date.now(),
      source: 'STOOQ',
    };
  }
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) {
    return NextResponse.json(demoIndices());
  }

  const results = await Promise.allSettled(INDEX_DEFS.map(fetchOne));
  const indices: IndexRow[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') indices.push(r.value);
    else errors.push(`${INDEX_DEFS[i].key}: ${(r.reason as Error)?.message ?? 'gagal'}`);
  });

  if (indices.length > 0) {
    const payload: IndicesPayload = { indices, updatedAt: Date.now(), errors, stale: false };
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload);
  }

  // semua gagal → serve data terakhir ditandai STALE (tidak pernah ada → 502)
  if (cache) {
    return NextResponse.json({ ...cache.payload, stale: true });
  }
  return NextResponse.json(
    { indices: [], updatedAt: Date.now(), errors, stale: true } satisfies IndicesPayload,
    { status: 502 },
  );
}
