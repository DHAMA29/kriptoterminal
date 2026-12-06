// /api/macro — penggerak makro global yang paling mempengaruhi crypto:
// DXY, emas (COMEX GC=F proxy XAU/USD), S&P 500, NASDAQ, yield US 10Y,
// plus dominasi BTC & total market cap (CoinPaprika → CoinGecko cadangan).
// Yahoo utama, Stooq cadangan (indeks saja). Cache 5 menit + stale-serve
// (aturan data: sumber mati → kirim data terakhir ditandai stale, bukan 0 palsu).

import { NextResponse } from 'next/server';
import { demoMacro } from '@/lib/demo';
import type { MacroRow, MacroPayload } from '@/lib/forex';
import { stooqQuote, stooqIndexSymbol, yahooChart, withRetry } from '@/lib/server-quote';

export const dynamic = 'force-dynamic';

const MACRO_DEFS: { key: string; name: string; yahoo: string; unit: 'price' | 'yield'; why: string }[] = [
  {
    key: 'dxy',
    name: 'DXY — INDEKS DOLAR AS',
    yahoo: 'DX-Y.NYB',
    unit: 'price',
    why: 'Dolar kuat (DXY naik) biasanya menekan BTC & emas; DXY turun = likuiditas longgar, cenderung bullish crypto.',
  },
  {
    key: 'gold',
    name: 'EMAS — XAU/USD (COMEX GC=F)',
    yahoo: 'GC=F',
    unit: 'price',
    why: 'Safe haven utama. Emas & BTC sering bergerak searah saat ketidakpastian/inflasi tinggi.',
  },
  {
    key: 'spx',
    name: 'S&P 500',
    yahoo: '^GSPC',
    unit: 'price',
    why: 'Saham AS. Korelasi BTC–S&P 500 cukup kuat; saham jatuh → crypto sering ikut tertekan.',
  },
  {
    key: 'ndq',
    name: 'NASDAQ',
    yahoo: '^IXIC',
    unit: 'price',
    why: 'Indeks teknologi & aset risiko. NASDAQ naik = risk-on → biasanya mendukung BTC/altcoin.',
  },
  {
    key: 'us10y',
    name: 'YIELD OBLIGASI AS 10 TAHUN',
    yahoo: '^TNX',
    unit: 'yield',
    why: 'Yield naik = uang berpindah ke obligasi tanpa risiko → menekan aset risiko termasuk crypto.',
  },
];

let cache: { at: number; payload: MacroPayload } | null = null;

async function fetchOne(def: (typeof MACRO_DEFS)[number]): Promise<MacroRow> {
  try {
    const y = await withRetry(() => yahooChart(def.yahoo, '5d'));
    if (y.last === null || y.changePct === null) throw new Error('YAHOO: nilai tidak lengkap');
    // perubahan HARIAN eksplisit: kandil harian terakhir vs sebelumnya
    // (chartPreviousClose 5d = 5 hari lalu, bukan perubahan harian)
    const cs = y.candles;
    let chg = y.changePct;
    if (cs.length >= 2 && cs[cs.length - 2].close > 0) {
      chg = ((cs[cs.length - 1].close - cs[cs.length - 2].close) / cs[cs.length - 2].close) * 100;
    }
    return {
      key: def.key,
      name: def.name,
      last: y.last,
      changePct: chg,
      unit: def.unit,
      why: def.why,
      source: 'YAHOO',
      time: y.time ?? Date.now(),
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
      unit: def.unit,
      why: def.why,
      source: 'STOOQ',
      time: s.time ?? Date.now(),
    };
  }
}

interface PaprikaGlobal {
  market_cap_usd?: number;
  bitcoin_dominance_percentage?: number;
  market_cap_change_24h?: number;
}

interface CgGlobal {
  data?: {
    market_cap_percentage?: { btc?: number };
    total_market_cap?: { usd?: number };
    market_cap_change_percentage_24h_usd?: number;
  };
}

const fin = (v: unknown): number | null => {
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

async function fetchDominance(): Promise<{
  btcDominance: number | null;
  totalMcapUsd: number | null;
  mcapChangePct: number | null;
  source: 'COINPAPRIKA' | 'COINGECKO' | null;
}> {
  // Utama CoinPaprika (tanpa key, kuota longgar), cadangan CoinGecko /global.
  try {
    const res = await fetch('https://api.coinpaprika.com/v1/global', {
      signal: AbortSignal.timeout(9000),
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkandinaviaProject/1.0)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const g = (await res.json()) as PaprikaGlobal;
    const dom = fin(g.bitcoin_dominance_percentage);
    const cap = fin(g.market_cap_usd);
    if (dom === null || cap === null) throw new Error('PAPRIKA: nilai tidak lengkap');
    return {
      btcDominance: dom,
      totalMcapUsd: cap,
      mcapChangePct: fin(g.market_cap_change_24h),
      source: 'COINPAPRIKA',
    };
  } catch {
    const res = await fetch('https://api.coingecko.com/api/v3/global', {
      signal: AbortSignal.timeout(9000),
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkandinaviaProject/1.0)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const g = (await res.json()) as CgGlobal;
    const dom = fin(g.data?.market_cap_percentage?.btc);
    const cap = fin(g.data?.total_market_cap?.usd);
    if (dom === null || cap === null) throw new Error('COINGECKO: nilai tidak lengkap');
    return {
      btcDominance: dom,
      totalMcapUsd: cap,
      mcapChangePct: fin(g.data?.market_cap_change_percentage_24h_usd),
      source: 'COINGECKO',
    };
  }
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) {
    return NextResponse.json(demoMacro());
  }

  const [results, dom] = await Promise.all([
    Promise.allSettled(MACRO_DEFS.map(fetchOne)),
    fetchDominance().catch(() => null),
  ]);

  const rows: MacroRow[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') rows.push(r.value);
    else errors.push(`${MACRO_DEFS[i].key}: ${(r.reason as Error)?.message ?? 'gagal'}`);
  });

  const domErrors: string[] = [];
  if (!dom) domErrors.push('dominasi: sumber mcap offline');

  if (rows.length > 0) {
    const payload: MacroPayload = {
      rows,
      btcDominance: dom?.btcDominance ?? null,
      totalMcapUsd: dom?.totalMcapUsd ?? null,
      mcapChangePct: dom?.mcapChangePct ?? null,
      domSource: dom?.source ?? null,
      updatedAt: Date.now(),
      errors: [...errors, ...domErrors],
      stale: false,
    };
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload);
  }

  // semua gagal → serve data terakhir ditandai STALE (tidak pernah ada → 502)
  if (cache) {
    return NextResponse.json({ ...cache.payload, stale: true });
  }
  return NextResponse.json(
    {
      rows: [],
      btcDominance: null,
      totalMcapUsd: null,
      mcapChangePct: null,
      domSource: null,
      updatedAt: Date.now(),
      errors,
      stale: true,
    } satisfies MacroPayload,
    { status: 502 },
  );
}
