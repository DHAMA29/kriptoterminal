// ============================================================
// FOREX, EMAS & MAKRO GLOBAL — tipe + fetcher sisi browser
// ------------------------------------------------------------
// Semua data lewat API server sendiri (sumber luar tidak buka CORS):
//   /api/macro        — DXY, emas (COMEX GC=F), S&P 500, NASDAQ,
//                       yield US 10Y, dominasi BTC & total mcap
//                       (CoinPaprika → CoinGecko cadangan)
//   /api/forex        — XAU/USD + major pairs (Yahoo intraday 1d/5m)
//   /api/forex-news   — RSS Investing.com (Forex + Economic Indicators),
//                       Yahoo GC=F, MarketWatch
//   /api/calendar     — kalender ekonomi ForexFactory (JSON publik,
//                       cache server 15 menit agar tidak rate-limit)
// Catatan jujur: Yahoo tidak lagi menyediakan simbol spot XAUUSD=X →
// proxy standar COMEX Gold Futures (GC=F), selalu diberi label di UI.
// Sumber mati → '—' + status; tidak pernah ada angka karangan.
// ============================================================

// ---------- MAKRO GLOBAL ----------

export interface MacroRow {
  key: string;
  name: string;
  last: number;
  changePct: number;
  unit: 'price' | 'yield'; // yield ditampilkan sebagai % langsung
  why: string; // penjelasan satu baris: pengaruhnya ke crypto
  source: 'YAHOO' | 'STOOQ';
  time: number;
}

export interface MacroPayload {
  rows: MacroRow[];
  btcDominance: number | null;
  totalMcapUsd: number | null;
  mcapChangePct: number | null;
  domSource: 'COINPAPRIKA' | 'COINGECKO' | null;
  updatedAt: number;
  errors: string[];
  stale: boolean;
}

// ---------- FOREX / XAUUSD ----------

export interface FxRow {
  key: string;
  name: string;
  last: number;
  changePct: number;
  prevClose: number | null;
  spark: number[]; // potongan intraday 1d (5m, dipadatkan)
  time: number;
  source: 'YAHOO' | 'STOOQ';
}

export interface FxPayload {
  rows: FxRow[];
  updatedAt: number;
  errors: string[];
  stale: boolean;
}

// ---------- BERITA FOREX ----------

export type FxNewsTag = 'GOLD' | 'CRYPTO' | 'USD' | 'MACRO' | 'UMUM';

export interface FxNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: number;
  tag: FxNewsTag;
  excerpt: string;
}

export interface FxNewsPayload {
  items: FxNewsItem[];
  sources: { name: string; ok: boolean; count: number }[];
  updatedAt: number;
  stale: boolean;
}

// ---------- KALENDER EKONOMI (FOREXFACTORY) ----------

export type CalImpact = 'High' | 'Medium' | 'Low' | 'Holiday';

export interface CalEvent {
  id: string;
  title: string;
  country: string; // kode mata uang: USD, EUR, CNY, ...
  date: number; // unix ms
  impact: CalImpact;
  forecast: string;
  previous: string;
  actual: string;
}

export interface CalPayload {
  events: CalEvent[]; // hanya yang akan datang, urut menaik
  nextHigh: CalEvent | null; // acu berdampak TINGGI berikutnya
  updatedAt: number;
  stale: boolean;
  errors: string[];
  sources: { name: string; ok: boolean; count: number }[];
}

async function getJsonOrThrow<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchMacro(demo: boolean): Promise<MacroPayload> {
  return getJsonOrThrow(`/api/macro${demo ? '?demo=1' : ''}`);
}

export async function fetchForex(demo: boolean): Promise<FxPayload> {
  return getJsonOrThrow(`/api/forex${demo ? '?demo=1' : ''}`);
}

export async function fetchForexNews(demo: boolean): Promise<FxNewsPayload> {
  return getJsonOrThrow(`/api/forex-news${demo ? '?demo=1' : ''}`);
}

export async function fetchCalendar(demo: boolean): Promise<CalPayload> {
  return getJsonOrThrow(`/api/calendar${demo ? '?demo=1' : ''}`);
}
