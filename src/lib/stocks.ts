// ============================================================
// SAHAM / INDEKS GLOBAL — tipe + fetcher sisi browser
// ------------------------------------------------------------
// Data diambil dari API kita sendiri (/api/indices, /api/stock-candles,
// /api/stock-news) yang menembak Stooq & Yahoo Finance di SISI SERVER
// (kedua sumber tidak membuka CORS untuk browser).
// Karena Yahoo tidak menyediakan P/E, EPS, Dividend Yield pada endpoint
// publik tanpa key — field tersebut SELALU "DATA UNAVAILABLE" di UI
// (tidak pernah angka karangan / 0 palsu).
// ============================================================

import type { Candle } from './binance';

export interface IndexRow {
  key: string;
  name: string;
  last: number;
  changePct: number;
  prevClose: number;
  time: number; // unix ms waktu data sumber
  source: 'YAHOO' | 'STOOQ';
}

export interface IndicesPayload {
  indices: IndexRow[];
  updatedAt: number;
  errors: string[];
  stale: boolean; // true = dilayani dari cache terakhir (sumber mati) → wajib ditampilkan
}

export interface StockRow {
  symbol: string;
  name: string;
  exchange: 'US' | 'IDX';
  currency: string | null; // USD / IDR — dari sumber
  last: number | null;
  changePct: number | null;
  prevClose: number | null;
  volume: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  time: number | null;
  source: 'YAHOO' | 'STOOQ' | null;
}

export interface StocksPayload {
  rows: StockRow[];
  updatedAt: number;
  errors: string[];
  stale: boolean;
}

export type StockNewsCat = 'EARNINGS' | 'REGULASI' | 'INSIDER' | 'M&A' | 'KORPORAT';

export interface StockNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  category: StockNewsCat;
  publishedAt: number;
  tickers: string[];
  excerpt: string;
}

export interface StockNewsPayload {
  items: StockNewsItem[];
  sources: { name: string; ok: boolean; count: number }[];
  updatedAt: number;
  stale: boolean;
}

export interface StockCandles {
  symbol: string;
  name: string | null;
  currency: string | null;
  candles: Candle[]; // daily
  fiftyTwoHigh: number | null;
  fiftyTwoLow: number | null;
  source: 'YAHOO' | 'STOOQ';
  updatedAt: number;
  stale: boolean;
}

async function getJsonOrThrow<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchIndices(demo: boolean): Promise<IndicesPayload> {
  return getJsonOrThrow(`/api/indices${demo ? '?demo=1' : ''}`);
}

export async function fetchStocks(demo: boolean): Promise<StocksPayload> {
  return getJsonOrThrow(`/api/stocks${demo ? '?demo=1' : ''}`);
}

export async function fetchStockCandles(
  symbol: string,
  demo: boolean,
  days = 180,
): Promise<StockCandles> {
  const p = new URLSearchParams({ symbol, days: String(days) });
  if (demo) p.set('demo', '1');
  return getJsonOrThrow(`/api/stock-candles?${p.toString()}`);
}

export async function fetchStockNews(demo: boolean): Promise<StockNewsPayload> {
  return getJsonOrThrow(`/api/stock-news${demo ? '?demo=1' : ''}`);
}
