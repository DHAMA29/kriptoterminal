'use client';

// ============================================================
// ORKESTRATOR HALAMAN FOREX — semua lewat API server sendiri
// ------------------------------------------------------------
//   kuotes forex/emas   60 dtk   /api/forex       (Yahoo 1d/5m, cache 5 mnt)
//   berita forex        5 mnt    /api/forex-news  (RSS Investing/Yahoo/MW)
//   kalender ekonomi   10 mnt    /api/calendar    (ForexFactory, cache 15 mnt)
// ============================================================

import { useSource } from '@/lib/conn';
import {
  fetchCalendar,
  fetchForex,
  fetchForexNews,
  type CalPayload,
  type FxNewsPayload,
  type FxPayload,
} from '@/lib/forex';

export function useForexPage(demo: boolean) {
  const fx = useSource<FxPayload>(() => fetchForex(demo), 60_000, `fx|${demo}`, {
    isEmpty: (d) => d.rows.length === 0,
  });
  const news = useSource<FxNewsPayload>(() => fetchForexNews(demo), 5 * 60_000, `fxnews|${demo}`, {
    isEmpty: (d) => d.items.length === 0,
  });
  const cal = useSource<CalPayload>(() => fetchCalendar(demo), 10 * 60_000, `cal|${demo}`, {
    isEmpty: (d) => d.events.length === 0,
  });
  return { fx, news, cal };
}
