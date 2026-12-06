'use client';

// Status bar bawah: sumber data, umur data, disclaimer, jam WIB.

import { useEffect, useState } from 'react';
import { fmtClockWib } from '@/lib/format';
import type { WsStatus } from '@/hooks/use-liquidations';

export function StatusBar({
  demo,
  ws,
  sourceOk,
  sourceTotal,
  fetchedAt,
}: {
  demo: boolean;
  ws?: WsStatus; // tidak ada WS di halaman → segmen WS disembunyikan
  sourceOk: number;
  sourceTotal: number;
  fetchedAt: number;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  const age = fetchedAt > 0 ? Math.floor((now - fetchedAt) / 1000) : null;

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between gap-3 border-t border-edge bg-panel-2 px-3 font-mono text-[9px] tracking-[0.06em] text-ink-4">
      <div className="flex min-w-0 items-center gap-3">
        {ws && (
          <span className={demo ? 'text-amber' : ws === 'live' ? 'text-up' : ws === 'idle' || ws === 'connecting' ? 'text-amber' : 'text-down'}>
            WS {demo ? 'SIMULASI' : ws === 'idle' ? 'NODATA' : ws.toUpperCase()}
          </span>
        )}
        <span>
          SUMBER <span className={sourceOk >= sourceTotal ? 'text-up' : 'text-amber'}>{sourceOk}/{sourceTotal}</span>
        </span>
        <span className="hidden sm:inline">
          DATA <span className="tnum text-ink-3">{age === null ? '—' : age < 90 ? `${age} DTK LALU` : `${Math.floor(age / 60)} MNT LALU`}</span>
        </span>
      </div>
      <span className="hidden truncate md:inline">
        Data: Binance Futures publik · CoinGecko · alternative.me · RSS — <b className="text-ink-3">Bukan nasihat keuangan</b>
      </span>
      <span suppressHydrationWarning className="tnum shrink-0 text-ink-3">
        {fmtClockWib(now || Date.now())} WIB
      </span>
    </footer>
  );
}
