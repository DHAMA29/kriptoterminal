'use client';

// Bar navigasi atas gaya terminal: brand, modul, pencari simbol (BERFUNGSI:
// dropdown saran langsung dari Binance, klik/Enter = pilih simbol),
// status koneksi, jam WIB, badge demo. Tipis & padat (h-9).
// Nav tidak menampilkan scrollbar — konten menggulir tersembunyi bila sempit.
// sticky=true → tetap di atas saat halaman scroll (crypto/stocks).

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { fmtClockWib, fmtPrice, isStablePair } from '@/lib/format';
import { getTickersAll, type TickerAll } from '@/lib/binance';
import type { WsStatus } from '@/hooks/use-liquidations';
import { cn } from '@/lib/utils';

const MODULES: { href: string; label: string }[] = [
  { href: '/', label: 'DASH' },
  { href: '/crypto', label: 'CRYPTO' },
  { href: '/forex', label: 'FOREX' },
  { href: '/stocks', label: 'STOCKS' },
  { href: '/scanner', label: 'SCANNER' },
  { href: '/news', label: 'NEWS' },
  { href: '/modul/markets', label: 'MARKETS' },
  { href: '/modul/portfolio', label: 'PORTFOLIO' },
  { href: '/modul/research', label: 'RESEARCH' },
  { href: '/modul/backtest', label: 'BACKTEST' },
  { href: '/modul/analytics', label: 'ANALYTICS' },
  { href: '/modul/settings', label: 'SETTINGS' },
];

// ---- cache daftar simbol untuk pencari (sekali per 5 menit, dibagi semua halaman) ----
let symCache: { at: number; rows: TickerAll[] } | null = null;
let symInflight: Promise<TickerAll[]> | null = null;
async function loadSymbols(): Promise<TickerAll[]> {
  if (symCache && Date.now() - symCache.at < 300_000) return symCache.rows;
  if (!symInflight) {
    symInflight = getTickersAll()
      .then((rows) => {
        symCache = { at: Date.now(), rows };
        return rows;
      })
      .catch(() => symCache?.rows ?? [])
      .finally(() => {
        symInflight = null;
      });
  }
  return symInflight;
}

export function NavBar({
  sticky,
  demo,
  ws,
  onPickSymbol,
}: {
  sticky?: boolean;
  demo: boolean;
  ws?: WsStatus; // tidak ada WS di halaman → badge koneksi disembunyikan (jangan klaim)
  onPickSymbol?: (symbol: string) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [clock, setClock] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<TickerAll[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const set = () => setClock(fmtClockWib(Date.now()));
    set();
    const iv = setInterval(set, 1000);
    return () => clearInterval(iv);
  }, []);

  // muat daftar simbol saat input fokus pertama kali
  useEffect(() => {
    if (!open || rows.length > 0) return;
    let on = true;
    loadSymbols().then((r) => {
      if (on) setRows(r);
    });
    return () => {
      on = false;
    };
  }, [open, rows.length]);

  const matches = useMemo(() => {
    const s = q.trim().toUpperCase();
    if (!s) return [];
    const pool = rows.length > 0 ? rows : [];
    const exact = pool.find((t) => t.symbol === s);
    const inc = pool
      .filter((t) => t.symbol.endsWith('USDT') && !isStablePair(t.symbol) && t.symbol.includes(s) && t.symbol !== exact?.symbol)
      .slice(0, 8);
    return exact ? [exact, ...inc] : inc;
  }, [q, rows]);

  const pick = (sym: string) => {
    setQ('');
    setOpen(false);
    if (onPickSymbol) onPickSymbol(sym);
    else router.push(`/?sym=${encodeURIComponent(sym)}`);
  };

  // tutup dropdown saat klik di luar
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const conn =
    demo
      ? { label: 'DEMO', color: 'text-amber', dot: 'bg-amber' }
      : ws === 'live'
        ? { label: 'LIVE', color: 'text-up', dot: 'bg-up dot-live' }
        : ws === 'idle'
          ? { label: 'NODATA', color: 'text-amber', dot: 'bg-amber' }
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
        SKANDINAVIA<span className="text-ink">PROJECT</span>
      </Link>

      <nav
        aria-label="Modul terminal"
        className="flex min-w-0 items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {MODULES.map((m) => {
          const active = pathname === m.href;
          return (
            <Link
              key={m.href}
              href={m.href}
              aria-current={active ? 'page' : undefined}
              className={`flex shrink-0 items-center border-b-2 px-2 font-mono text-[10px] font-semibold tracking-[0.1em] transition-colors ${
                active ? 'border-amber text-amber' : 'border-transparent text-ink-3 hover:text-ink'
              }`}
            >
              {m.label}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex shrink-0 items-stretch border-l border-edge">
        {/* PENCARI SIMBOL — berfungsi di semua halaman */}
        <div ref={wrapRef} className="relative hidden items-center border-r border-edge md:flex">
          <form
            className="flex items-center gap-1.5 px-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (matches.length > 0) pick(matches[Math.min(hi, matches.length - 1)].symbol);
            }}
          >
            <Search size={11} className="text-ink-4" />
            <input
              value={q}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQ(e.target.value.toUpperCase());
                setHi(0);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false);
                else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHi((v) => Math.min(v + 1, matches.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHi((v) => Math.max(v - 1, 0));
                } else if (e.key === 'Enter' && matches.length > 0) {
                  e.preventDefault();
                  pick(matches[Math.min(hi, matches.length - 1)].symbol);
                }
              }}
              placeholder="CARI SIMBOL…"
              aria-label="Cari simbol"
              className="w-32 bg-transparent font-mono text-[10px] tracking-[0.08em] text-ink placeholder:text-ink-4 focus:outline-none"
            />
          </form>

          {open && q.trim() !== '' && (
            <div className="absolute right-1 top-full z-50 w-56 border border-edge bg-panel shadow-lg">
              {matches.length === 0 ? (
                <div className="px-2.5 py-2 font-mono text-[9px] tracking-[0.08em] text-ink-4">
                  {rows.length === 0 ? 'MEMUAT DAFTAR SIMBOL…' : 'TIDAK ADA SIMBOL COCOK'}
                </div>
              ) : (
                <ul className="max-h-64 overflow-y-auto custom-scroll">
                  {matches.map((t, i) => (
                    <li key={t.symbol}>
                      <button
                        type="button"
                        // onMouseDown agar terpilih sebelum blur menutup dropdown
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pick(t.symbol);
                        }}
                        onMouseEnter={() => setHi(i)}
                        className={cn(
                          'flex w-full items-center gap-2 px-2.5 py-1.5 font-mono text-[10px]',
                          i === Math.min(hi, matches.length - 1) ? 'bg-amber/10 text-amber' : 'text-ink-2 hover:bg-panel-2',
                        )}
                      >
                        <span className="w-16 shrink-0 text-left font-semibold tracking-[0.06em]">
                          {t.symbol.replace(/USDT$/, '')}
                        </span>
                        <span className="tnum truncate text-ink-3">{fmtPrice(t.lastPrice)}</span>
                        <span className={cn('tnum ml-auto', t.changePct >= 0 ? 'text-up' : 'text-down')}>
                          {t.changePct >= 0 ? '+' : ''}
                          {t.changePct.toFixed(1)}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {conn && (
          <div className={`flex items-center gap-1.5 border-r border-edge px-2.5 ${conn.color}`}>
            <span className={`h-1.5 w-1.5 ${conn.dot}`} />
            <span className="font-mono text-[10px] font-semibold tracking-[0.1em]">{conn.label}</span>
          </div>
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
