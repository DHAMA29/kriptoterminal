'use client';

// ============================================================
// HOOK STATUS DATA (CLIENT) — mesin status §4 di atas data-status.ts
// ------------------------------------------------------------
// useSource: polling REST dengan state machine live/stale/connecting/
// error/empty + aturan data:
//   • fetch pertama segera, lalu tiap intervalMs.
//   • sukses → live (atau empty bila isEmpty()).
//   • gagal → data lama dipertahankan + status stale; bila belum pernah
//     sukses → error. Pesan error asli dipertahankan utk transparansi.
//   • key berubah (simbol/TF) → data konteks lama tidak pernah bocor
//     (state diberi key; nilai efektif dihitung, tanpa setState di render).
// useNow: tick waktu utk umur data (mulai 0 → hindari mismatch hydration).
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataStatus, Src } from './data-status';

export type { DataStatus, Src };
export { isNum, safeNum, dataAgeSec } from './data-status';

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(iv);
  }, [ms]);
  return now;
}

export function useSource<T>(
  fetcher: () => Promise<T>,
  intervalMs: number,
  key: string,
  opts?: { isEmpty?: (d: T) => boolean; enabled?: boolean },
): Src<T> {
  // State DIBERI KEY: saat key berubah, nilai tampilan dihitung dari awal
  // (tanpa setState di render/effect) — data konteks lama tidak pernah bocor.
  interface Keyed {
    key: string;
    data: T | null;
    at: number;
    status: DataStatus;
    error: string | null;
  }
  const [state, setState] = useState<Keyed>({ key, data: null, at: 0, status: 'connecting', error: null });
  const [tick, setTick] = useState(0);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // nilai efektif: state lama diabaikan begitu key berubah (reset implisit)
  const eff: Keyed = state.key === key ? state : { key, data: null, at: 0, status: 'connecting', error: null };

  useEffect(() => {
    if (optsRef.current?.enabled === false) return;
    let disposed = false;

    // burst pembuka halaman bisa memicu rate-limit → sebelum menyatakan
    // API ERROR, coba ulang cepat 2× (2,5 dtk). Status tetap 'connecting'
    // selama belum pernah sukses — tidak pernah tampil 0 palsu.
    const RETRIES = 2;
    const RETRY_MS = 2500;

    const run = async (attempt = 0) => {
      try {
        const d = await fetcher();
        if (disposed) return;
        setState({
          key,
          data: d,
          at: Date.now(),
          status: optsRef.current?.isEmpty?.(d) ? 'empty' : 'live',
          error: null,
        });
      } catch (e) {
        if (disposed) return;
        if (attempt < RETRIES) {
          setTimeout(() => {
            if (!disposed) void run(attempt + 1);
          }, RETRY_MS);
          return;
        }
        setState((prev) => {
          const base = prev.key === key ? prev : { key, data: null, at: 0, status: 'connecting' as DataStatus, error: null as string | null };
          return {
            ...base,
            key,
            error: (e as Error).message.slice(0, 160),
            status: base.status === 'connecting' ? ('error' as DataStatus) : ('stale' as DataStatus),
          };
        });
      }
    };

    const boot = setTimeout(() => void run(), 0);
    const iv = setInterval(() => void run(), intervalMs);
    return () => {
      disposed = true;
      clearTimeout(boot);
      clearInterval(iv);
    };
  }, [key, tick, intervalMs]);

  return { data: eff.data, at: eff.at, status: eff.status, error: eff.error, refresh };
}
