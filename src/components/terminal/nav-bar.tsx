'use client';

// Bar navigasi atas gaya terminal: brand, modul, pencarian simbol,
// status koneksi, jam WIB, badge demo. Tipis & padat (h-9).
// sticky=true → tetap di atas saat halaman scroll (crypto/stocks).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { fmtClockWib } from '@/lib/format';
import type { WsStatus } from '@/hooks/use-liquidations';

const MODULES: { href: string; label: string; live?: boolean }[] = [
  { href: '/', label: 'DASH', live: true },
  { href: '/crypto', label: 'CRYPTO', live: true },
  { href: '/forex', label: 'FOREX', live: true },
  { href: '/stocks', label: 'STOCKS', live: true },
  { href: '/scanner', label: 'SCANNER', live: true },
  { href: '/news', label: 'NEWS', live: true },
  { href: '/modul/markets', label: 'MARKETS' },
  { href: '/modul/portfolio', label: 'PORTFOLIO' },
  { href: '/modul/research', label: 'RESEARCH' },
  { href: '/modul/backtest', label: 'BACKTEST' },
  { href: '/modul/analytics', label: 'ANALYTICS' },
  { href: '/modul/settings', label: 'SETTINGS' },
];

export function NavBar({
  sticky,
  demo,
  ws,
  query,
  onQuery,
  onSearchEnter,
}: {
  sticky?: boolean;
  demo: boolean;
  ws?: WsStatus; // tidak ada WS di halaman → badge koneksi disembunyikan (jangan klaim)
  query?: string;
  onQuery?: (v: string) => void;
  onSearchEnter?: () => void;
}) {
  const pathname = usePathname();
  const [clock, setClock] = useState<string | null>(null);

  useEffect(() => {
    const set = () => setClock(fmtClockWib(Date.now()));
    set();
    const iv = setInterval(set, 1000);
    return () => clearInterval(iv);
  }, []);

  const conn =
    demo
      ? { label: 'DEMO', color: 'text-amber', dot: 'bg-amber' }
      : ws === 'live'
        ? { label: 'LIVE', color: 'text-up', dot: 'bg-up dot-live' }
        : ws === 'connecting'
          ? { label: 'SYNC', color: 'text-amber', dot: 'bg-amber dot-live' }
          : ws === 'closed'
            ? { label: 'OFFLINE', color: 'text-down', dot: 'bg-down' }
            : null;

  return (
    <header
      className={`flex h-9 shrink-0 items-stretch border-b border-edge bg-panel-2 ${sticky ? 'sticky top-0 z-40' : ''}`}
    >
      <Link
        href="/"
        className="flex shrink-0 items-center gap-2 border-r border-edge px-3 font-mono text-[13px] font-bold tracking-tight text-amber hover:text-ink"
      >
        KRIPTO<span className="text-ink">TERMINAL</span>
        <span className="hidden border border-edge px-1 py-px text-[8px] font-medium tracking-[0.14em] text-ink-3 md:inline">
          v3
        </span>
      </Link>

      <nav aria-label="Modul terminal" className="flex min-w-0 items-stretch overflow-x-auto">
        {MODULES.map((m) => {
          const active = pathname === m.href;
          return (
            <Link
              key={m.href}
              href={m.href}
              aria-current={active ? 'page' : undefined}
              className={`flex shrink-0 items-center border-b-2 px-2.5 font-mono text-[10px] font-semibold tracking-[0.1em] transition-colors ${
                active ? 'border-amber text-amber' : 'border-transparent text-ink-3 hover:text-ink'
              }`}
            >
              {m.label}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex shrink-0 items-stretch border-l border-edge">
        {onQuery && (
          <form
            className="hidden items-center gap-1.5 border-r border-edge px-2 md:flex"
            onSubmit={(e) => {
              e.preventDefault();
              onSearchEnter?.();
            }}
          >
            <Search size={11} className="text-ink-4" />
            <input
              value={query ?? ''}
              onChange={(e) => onQuery(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSearchEnter?.();
              }}
              placeholder="CARI SIMBOL…"
              aria-label="Cari simbol"
              className="w-32 bg-transparent font-mono text-[10px] tracking-[0.08em] text-ink placeholder:text-ink-4 focus:outline-none"
            />
          </form>
        )}

        {conn && (
          <div className={`flex items-center gap-1.5 border-r border-edge px-2.5 ${conn.color}`}>
            <span className={`h-1.5 w-1.5 ${conn.dot}`} />
            <span className="font-mono text-[10px] font-semibold tracking-[0.1em]">{conn.label}</span>
          </div>
        )}

        {demo && (
          <span className="flex items-center border-r border-edge px-2.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-amber">
            DATA SIMULASI
          </span>
        )}

        <span
          suppressHydrationWarning
          className="flex items-center px-2.5 font-mono text-[11px] tabular-nums text-ink-2"
        >
          {clock ? `${clock} WIB` : '--:--:-- WIB'}
        </span>
      </div>
    </header>
  );
}
