// MODE DEMO — data simulasi deterministik (seed tetap) dengan bentuk identik
// dengan API asli. HANYA aktif bila URL memuat ?demo=1. Dipakai untuk pratinjau
// offline & pengujian UI; badge "DATA DEMO" selalu tampil saat aktif agar tidak
// pernah tertukar dengan data live.

import type { Candle, DepthSummary, FundingPoint, OiPoint, PremiumIndex, RatioPoint, Ticker24, Timeframe } from './binance';

export function isDemoActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // URL adalah satu-satunya sumber kebenaran: hapus ?demo=1 → langsung live
    return new URLSearchParams(window.location.search).has('demo');
  } catch {
    return false;
  }
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_PRICE: Record<string, number> = {
  BTCUSDT: 97450,
  ETHUSDT: 3420,
  SOLUSDT: 212,
  BNBUSDT: 690,
  XRPUSDT: 2.28,
  DOGEUSDT: 0.22,
};

const BASE_OI: Record<string, number> = {
  BTCUSDT: 8.2e9,
  ETHUSDT: 4.1e9,
  SOLUSDT: 1.4e9,
  BNBUSDT: 9e8,
  XRPUSDT: 7e8,
  DOGEUSDT: 5e8,
};

const STEP_S: Record<string, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800 };

export function demoCandles(symbol: string, tf: string, n = 300): Candle[] {
  const rnd = mulberry32(7);
  const step = STEP_S[tf];
  const now = Math.floor(Date.now() / step) * step;
  let price = BASE_PRICE[symbol] ?? 100;
  const out: Candle[] = [];
  for (let i = n; i >= 0; i--) {
    const drift = Math.sin(i / 22) * 0.0009 + (rnd() - 0.5) * 0.004;
    const open = price;
    const close = open * (1 + drift);
    const high = Math.max(open, close) * (1 + rnd() * 0.0018);
    const low = Math.min(open, close) * (1 - rnd() * 0.0018);
    out.push({
      time: now - i * step,
      open,
      high,
      low,
      close,
      volume: (2e3 + rnd() * 3e3) * (BASE_PRICE[symbol] ? 1 : 1),
    });
    price = close;
  }
  return out;
}

export function demoFunding(): FundingPoint[] {
  const rnd = mulberry32(11);
  const now = Date.now();
  const out: FundingPoint[] = [];
  for (let i = 89; i >= 0; i--) {
    const wave = Math.sin(i / 9) * 0.00012;
    const spike = rnd() < 0.08 ? (rnd() - 0.5) * 0.0008 : 0;
    out.push({ rate: 0.0001 + wave + spike + (rnd() - 0.5) * 0.00008, time: Math.floor((now - i * 8 * 3600 * 1000) / 1000) });
  }
  return out;
}

export function demoPremium(candles: Candle[]): PremiumIndex {
  const last = candles[candles.length - 1];
  const now = Date.now();
  const next = (Math.floor(now / (8 * 3600 * 1000)) + 1) * 8 * 3600 * 1000;
  return { markPrice: last.close, lastFundingRate: 0.00012, nextFundingTime: next };
}

export function demoOi(symbol: string, tf: string): OiPoint[] {
  const rnd = mulberry32(23);
  const step = STEP_S[tf];
  const now = Math.floor(Date.now() / step) * step;
  const base = BASE_OI[symbol] ?? 5e8;
  const out: OiPoint[] = [];
  let v = base * 0.96;
  for (let i = 99; i >= 0; i--) {
    v = v * (1 + (rnd() - 0.48) * 0.006 + Math.sin(i / 14) * 0.0004);
    out.push({ value: v, time: now - i * step });
  }
  return out;
}

export function demoRatios(base: number, seed: number, n = 100): RatioPoint[] {
  const rnd = mulberry32(seed);
  const now = Date.now();
  const out: RatioPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push({ ratio: Math.max(0.2, base + (rnd() - 0.5) * 0.25 + Math.sin(i / 10) * 0.08), time: now - i * 60000 });
  }
  return out;
}

export function demoDepth(): DepthSummary {
  const rnd = mulberry32(31);
  const bid = 6e6 + rnd() * 5e6;
  const ask = 6e6 + rnd() * 5e6;
  return { bidUsd: bid, askUsd: ask, imbalance: (bid - ask) / (bid + ask) };
}

/** Order book demo (bentuk identik getDepthFull). */
export function demoDepthFull(symbol: string): {
  bids: { price: number; qty: number }[];
  asks: { price: number; qty: number }[];
} {
  const rnd = mulberry32(symbol.length * 17 + 7);
  const px = BASE_PRICE[symbol] ?? 100;
  const tick = px * 0.0002;
  const bids: { price: number; qty: number }[] = [];
  const asks: { price: number; qty: number }[] = [];
  for (let i = 0; i < 20; i++) {
    bids.push({ price: px - tick * (i + 1), qty: (rnd() * 8 + 0.4) * (px / 1000 + 0.2) });
    asks.push({ price: px + tick * (i + 1), qty: (rnd() * 8 + 0.4) * (px / 1000 + 0.2) });
  }
  return { bids, asks };
}

/** Trades demo (bentuk identik getRecentTrades). */
export function demoTrades(symbol: string) {
  const rnd = mulberry32(symbol.length * 29 + 3);
  const px = BASE_PRICE[symbol] ?? 100;
  const now = Date.now();
  const out: { id: number; price: number; qty: number; isSell: boolean; time: number }[] = [];
  for (let i = 0; i < 40; i++) {
    out.push({
      id: 1e9 + i,
      price: px * (1 + (rnd() - 0.5) * 0.0006),
      qty: (rnd() * 3 + 0.05) * (px / 1000 + 0.1),
      isSell: rnd() < 0.48,
      time: now - i * 700,
    });
  }
  return out;
}

export function demoTicker(candles: Candle[]): Ticker24 {
  const last = candles[candles.length - 1];
  const win = candles.slice(-96);
  let hi = 0;
  let lo = Infinity;
  for (const c of win) {
    hi = Math.max(hi, c.high);
    lo = Math.min(lo, c.low);
  }
  const first = win[0].close;
  return {
    lastPrice: last.close,
    changePct: ((last.close - first) / first) * 100,
    quoteVolume: win.reduce((a, c) => a + c.volume * c.close, 0),
    high: hi,
    low: lo,
  };
}

const LIQ_SYMBOL_POOL = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT'];

export function demoLiqEvents(symbol: string): {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  qty: number;
  price: number;
  usd: number;
  ts: number;
}[] {
  const rnd = mulberry32(43);
  const now = Date.now();
  const out: {
    id: string;
    symbol: string;
    side: 'long' | 'short';
    qty: number;
    price: number;
    usd: number;
    ts: number;
  }[] = [];
  for (let i = 0; i < 140; i++) {
    // mode 'ALL' (halaman utama): sebar event ke simbol-simbol besar
    const sym = symbol === 'ALL' ? LIQ_SYMBOL_POOL[Math.floor(rnd() * LIQ_SYMBOL_POOL.length)] : symbol;
    const price = BASE_PRICE[sym] ?? 100;
    const ts = now - rnd() * 24 * 3600 * 1000;
    const side = rnd() < 0.55 ? 'long' : 'short';
    const usd = Math.exp(3 + rnd() * 3.6) * 1000; // ~ $20rb..$160rb
    const qty = usd / price;
    out.push({ id: `demo-${sym}-${i}`, symbol: sym, side, qty, price, usd, ts });
  }
  return out;
}

export const demoFng = { value: 23, label: 'Extreme Fear', time: Date.now() };

// ---------- Data demo halaman utama (indeks pasar & movers) ----------

export interface DemoMover {
  symbol: string;
  lastPrice: number;
  changePct: number;
  quoteVolume: number;
  funding: number;
  oiUsd: number;
}

const MOVERS: Omit<DemoMover, 'funding' | 'oiUsd'>[] = [
  { symbol: 'BTCUSDT', lastPrice: 97450.1, changePct: -1.24, quoteVolume: 28.4e9 },
  { symbol: 'ETHUSDT', lastPrice: 3421.5, changePct: 2.11, quoteVolume: 14.2e9 },
  { symbol: 'SOLUSDT', lastPrice: 212.44, changePct: -0.62, quoteVolume: 4.1e9 },
  { symbol: 'XRPUSDT', lastPrice: 2.2841, changePct: -3.14, quoteVolume: 3.6e9 },
  { symbol: 'DOGEUSDT', lastPrice: 0.22123, changePct: -1.92, quoteVolume: 2.2e9 },
  { symbol: 'BNBUSDT', lastPrice: 691.2, changePct: 0.44, quoteVolume: 1.6e9 },
  { symbol: 'ADAUSDT', lastPrice: 0.8912, changePct: 4.22, quoteVolume: 1.1e9 },
  { symbol: 'LINKUSDT', lastPrice: 22.907, changePct: -0.85, quoteVolume: 0.9e9 },
  { symbol: 'AVAXUSDT', lastPrice: 38.51, changePct: 1.12, quoteVolume: 0.7e9 },
  { symbol: 'PEPEUSDT', lastPrice: 0.00001912, changePct: 6.81, quoteVolume: 0.6e9 },
];

const MOVER_FUNDING = [0.000105, 0.000128, -0.000031, 0.000244, 0.000071, 0.00009, 0.000152, 0.000066, 0.000113, 0.000401];
const MOVER_OI = [8.2e9, 4.1e9, 1.4e9, 0.72e9, 0.51e9, 0.42e9, 0.31e9, 0.22e9, 0.18e9, 0.15e9];

export function demoOverview() {
  const movers: DemoMover[] = MOVERS.map((m, i) => ({ ...m, funding: MOVER_FUNDING[i], oiUsd: MOVER_OI[i] }));
  const fundingSum = movers.reduce((a, m) => a + m.funding, 0);
  const oiSum = movers.reduce((a, m) => a + m.oiUsd, 0);
  return {
    btc: { lastPrice: 97450.1, changePct: -1.24, quoteVolume: 28.4e9, high: 99100, low: 96210 },
    eth: { lastPrice: 3421.5, changePct: 2.11, quoteVolume: 14.2e9, high: 3489, low: 3371 },
    global: { totalUsd: 3.124e12, changePct24h: -0.82, btcDominance: 58.4, ethDominance: 12.1, coins: 17284 },
    fundingAvg: fundingSum / movers.length,
    oiSum: { value: oiSum, count: movers.length },
    movers,
  };
}

// ---------- Berita demo (pratinjau UI tanpa jaringan) ----------

export function demoNewsItems(): {
  id: string;
  title: string;
  titleId: string | null;
  url: string;
  source: string;
  category: 'MAKRO' | 'GEOPOLITIK' | 'REGULASI' | 'KRIPTO';
  impact: 'TINGGI' | 'SEDANG' | 'RENDAH';
  publishedAt: number;
  excerpt: string;
}[] {
  const now = Date.now();
  const min = 60_000;
  const raw: [string, string, string, 'MAKRO' | 'GEOPOLITIK' | 'REGULASI' | 'KRIPTO', 'TINGGI' | 'SEDANG' | 'RENDAH', number, string][] = [
    ['The Fed Isyaratkan Pemangkasan Suku Bunga Lebih Agresif Setelah Data Inflasi Melemah', 'The Fed signals faster rate cuts as inflation data softens', 'MarketWatch', 'MAKRO', 'TINGGI', 18, 'Pasarnya kini memperkirakan pemangkasan 50 bps pada pertemuan berikutnya. Aset berisiko seperti BTC biasanya naik saat ekspektasi suku bunga turun.'],
    ['Israel Melancarkan Serangan Udara ke Fasilitas Militer Iran, Harga Minyak Menguat', 'Israel launches airstrikes on Iranian military facilities, oil jumps', 'Al Jazeera', 'GEOPOLITIK', 'TINGGI', 42, 'Eskalasi Timur Tengah mendorong minyak & emas naik; kripto kerap turun sebentar saat ketakutan risiko meningkat.'],
    ['SEC Resmikan Persetujuan ETF Solana Spot dari Tiga Penerbit Besar', 'SEC approves three spot Solana ETFs from major issuers', 'NewsBTC', 'REGULASI', 'TINGGI', 55, 'Kabut regulasi bikin SOL melonjak 6%. Persetujuan ETF biasanya membuka pintu dana institusi besar.'],
    ['Rusia dan Ukraine Dilaporkan Sepakati Gencatan Senjata Sementara di Wilayah Timur', 'Russia and Ukraine agree temporary ceasefire in eastern regions', 'BBC Dunia', 'GEOPOLITIK', 'SEDANG', 88, 'Kabar damai melemahkan permintaan aset lindung nilai; pasar saham AS naik tipis.'],
    ['Data Pekerjaan AS Lebih Lemah dari Ekspektasi, Dollar Index Menurun ke 103.2', 'US jobs data misses expectations, dollar index slips to 103.2', 'CNBC Dunia', 'MAKRO', 'TINGGI', 121, 'Pasar kerja melemah menambah tekanan pada Fed untuk memangkas suku bunga. Dollar turun biasanya positif untuk BTC.'],
    ['Bitcoin Gagal Menembus Resistensi $100.000, Likuidasi Long Tembus $400 Juta dalam Sejam', 'Bitcoin fails at $100k resistance, $400M longs liquidated in one hour', 'NewsBTC', 'KRIPTO', 'TINGGI', 154, 'Penolakan di level psikologis memicu kaskade likuidasi posisi long di bursa futures.'],
    ['Pemerintah China Umumkan Paket Stimulus Baru Sektor Properti Senilai $300 Miliar', 'China unveils $300 billion property stimulus package', 'BBC Bisnis', 'MAKRO', 'SEDANG', 190, 'Stimulus besar bisa memicu aliran dana ke aset berisiko global termasuk kripto.'],
    ['Whale Memindahkan 12.000 BTC ke Cold Storage Setelah Terdiam 4 Tahun', 'Whale moves 12,000 BTC to cold storage after 4 years dormant', 'Cointelegraph', 'KRIPTO', 'SEDANG', 240, 'Pemindahan ke cold storage menandakan niat HOLD jangka panjang, bukan jual di bursa.'],
    ['Parlemen Eropa Percepat Pembahasan Aturan Stablecoin MiCA Tahap Dua', 'EU parliament fast-tracks second MiCA stablecoin rules', 'Decrypt', 'REGULASI', 'SEDANG', 310, 'Aturan stablecoin yang jelas menurunkan risiko hukum penerbit seperti USDT/USDC di Eropa.'],
    ['Dominasi BTC Naik ke 58.4% — Altcoin Melemah di Seluruh Papan Peringkat', 'Bitcoin dominance climbs to 58.4% as altcoins bleed', 'NewsBTC', 'KRIPTO', 'RENDAH', 380, 'Dana condong ke BTC saat pasar takut; altcoin butuh dominansi turun untuk rally.'],
    ['Houthi Serang Kapal Tanker di Laut Merah, Premi Asuransi Pelayaran Naik 40%', 'Houthi attack tanker in Red Sea, shipping insurance up 40%', 'Al Jazeera', 'GEOPOLITIK', 'SEDANG', 450, 'Gangguan jalur pelayaran menaikkan tekanan inflasi logistik global.'],
    ['Treasury AS Rilis Panduan DeFi Baru, Fokus pada Mixers dan Privasi', 'US Treasury issues new DeFi guidance targeting mixers', 'Decrypt', 'REGULASI', 'SEDANG', 520, 'Protokol privasi jadi sasaran; sentimen token privasi turun.'],
    ['Open Interest Futures BTC Tembus $46 Miliar, Level Tertinggi Sejak Maret', 'BTC futures open interest tops $46B, highest since March', 'Cointelegraph', 'KRIPTO', 'RENDAH', 610, 'OI tinggi = leverage besar di pasar; volatilitas berikutnya bisa tajam dua arah.'],
    ['Bank Sentral Eropa Potong Suku Bunga 25 bps, Sinyal Kebijakan Lebih Longgar', 'ECB cuts rates 25 bps, signals easier policy ahead', 'BBC Bisnis', 'MAKRO', 'SEDANG', 700, 'Pelonggaran likuiditas global bertahap mendukung aset berisiko jangka menengah.'],
  ];
  return raw.map(([title, en, source, category, impact, mins, excerpt], i) => ({
    id: `demo-news-${i}`,
    title: en,
    titleId: title,
    url: '#',
    source,
    category,
    impact,
    publishedAt: now - mins * min,
    excerpt,
  }));
}
