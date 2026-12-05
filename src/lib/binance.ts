// Lapisan data: Binance Futures API publik (tanpa API key) + Fear & Greed.
// Semua fetch dilakukan di sisi BROWSER (CORS Binance terbuka untuk endpoint publik),
// sehingga tidak terpengaruh rate-limit IP server dan latensinya lebih rendah.

export type Timeframe = '15m' | '1h' | '4h' | '1d';

export const TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d'];

/** TF chart: 7 pilihan seperti terminal profesional. */
export type ChartTf = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';

export const CHART_TFS: ChartTf[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];

/**
 * Pemetaan TF chart → TF analisis derivatif (endpoint OI/LS hanya menerima
 * 5m/15m/30m/1h/2h/4h/6h/12h/1d, dan bobot skor komposit didefinisikan untuk
 * 15m/1h/4h/1d). Skalanya sama atau lebih panjang satu tingkat agar jendela
 * analisis tidak lebih pendek dari durasi chart.
 */
const ANALYSIS_MAP: Record<ChartTf, Timeframe> = {
  '1m': '15m',
  '5m': '15m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1d': '1d',
  '1w': '1d',
};

export const analysisTf = (tf: ChartTf): Timeframe => ANALYSIS_MAP[tf];

export const SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'BNBUSDT',
  'XRPUSDT',
  'DOGEUSDT',
] as const;

export interface Candle {
  time: number; // unix detik (pembukaan kandil)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface FundingPoint {
  rate: number; // fraksi (0.0001 = 0.01%)
  time: number; // unix detik
}

export interface RatioPoint {
  ratio: number;
  time: number;
}

export interface OiPoint {
  value: number; // USD (notional)
  time: number;
}

export interface DepthSummary {
  bidUsd: number;
  askUsd: number;
  imbalance: number; // (bid - ask) / (bid + ask), -1..+1
}

export interface Ticker24 {
  lastPrice: number;
  changePct: number;
  quoteVolume: number;
  high: number;
  low: number;
}

export interface PremiumIndex {
  markPrice: number;
  lastFundingRate: number;
  nextFundingTime: number; // unix ms
}

export interface Fng {
  value: number;
  label: string;
  time: number;
}

const FAPI = 'https://fapi.binance.com';

// Jumlah periode mundur untuk mengukur perubahan OI/harga per timeframe
// (dipilih agar jendela analisis mirip durasi trade pengguna).
const OI_LOOKBACK: Record<Timeframe, number> = { '15m': 4, '1h': 6, '4h': 6, '1d': 7 };

export const oiLookback = (tf: Timeframe): number => OI_LOOKBACK[tf];

async function getJson<T>(url: string, timeoutMs = 12000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}${body ? ` — ${body.slice(0, 140)}` : ''}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getKlines(
  symbol: string,
  tf: Timeframe | ChartTf,
  limit = 300,
): Promise<Candle[]> {
  const rows = await getJson<unknown[][]>(
    `${FAPI}/fapi/v1/klines?symbol=${symbol}&interval=${tf}&limit=${limit}`,
  );
  return rows.map((r) => ({
    time: Math.floor(Number(r[0]) / 1000),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

export async function getPremiumIndex(symbol: string): Promise<PremiumIndex> {
  const d = await getJson<Record<string, string>>(
    `${FAPI}/fapi/v1/premiumIndex?symbol=${symbol}`,
  );
  return {
    markPrice: Number(d.markPrice),
    lastFundingRate: Number(d.lastFundingRate),
    nextFundingTime: Number(d.nextFundingTime),
  };
}

export async function getFundingHistory(symbol: string, limit = 90): Promise<FundingPoint[]> {
  const rows = await getJson<{ fundingRate: string; fundingTime: string }[]>(
    `${FAPI}/fapi/v1/fundingRate?symbol=${symbol}&limit=${limit}`,
  );
  return rows.map((r) => ({
    rate: Number(r.fundingRate),
    time: Math.floor(Number(r.fundingTime) / 1000),
  }));
}

export async function getOiHistory(symbol: string, tf: Timeframe, limit = 100): Promise<OiPoint[]> {
  const rows = await getJson<{ sumOpenInterestValue: string; timestamp: string }[]>(
    `${FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=${tf}&limit=${limit}`,
  );
  return rows.map((r) => ({
    value: Number(r.sumOpenInterestValue),
    time: Math.floor(Number(r.timestamp) / 1000),
  }));
}

export async function getTopLs(symbol: string, tf: Timeframe, limit = 100): Promise<RatioPoint[]> {
  const rows = await getJson<{ longShortRatio: string; timestamp: string }[]>(
    `${FAPI}/futures/data/topLongShortPositionRatio?symbol=${symbol}&period=${tf}&limit=${limit}`,
  );
  return rows.map((r) => ({
    ratio: Number(r.longShortRatio),
    time: Math.floor(Number(r.timestamp) / 1000),
  }));
}

export async function getGlobalLs(
  symbol: string,
  tf: Timeframe,
  limit = 100,
): Promise<RatioPoint[]> {
  const rows = await getJson<{ longShortRatio: string; timestamp: string }[]>(
    `${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=${tf}&limit=${limit}`,
  );
  return rows.map((r) => ({
    ratio: Number(r.longShortRatio),
    time: Math.floor(Number(r.timestamp) / 1000),
  }));
}

export async function getTakerRatio(
  symbol: string,
  tf: Timeframe,
  limit = 100,
): Promise<RatioPoint[]> {
  const rows = await getJson<{ buySellRatio: string; timestamp: string }[]>(
    `${FAPI}/futures/data/takerlongshortRatio?symbol=${symbol}&period=${tf}&limit=${limit}`,
  );
  return rows.map((r) => ({
    ratio: Number(r.buySellRatio),
    time: Math.floor(Number(r.timestamp) / 1000),
  }));
}

// Ketimpangan order book dalam pita harga ±0.5% dari mid price.
export async function getDepthSummary(symbol: string, bandPct = 0.005): Promise<DepthSummary> {
  const d = await getJson<{ bids: [string, string][]; asks: [string, string][] }>(
    `${FAPI}/fapi/v1/depth?symbol=${symbol}&limit=100`,
  );
  const bestBid = Number(d.bids[0][0]);
  const bestAsk = Number(d.asks[0][0]);
  const mid = (bestBid + bestAsk) / 2;
  let bidUsd = 0;
  let askUsd = 0;
  for (const [p, q] of d.bids) {
    const px = Number(p);
    if (px >= mid * (1 - bandPct)) bidUsd += px * Number(q);
  }
  for (const [p, q] of d.asks) {
    const px = Number(p);
    if (px <= mid * (1 + bandPct)) askUsd += px * Number(q);
  }
  const total = bidUsd + askUsd;
  return {
    bidUsd,
    askUsd,
    imbalance: total > 0 ? (bidUsd - askUsd) / total : 0,
  };
}

export async function getTicker24(symbol: string): Promise<Ticker24> {
  const d = await getJson<Record<string, string>>(
    `${FAPI}/fapi/v1/ticker/24hr?symbol=${symbol}`,
  );
  return {
    lastPrice: Number(d.lastPrice),
    changePct: Number(d.priceChangePercent),
    quoteVolume: Number(d.quoteVolume),
    high: Number(d.highPrice),
    low: Number(d.lowPrice),
  };
}

export interface TickerAll extends Ticker24 {
  symbol: string;
}

/** Semua ticker futures USDT sekaligus (1 request) — untuk strip harga & top movers.
 * Bila fapi tidak tersedia (blokir/ban IP), fallback ke API spot dengan bentuk sama. */
export async function getTickersAll(): Promise<TickerAll[]> {
  try {
    const rows = await getJson<Record<string, string>[]>(`${FAPI}/fapi/v1/ticker/24hr`);
    return mapTickerRows(rows);
  } catch {
    const rows = await getJson<Record<string, string>[]>(
      'https://api.binance.com/api/v3/ticker/24hr',
    );
    return mapTickerRows(rows);
  }
}

function mapTickerRows(rows: Record<string, string>[]): TickerAll[] {
  return rows
    .filter((r) => r.symbol.endsWith('USDT') && !r.symbol.includes('_'))
    .map((r) => ({
      symbol: r.symbol,
      lastPrice: Number(r.lastPrice),
      changePct: Number(r.priceChangePercent),
      quoteVolume: Number(r.quoteVolume),
      high: Number(r.highPrice),
      low: Number(r.lowPrice),
    }));
}

/** Funding rate terakhir SEMUA simbol (1 request) → map simbol → rate fraksi. */
export async function getPremiumIndexAll(): Promise<Record<string, number>> {
  const rows = await getJson<Record<string, string>[]>(`${FAPI}/fapi/v1/premiumIndex`);
  const map: Record<string, number> = {};
  for (const r of rows) map[r.symbol] = Number(r.lastFundingRate);
  return map;
}

/** Open interest satuan dasar (misal BTC) — kalikan harga untuk dapat notional USD. */
export async function getOpenInterestBase(symbol: string): Promise<number> {
  const d = await getJson<{ openInterest: string; symbol: string }>(
    `${FAPI}/fapi/v1/openInterest?symbol=${symbol}`,
  );
  return Number(d.openInterest);
}

export interface GlobalMcap {
  totalUsd: number;
  changePct24h: number;
  btcDominance: number;
  ethDominance: number;
  coins: number;
}

/** Kapitalisasi pasar global + dominansi BTC/ETH dari CoinGecko (gratis, tanpa key). */
export async function getGlobalMcap(): Promise<GlobalMcap> {
  const d = await getJson<{
    data: {
      total_market_cap: Record<string, number>;
      market_cap_change_percentage_24h_usd: number;
      market_cap_percentage: Record<string, number>;
      active_cryptocurrencies: number;
    };
  }>('https://api.coingecko.com/api/v3/global', 10000);
  return {
    totalUsd: d.data.total_market_cap.usd,
    changePct24h: d.data.market_cap_change_percentage_24h_usd,
    btcDominance: d.data.market_cap_percentage.btc,
    ethDominance: d.data.market_cap_percentage.eth,
    coins: d.data.active_cryptocurrencies,
  };
}

/** Order book mentah untuk panel bottom (harga, kuantitas). */
export interface DepthRow {
  price: number;
  qty: number;
}

export interface DepthFull {
  bids: DepthRow[];
  asks: DepthRow[];
}

export async function getDepthFull(symbol: string, limit = 20): Promise<DepthFull> {
  const d = await getJson<{ bids: [string, string][]; asks: [string, string][] }>(
    `${FAPI}/fapi/v1/depth?symbol=${symbol}&limit=${limit}`,
  );
  return {
    bids: d.bids.map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
    asks: d.asks.map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
  };
}

/** Ringkas depth penuh → agregat bid/ask USD dalam pita ±bandPct (untuk faktor book). */
export function summarizeDepth(d: DepthFull, bandPct = 0.005): DepthSummary {
  const bestBid = d.bids[0]?.price ?? 0;
  const bestAsk = d.asks[0]?.price ?? 0;
  const mid = (bestBid + bestAsk) / 2;
  let bidUsd = 0;
  let askUsd = 0;
  for (const r of d.bids) {
    if (r.price >= mid * (1 - bandPct)) bidUsd += r.price * r.qty;
  }
  for (const r of d.asks) {
    if (r.price <= mid * (1 + bandPct)) askUsd += r.price * r.qty;
  }
  const total = bidUsd + askUsd;
  return { bidUsd, askUsd, imbalance: total > 0 ? (bidUsd - askUsd) / total : 0 };
}

/** Trade terakhir (aggressor). isSell = baris merah (taker menjual). */
export interface Trade {
  id: number;
  price: number;
  qty: number;
  isSell: boolean;
  time: number; // unix ms
}

export async function getRecentTrades(symbol: string, limit = 40): Promise<Trade[]> {
  const rows = await getJson<
    { id: number; price: string; qty: string; isBuyerMaker: boolean; time: number }[]
  >(`${FAPI}/fapi/v1/trades?symbol=${symbol}&limit=${limit}`);
  return rows.map((r) => ({
    id: r.id,
    price: Number(r.price),
    qty: Number(r.qty),
    isSell: r.isBuyerMaker,
    time: r.time,
  }));
}

// Fear & Greed Index (agregat multi-sumber, sama seperti yang ditampilkan CoinGlass)
// dari api.alternative.me — gratis, tanpa key, CORS terbuka.
export async function getFng(): Promise<Fng | null> {
  try {
    const d = await getJson<{
      data: { value: string; value_classification: string; timestamp: string }[];
    }>('https://api.alternative.me/fng/?limit=1', 8000);
    const row = d.data?.[0];
    if (!row) return null;
    return {
      value: Number(row.value),
      label: row.value_classification,
      time: Number(row.timestamp) * 1000,
    };
  } catch {
    return null;
  }
}
