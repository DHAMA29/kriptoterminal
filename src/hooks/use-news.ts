'use client';

// Hook berita: polling /api/news tiap 5 menit (server sudah cache 5 menit),
// refresh manual tersedia. Mode demo tetap lewat API (?demo=1) agar bentuk identik.

import { useCallback, useEffect, useState } from 'react';
import { fetchNews, type NewsPayload } from '@/lib/news';

export type { NewsPayload };

const NEWS_REFRESH_MS = 5 * 60_000;

export function useNews(demo: boolean) {
  const [data, setData] = useState<NewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manualTick, setManualTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await fetchNews(demo);
        if (!alive) return;
        setData(d);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setError((e as Error).message.slice(0, 140));
      } finally {
        if (alive) setLoading(false);
      }
    };
    const boot = setTimeout(load, 0);
    const iv = setInterval(load, NEWS_REFRESH_MS);
    return () => {
      alive = false;
      clearTimeout(boot);
      clearInterval(iv);
    };
  }, [demo, manualTick]);

  const refreshNow = useCallback(() => setManualTick((t) => t + 1), []);

  return { data, loading, error, refreshNow };
}
