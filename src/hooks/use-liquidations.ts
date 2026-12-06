'use client';

// Liquidasi real-time dari stream publik Binance <simbol>@forceOrder (WebSocket).
// Catatan jujur data: riwayat liquidasi Binance tidak tersedia via REST publik,
// jadi agregasi hanya mencakup sejak halaman dibuka (ditampilkan apa adanya).
// Status jujur: 'idle' = WS terbuka tapi BELUM ADA data mengalir (Binance
// kadang senyap berjam-jam / throttled) — TIDAK boleh ditampilkan LIVE.

import { useEffect, useMemo, useRef, useState } from 'react';
import { demoLiqEvents } from '@/lib/demo';

export interface LiqEvent {
  id: string;
  symbol: string; // simbol asli event (mis. BTCUSDT) — berguna saat mode ALL
  side: 'long' | 'short'; // long = posisi long dilikuidasi (forced sell)
  qty: number;
  price: number;
  usd: number;
  ts: number;
}

const MAX_MS = 26 * 3600 * 1000;
const MAX_EVENTS = 5000;

const WINDOWS: { key: string; ms: number }[] = [
  { key: '15m', ms: 15 * 60_000 },
  { key: '1h', ms: 3_600_000 },
  { key: '4h', ms: 4 * 3_600_000 },
  { key: '1d', ms: 24 * 3_600_000 },
];

export interface LiqWindow {
  key: string;
  windowMs: number;
  coveredMs: number;
  longUsd: number;
  shortUsd: number;
  count: number;
  longCount: number;
  shortCount: number;
}

export type WsStatus = 'connecting' | 'idle' | 'live' | 'closed';

export function useLiquidations(symbol: string, demo: boolean) {
  // symbol 'ALL' → stream !forceOrder@arr (likuidasi SEMUA simbol sekaligus).
  const [events, setEvents] = useState<LiqEvent[]>([]);
  const [status, setStatus] = useState<WsStatus>('connecting');
  // harga cetakan terakhir per simbol — fallback bila event datang tanpa harga
  const lastPxRef = useRef<Map<string, number>>(new Map());
  const openedAtRef = useRef<number | null>(null);
  if (openedAtRef.current === null) openedAtRef.current = Date.now();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry = 0;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      setStatus('connecting');
      let gotData = false; // pesan pertama dari stream → baru boleh 'live'
      const stream = symbol === 'ALL' ? '!forceOrder@arr' : `${symbol.toLowerCase()}@forceOrder`;
      try {
        ws = new WebSocket(`wss://fstream.binance.com/stream?streams=${stream}`);
      } catch {
        setStatus('closed');
        return;
      }
      ws.onopen = () => {
        retry = 0;
        // terbuka ≠ data mengalir: tunggu pesan pertama sebelum boleh 'live'
        setStatus('idle');
      };
      ws.onmessage = (ev) => {
        if (!gotData) {
          gotData = true;
          setStatus('live');
        }
        try {
          const msg = JSON.parse(ev.data as string) as {
            data?: unknown;
            o?: Record<string, string | number>;
          };
          // payload bisa berupa satu objek atau array (stream @arr)
          const list: { o?: Record<string, string | number> }[] = Array.isArray(msg.data)
            ? (msg.data as { o?: Record<string, string | number> }[])
            : [((msg.data ?? msg) as { o?: Record<string, string | number> })];
          for (const item of list) {
            const o = (item as { o?: Record<string, string | number> }).o;
            if (!o) continue;
            const qty = Number(o.q);
            const avgPrice = Number(o.ap) || Number(o.p) || lastPxRef.current.get(String(o.s ?? symbol)) || 0;
            const filled = Number(o.z) || qty;
            const usd = (filled > 0 ? filled : qty) * (avgPrice || 0);
            const ts = Number(o.T) || Date.now();
            const side: 'long' | 'short' = o.S === 'SELL' ? 'long' : 'short';
            const sym = String(o.s ?? symbol);
            if (!(usd > 0)) continue;
            if (avgPrice > 0) lastPxRef.current.set(sym, avgPrice);
            setEvents((prev) => {
              const next = prev.concat({
                id: `${ts}-${sym}-${qty.toFixed(6)}`,
                symbol: sym,
                side,
                qty,
                price: avgPrice,
                usd,
                ts,
              });
              if (next.length > MAX_EVENTS) {
                const cutoff = Date.now() - MAX_MS;
                return next.filter((e) => e.ts >= cutoff);
              }
              return next;
            });
          }
        } catch {
          // pesan tidak valid → abaikan
        }
      };
      ws.onclose = () => {
        setStatus('closed');
        if (!disposed && retry < 8) {
          const delay = Math.min(1000 * 2 ** retry, 30000);
          retry += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };
      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // abaikan
        }
      };
    };

    // setup async singkat agar tidak setState sinkron di dalam effect
    const boot = setTimeout(() => {
      // mode demo: anggap sesi sudah berjalan sejak kemarin agar semua jendela penuh
      openedAtRef.current = demo ? Date.now() - 24 * 3600_000 : Date.now();
      setEvents([]);
      if (demo) {
        setStatus('live');
        setEvents(demoLiqEvents(symbol).sort((a, b) => a.ts - b.ts));
        return;
      }
      connect();
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(boot);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        ws?.close();
      } catch {
        // abaikan
      }
    };
  }, [symbol, demo]);

  const windows: LiqWindow[] = useMemo(() => {
    const openedAt = openedAtRef.current ?? now;
    return WINDOWS.map(({ key, ms }) => {
      const inWin = events.filter((e) => e.ts >= now - ms);
      let longUsd = 0;
      let shortUsd = 0;
      let longCount = 0;
      let shortCount = 0;
      for (const e of inWin) {
        if (e.side === 'long') {
          longUsd += e.usd;
          longCount += 1;
        } else {
          shortUsd += e.usd;
          shortCount += 1;
        }
      }
      return {
        key,
        windowMs: ms,
        coveredMs: Math.max(0, Math.min(now - openedAt, ms)),
        longUsd,
        shortUsd,
        count: inWin.length,
        longCount,
        shortCount,
      };
    });
  }, [events, now]);

  const feed = useMemo(() => events.slice(-80).reverse(), [events]);

  // events lengkap (sampai MAX_EVENTS) — dipakai peta cetakan realtime
  return { windows, feed, status, openedAt: openedAtRef.current ?? now, events };
}
