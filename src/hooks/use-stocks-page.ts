'use client';

// ============================================================
// ORKESTRATOR HALAMAN SAHAM — semuanya lewat API server sendiri
// ------------------------------------------------------------
//   indeks global   60 dtk   /api/indices   (Yahoo→Stooq, cache 5 mnt)
//   daftar saham    60 dtk   /api/stocks    (Yahoo per simbol, cache 5 mnt)
//   berita saham    5 mnt    /api/stock-news (RSS Yahoo/MW/CNBC)
//   kandil simbol   5 mnt    /api/stock-candles (Yahoo→Stooq, 1y harian)
// P/E, EPS, Dividend Yield tidak tersedia tanpa API key → kolom selalu
// UNAVAILABLE (transparan), tidak pernah angka karangan.
// ============================================================

import { useState } from 'react';
import { fetchIndices, fetchStockCandles, fetchStockNews, fetchStocks, type StockCandles, type StockNewsPayload, type StocksPayload, type IndicesPayload } from '@/lib/stocks';
import { useSource } from '@/lib/conn';

export function useStocksPage(demo: boolean) {
  const [symbol, setSymbol] = useState('AAPL');

  const indices = useSource<IndicesPayload>(
    () => fetchIndices(demo),
    60_000,
    `indices|${demo}`,
    { isEmpty: (d) => d.indices.length === 0 },
  );
  const stocks = useSource<StocksPayload>(
    () => fetchStocks(demo),
    60_000,
    `stocks|${demo}`,
    { isEmpty: (d) => d.rows.length === 0 },
  );
  const news = useSource<StockNewsPayload>(
    () => fetchStockNews(demo),
    5 * 60_000,
    `snews|${demo}`,
    { isEmpty: (d) => d.items.length === 0 },
  );
  const candles = useSource<StockCandles>(
    () => fetchStockCandles(symbol, demo, 365),
    5 * 60_000,
    `sc|${symbol}|${demo}`,
    { isEmpty: (d) => d.candles.length === 0 },
  );

  return { demo, symbol, setSymbol, indices, stocks, news, candles };
}
