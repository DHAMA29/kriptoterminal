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

// ---------- Data demo halaman SAHAM (indeks, instrumen, berita, kandil) ----------

export function demoIndices() {
  const rows: [string, string, number, number][] = [
    ['spx', 'S&P 500', 6032.45, 0.34],
    ['ndq', 'NASDAQ', 19654.2, 0.62],
    ['dji', 'DOW JONES', 44820.1, -0.18],
    ['ftse', 'FTSE 100', 8262.3, 0.12],
    ['nkx', 'NIKKEI 225', 39120.8, -0.55],
    ['jkse', 'IHSG', 7241.65, 0.88],
  ];
  return {
    indices: rows.map(([key, name, last, changePct]) => ({
      key,
      name,
      last,
      changePct,
      prevClose: last / (1 + changePct / 100),
      time: Date.now() - 90_000,
      source: 'YAHOO' as const,
    })),
    updatedAt: Date.now(),
    errors: [],
    stale: false,
  };
}

export function demoStocks() {
  const rnd = mulberry32(59);
  const rows: [string, string, 'US' | 'IDX', number][] = [
    ['AAPL', 'Apple', 'US', 236.85],
    ['MSFT', 'Microsoft', 'US', 428.15],
    ['NVDA', 'NVIDIA', 'US', 138.62],
    ['GOOGL', 'Alphabet', 'US', 178.35],
    ['AMZN', 'Amazon', 'US', 208.44],
    ['META', 'Meta Platforms', 'US', 585.25],
    ['TSLA', 'Tesla', 'US', 352.56],
    ['BRK-B', 'Berkshire Hathaway B', 'US', 462.9],
    ['JPM', 'JPMorgan Chase', 'US', 243.7],
    ['V', 'Visa', 'US', 312.4],
    ['XOM', 'Exxon Mobil', 'US', 118.2],
    ['JNJ', 'Johnson & Johnson', 'US', 152.6],
    ['BBCA.JK', 'Bank Central Asia', 'IDX', 8750],
    ['BBRI.JK', 'Bank Rakyat Indonesia', 'IDX', 4210],
    ['BMRI.JK', 'Bank Mandiri', 'IDX', 4680],
    ['BBNI.JK', 'Bank Negara Indonesia', 'IDX', 4375],
    ['TLKM.JK', 'Telkom Indonesia', 'IDX', 2950],
    ['ASII.JK', 'Astra International', 'IDX', 5325],
    ['AMRT.JK', 'Sumber Alfaria Trijaya', 'IDX', 2345],
    ['ADRO.JK', 'Adaro Andalan Indonesia', 'IDX', 1955],
    ['UNVR.JK', 'Unilever Indonesia', 'IDX', 1620],
    ['GOTO.JK', 'GoTo Gojek Tokopedia', 'IDX', 66],
  ];
  return {
    rows: rows.map(([symbol, name, exchange, last]) => {
      const chg = (rnd() - 0.45) * 4;
      return {
        symbol,
        name,
        exchange,
        currency: exchange === 'US' ? 'USD' : 'IDR',
        last,
        changePct: chg,
        prevClose: last / (1 + chg / 100),
        volume: (rnd() * 20 + 2) * 1e6 * (exchange === 'US' ? 1 : 8),
        dayHigh: last * (1 + rnd() * 0.012),
        dayLow: last * (1 - rnd() * 0.012),
        time: Date.now() - 120_000,
        source: 'YAHOO' as const,
      };
    }),
    updatedAt: Date.now(),
    errors: [],
    stale: false,
  };
}

export function demoStockCandles(symbol: string) {
  const rnd = mulberry32(symbol.length * 13 + 5);
  const step = 86400;
  const now = Math.floor(Date.now() / step) * step;
  let price = 100 + rnd() * 300;
  const out: Candle[] = [];
  for (let i = 200; i >= 0; i--) {
    const drift = Math.sin(i / 30) * 0.006 + (rnd() - 0.48) * 0.018;
    const open = price;
    const close = open * (1 + drift);
    const high = Math.max(open, close) * (1 + rnd() * 0.008);
    const low = Math.min(open, close) * (1 - rnd() * 0.008);
    out.push({ time: now - i * step, open, high, low, close, volume: (2e6 + rnd() * 8e6) * 100 });
    price = close;
  }
  const hi = Math.max(...out.map((c) => c.high));
  const lo = Math.min(...out.map((c) => c.low));
  return {
    symbol,
    name: null,
    currency: 'USD',
    candles: out,
    fiftyTwoHigh: hi,
    fiftyTwoLow: lo,
    source: 'YAHOO' as const,
    updatedAt: Date.now(),
    stale: false,
  };
}

export function demoStockNews() {
  const now = Date.now();
  const raw: [string, string, 'EARNINGS' | 'REGULASI' | 'INSIDER' | 'M&A' | 'KORPORAT', string, string[]][] = [
    ['NVIDIA Laporkan Pendapatan Kuartal Naik 94% YoY, Melampaui Konsensus', 'NVIDIA quarterly revenue up 94% y/y, beats consensus', 'EARNINGS', 'Yahoo NVDA', ['NVDA']],
    ['Apple Pertimbangkan Akuisisi Startup AI Senilai $4 Miliar', 'Apple weighs $4 billion acquisition of AI startup', 'M&A', 'MarketWatch', ['AAPL']],
    ['Hedge Fund Menambah Kepemilikan Saham Microsoft Menurut Filing 13F', 'Hedge fund increases Microsoft stake per 13F filing', 'INSIDER', 'MarketWatch', ['MSFT']],
    ['Regulator Antitrust AS Perdalam Investigasi Praktik Iklan Alphabet', 'US antitrust regulator deepens probe into Alphabet ads', 'REGULASI', 'CNBC Bisnis', ['GOOGL']],
    ['Tesla Umumkan Buyback Saham $10 Miliar Setelah Earnings Melebihi Ekspektasi', 'Tesla announces $10B buyback after earnings beat', 'EARNINGS', 'Yahoo TSLA', ['TSLA']],
    ['Insider Amazon Menjual Saham Senilai $28 Juta Menurut Filing SEC', 'Amazon insider sells $28 million in shares per SEC filing', 'INSIDER', 'MarketWatch', ['AMZN']],
    ['Dividen Interim BBCA Naik 12%, Laba Bersih Q3 Tumbuh Dua Digit', 'BBCA interim dividend up 12%, Q3 net profit grows double digit', 'EARNINGS', 'Yahoo BBCA', ['BBCA.JK']],
    ['Asosiasi Bank Menanggapi Aturan Kredit Baru BI untuk Bank BUMN', 'Bank association responds to BI new credit rules for state banks', 'REGULASI', 'Yahoo BBRI', ['BBRI.JK']],
  ];
  return {
    items: raw.map(([title, en, category, source, tickers], i) => ({
      id: `demo-snews-${i}`,
      title: en,
      url: '#',
      source,
      category,
      publishedAt: now - (i + 1) * 27 * 60_000,
      tickers,
      excerpt: 'Data demo — pratinjau UI tanpa jaringan.',
    })),
    sources: FEEDS_DEMO.map((n) => ({ name: n, ok: true, count: 0 })),
    updatedAt: Date.now(),
    stale: false,
  };
}

const FEEDS_DEMO = ['Yahoo AAPL', 'Yahoo MSFT', 'Yahoo NVDA', 'Yahoo TSLA', 'Yahoo GOOGL', 'Yahoo AMZN', 'Yahoo META', 'Yahoo BRK-B', 'Yahoo BBCA', 'Yahoo BBRI', 'MarketWatch', 'CNBC Bisnis'];

// ---------- Whale demo (pola deterministik, bentuk identik buildWhaleFeed) ----------

export function demoWhaleFeed() {
  const rnd = mulberry32(67);
  const now = Date.now();
  const txs: {
    id: string;
    chain: 'BTC' | 'ETH';
    usd: number;
    ts: number;
    from: string | null;
    to: string | null;
    fromExchange: string | null;
    toExchange: string | null;
    score: number;
    flags: string[];
    kind: 'TRANSFER' | 'LARGE_TRANSFER' | 'SELL_RISK' | 'BUY_RISK' | 'SUSPICIOUS';
    z: number | null;
  }[] = [];
  for (let i = 0; i < 18; i++) {
    const chain = rnd() < 0.55 ? 'BTC' : 'ETH';
    const big = rnd() < 0.3;
    const usd = big ? 5e6 + rnd() * 40e6 : 1e6 + rnd() * 3e6;
    const isExchangeTo = chain === 'ETH' && rnd() < 0.35;
    const isExchangeFrom = chain === 'ETH' && !isExchangeTo && rnd() < 0.3;
    const suspicious = big && rnd() < 0.35;
    const z = (usd / 1e6 - 8) / 6;
    txs.push({
      id: `demo${i}${chain}`,
      chain,
      usd,
      ts: now - rnd() * 60 * 60_000,
      from: chain === 'ETH' ? `0x${rnd().toString(16).slice(2, 10).padEnd(8, '0')}a1` : null,
      to: chain === 'ETH' ? `0x${rnd().toString(16).slice(2, 10).padEnd(8, '0')}b2` : null,
      fromExchange: isExchangeFrom ? 'Binance 14' : null,
      toExchange: isExchangeTo ? 'Binance Hot Wallet' : null,
      score: suspicious ? 62 + Math.round(rnd() * 30) : Math.min(99, Math.round(Math.abs(z) * 18)),
      flags: [
        ...(z > 1.5 ? ['ANOMALI'] : []),
        ...(big && rnd() < 0.5 ? ['BURST'] : []),
        ...(big && rnd() < 0.4 ? ['KONSENTRASI'] : []),
        ...(isExchangeTo ? ['INFLOW-EXCHANGE'] : []),
        ...(isExchangeFrom ? ['OUTFLOW-EXCHANGE'] : []),
      ],
      kind: suspicious
        ? 'SUSPICIOUS'
        : isExchangeTo
          ? 'SELL_RISK'
          : isExchangeFrom
            ? 'BUY_RISK'
            : usd >= 5e6
              ? 'LARGE_TRANSFER'
              : 'TRANSFER',
      z,
    });
  }
  return {
    txs: txs.sort((a, b) => b.ts - a.ts),
    stats: {
      btcCount: txs.filter((t) => t.chain === 'BTC').length,
      ethCount: txs.filter((t) => t.chain === 'ETH').length,
      btcUsd: txs.filter((t) => t.chain === 'BTC').reduce((a, t) => a + t.usd, 0),
      ethUsd: txs.filter((t) => t.chain === 'ETH').reduce((a, t) => a + t.usd, 0),
      burst: true,
      hhi: 0.31,
    },
    windowMin: 60,
    btcOk: true,
    ethOk: true,
  };
}

// ============================================================
// DEMO — FOREX / MAKRO / KALENDER / BERITA FOREX
// Data simulasi deterministik untuk mode ?demo=1 (selalu diberi label
// DEMO oleh UI). Bentuk identik dengan payload produksi.
// ============================================================

export function demoMacro() {
  const rows: [string, string, number, number, 'price' | 'yield', string][] = [
    ['dxy', 'DXY — INDEKS DOLAR AS', 105.42, -0.18, 'price', 'Dolar kuat (DXY naik) biasanya menekan BTC & emas; DXY turun = likuiditas longgar, cenderung bullish crypto.'],
    ['gold', 'EMAS — XAU/USD (COMEX GC=F)', 2654.3, 0.62, 'price', 'Safe haven utama. Emas & BTC sering bergerak searah saat ketidakpastian/inflasi tinggi.'],
    ['spx', 'S&P 500', 6032.45, 0.34, 'price', 'Saham AS. Korelasi BTC–S&P 500 cukup kuat; saham jatuh → crypto sering ikut tertekan.'],
    ['ndq', 'NASDAQ', 19654.2, 0.62, 'price', 'Indeks teknologi & aset risiko. NASDAQ naik = risk-on → biasanya mendukung BTC/altcoin.'],
    ['us10y', 'YIELD OBLIGASI AS 10 TAHUN', 4.62, -0.45, 'yield', 'Yield naik = uang berpindah ke obligasi tanpa risiko → menekan aset risiko termasuk crypto.'],
  ];
  return {
    rows: rows.map(([key, name, last, changePct, unit, why]) => ({
      key,
      name,
      last,
      changePct,
      unit,
      why,
      source: 'YAHOO' as const,
      time: Date.now() - 90_000,
    })),
    btcDominance: 51.8,
    totalMcapUsd: 1_743_675_399_530,
    mcapChangePct: 1.85,
    domSource: 'COINPAPRIKA' as const,
    updatedAt: Date.now(),
    errors: [],
    stale: false,
  };
}

/** Sparkline deterministik (gelombang + tren) — tidak pakai Math.random. */
function demoSpark(base: number, driftPct: number, n = 48): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 4.2) * base * 0.0016 + Math.sin(i / 11) * base * 0.0009;
    out.push(base * (1 + (driftPct / 100) * (i / n)) + wave);
  }
  return out;
}

export function demoForex() {
  const rows: [string, string, number, number][] = [
    ['xauusd', 'EMAS — XAU/USD (COMEX GC=F)', 2654.3, 0.62],
    ['dxy', 'DXY — INDEKS DOLAR AS', 105.42, -0.18],
    ['eurusd', 'EUR/USD', 1.0542, 0.12],
    ['gbpusd', 'GBP/USD', 1.2698, -0.05],
    ['usdjpy', 'USD/JPY', 150.24, 0.31],
    ['audusd', 'AUD/USD', 0.6412, 0.08],
    ['usdcad', 'USD/CAD', 1.4052, -0.11],
    ['usdchf', 'USD/CHF', 0.8866, -0.02],
    ['nzdusd', 'NZD/USD', 0.5901, 0.05],
  ];
  return {
    rows: rows.map(([key, name, last, changePct]) => ({
      key,
      name,
      last,
      changePct,
      prevClose: last / (1 + changePct / 100),
      spark: demoSpark(last, changePct),
      time: Date.now() - 120_000,
      source: 'YAHOO' as const,
    })),
    updatedAt: Date.now(),
    errors: [],
    stale: false,
  };
}

export function demoForexNews() {
  const base = Date.now();
  const mk = (
    min: number,
    tag: 'GOLD' | 'CRYPTO' | 'USD' | 'MACRO' | 'UMUM',
    source: string,
    title: string,
    excerpt: string,
  ) => ({
    id: `demo-fxnews-${min}-${title.slice(0, 20)}`,
    title,
    url: 'https://www.forexfactory.com/calendar',
    source,
    publishedAt: base - min * 60_000,
    tag,
    excerpt,
  });
  return {
    items: [
      mk(12, 'USD', 'Investing Forex', 'Dollar edges lower ahead of FOMC decision week', 'The dollar index slipped as traders trimmed bets ahead of the upcoming Fed meeting; focus shifts to guidance on the rate path.'),
      mk(38, 'GOLD', 'Yahoo Emas (GC=F)', 'Gold holds near two-week high as yields retreat', 'Bullion steadied above $2,650 with 10-year Treasury yields easing; traders await CPI data for direction.'),
      mk(64, 'MACRO', 'Investing Economic Indicators', 'Euro area PMIs beat expectations, euro steady vs dollar', 'Flash PMIs surprised to the upside; EUR/USD held near 1.0540 as markets reassess ECB rate-cut timing.'),
      mk(97, 'CRYPTO', 'MarketWatch', 'Bitcoin trades sideways as macro liquidity dominates flows', 'BTC stayed rangebound with realized volatility near lows; analysts point to dollar strength as the key constraint.'),
      mk(140, 'USD', 'Investing Forex', 'Fed officials signal patience on rate cuts before year-end', 'Several FOMC speakers pushed back on early easing; swap markets pared cut expectations for the next meeting.'),
      mk(188, 'GOLD', 'MarketWatch', 'Central-bank gold buying remains strong in latest survey', 'Official-sector demand continues to underpin bullion prices despite elevated yields.'),
    ],
    sources: [
      { name: 'Investing Forex', ok: true, count: 2 },
      { name: 'Investing Economic Indicators', ok: true, count: 1 },
      { name: 'Yahoo Emas (GC=F)', ok: true, count: 1 },
      { name: 'MarketWatch', ok: true, count: 2 },
    ],
    updatedAt: Date.now(),
    stale: false,
  };
}

export function demoCalendar() {
  const now = Date.now();
  const mk = (
    minFromNow: number,
    title: string,
    country: string,
    impact: 'High' | 'Medium' | 'Low' | 'Holiday',
    forecast: string,
    previous: string,
  ) => ({
    id: `demo-cal-${minFromNow}-${title.slice(0, 16).replace(/\W/g, '_')}`,
    title,
    country,
    date: now + minFromNow * 60_000,
    impact,
    forecast,
    previous,
    actual: '',
  });
  const events = [
    mk(45, 'Trade Balance', 'JPY', 'Medium', '', '-0.46T'),
    mk(120, 'FOMC Member Waller Speaks', 'USD', 'Medium', '', ''),
    mk(300, 'Core CPI m/m', 'USD', 'High', '0.3%', '0.3%'),
    mk(300, 'CPI y/y', 'USD', 'High', '2.6%', '2.7%'),
    mk(330, 'Crude Oil Inventories', 'USD', 'Medium', '', ''),
    mk(1120, 'Retail Sales m/m', 'GBP', 'Medium', '0.3%', '0.1%'),
    mk(1460, 'ECB President Lagarde Speaks', 'EUR', 'High', '', ''),
    mk(1700, 'Building Approvals m/m', 'AUD', 'Low', '', ''),
    mk(2200, 'GDP q/q (Prelim)', 'USD', 'High', '2.8%', '3.0%'),
    mk(2900, 'MPC Member Mann Speaks', 'GBP', 'Low', '', ''),
    mk(3400, 'Unemployment Rate', 'AUD', 'Medium', '4.2%', '4.1%'),
    mk(4300, 'Core PCE Price Index m/m', 'USD', 'High', '0.3%', '0.3%'),
  ];
  return {
    events,
    nextHigh: events.find((e) => e.impact === 'High') ?? null,
    updatedAt: Date.now(),
    stale: false,
    errors: [],
    sources: [
      { name: 'ForexFactory minggu ini', ok: true, count: events.length },
      { name: 'ForexFactory minggu depan', ok: true, count: 0 },
    ],
  };
}
