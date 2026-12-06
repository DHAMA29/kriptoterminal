// ============================================================
// DATA LINTAS EXCHANGE — endpoint PUBLIK Bybit v5 & OKX v5 (tanpa key)
// ------------------------------------------------------------
// Semua baris hasil WAJIB ditandai sumber + timestamp-nya sendiri
// (aturan: jangan mencampur sumber tanpa label). CORS browser pada
// kedua API ini terbuka; bila diblok jaringan → status API ERROR
// ditampilkan per baris, TIDAK diganti nol/tebakan.
// ============================================================

import { isNum } from './data-status';

export interface XcTicker {
  source: 'BYBIT' | 'OKX';
  symbol: string; // bentuk Binance (BTCUSDT)
  lastPrice: number | null;
  fundingRate: number | null; // fraksi per 8 jam
  oiUsd: number | null;
  volumeUsd: number | null; // turnover 24 jam
  ts: number;
}

export interface XcLs {
  source: 'BYBIT';
  symbol: string;
  buyPct: number | null; // % akun long
  sellPct: number | null;
  ratio: number | null;
  ts: number;
}

async function getJson<T>(url: string, timeoutMs = 9000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return isNum(n) ? n : null;
}

/** Bybit linear ticker: harga, funding, OI (USD), turnover 24 jam. */
export async function fetchBybitTicker(binanceSymbol: string): Promise<XcTicker> {
  const d = await getJson<{ result?: { list?: Record<string, string>[] } }>(
    `https://api.bybit.com/v5/market/tickers?category=linear&symbol=${binanceSymbol}`,
  );
  const r = d.result?.list?.[0];
  if (!r) throw new Error('BYBIT: daftar kosong');
  return {
    source: 'BYBIT',
    symbol: binanceSymbol,
    lastPrice: num(r.lastPrice),
    fundingRate: num(r.fundingRate),
    oiUsd: num(r.openInterestValue),
    volumeUsd: num(r.turnover24h),
    ts: Date.now(),
  };
}

/** OKX swap ticker + funding + OI (USD). */
export async function fetchOkxTicker(binanceSymbol: string): Promise<XcTicker> {
  const instId = `${binanceSymbol.replace(/USDT$/, '')}-USDT-SWAP`;
  const [t, f, o] = await Promise.allSettled([
    getJson<{ data?: { last?: string; ts?: string }[] }>(
      `https://www.okx.com/api/v5/market/ticker?instId=${instId}`,
    ),
    getJson<{ data?: { fundingRate?: string }[] }>(
      `https://www.okx.com/api/v5/public/funding-rate?instId=${instId}`,
    ),
    getJson<{ data?: { oiUsd?: string }[] }>(
      `https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${instId}`,
    ),
  ]);
  const td = t.status === 'fulfilled' ? t.value.data?.[0] : undefined;
  const fd = f.status === 'fulfilled' ? f.value.data?.[0] : undefined;
  const od = o.status === 'fulfilled' ? o.value.data?.[0] : undefined;
  if (!td) throw new Error('OKX: ticker kosong');
  return {
    source: 'OKX',
    symbol: binanceSymbol,
    lastPrice: num(td.last),
    fundingRate: num(fd?.fundingRate),
    oiUsd: num(od?.oiUsd),
    volumeUsd: null,
    ts: Number(td.ts) || Date.now(),
  };
}

/** Bybit rasio akun long/short (persentase akun). */
export async function fetchBybitLs(
  binanceSymbol: string,
  period: '15min' | '1h' | '4h' | '1d',
): Promise<XcLs> {
  const d = await getJson<{ result?: { list?: Record<string, string>[]; ts?: string } }>(
    `https://api.bybit.com/v5/market/account-ratio?category=linear&symbol=${binanceSymbol}&period=${period}&limit=1`,
  );
  const r = d.result?.list?.[0];
  if (!r) throw new Error('BYBIT: rasio kosong');
  return {
    source: 'BYBIT',
    symbol: binanceSymbol,
    buyPct: num(r.buyRatio) === null ? null : Number(r.buyRatio) * 100,
    sellPct: num(r.sellRatio) === null ? null : Number(r.sellRatio) * 100,
    ratio: num(r.buyRatio) === null || num(r.sellRatio) === null ? null : Number(r.buyRatio) / Number(r.sellRatio),
    ts: Date.now(),
  };
}
