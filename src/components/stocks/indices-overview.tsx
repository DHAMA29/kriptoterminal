'use client';

// SEKSI SAHAM 1 — OVERVIEW INDEKS GLOBAL (sel metrik, bukan kartu):
// S&P 500, NASDAQ, Dow Jones, FTSE 100, Nikkei 225, IHSG.
// Persentase TERBESAR (|chg%|) ditandai. Stale → label TERAKHIR + timestamp.

import { cn } from '@/lib/utils';
import { fmtNum, fmtPct } from '@/lib/format';
import { isNum } from '@/lib/conn';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useStocksPage } from '@/hooks/use-stocks-page';

type StocksPage = ReturnType<typeof useStocksPage>;

export function IndicesOverview({ s }: { s: StocksPage }) {
  const d = s.indices.data;
  const rows = d?.indices ?? [];
  const maxRow = rows.length > 0 ? rows.reduce((a, b) => (Math.abs(b.changePct) > Math.abs(a.changePct) ? b : a)) : null;

  return (
    <div>
      <div className="grid grid-cols-2 divide-edge md:grid-cols-3 md:divide-x lg:grid-cols-6">
        {rows.map((r) => (
          <div key={r.key} className="min-w-0 border-r border-edge px-3 py-2 last:border-r-0">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[9px] tracking-[0.12em] text-ink-3">{r.name}</span>
              {maxRow?.key === r.key && (
                <span className="border border-amber/60 px-1 font-mono text-[8px] tracking-[0.08em] text-amber">▲ TERBESAR</span>
              )}
            </div>
            <div className={cn('tnum truncate text-[15px] font-semibold leading-tight', r.changePct >= 0 ? 'text-up' : 'text-down')}>
              {fmtNum(r.last, 2)}
            </div>
            <div className="tnum truncate text-[9px] text-ink-4">
              <span className={r.changePct >= 0 ? 'text-up' : 'text-down'}>{fmtPct(r.changePct)}</span>
              <span className="ml-2">{r.source}</span>
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <div className="col-span-2 px-3 py-4 font-mono text-[10px] tracking-[0.1em] text-ink-4 md:col-span-3 lg:col-span-6">
            {s.indices.status === 'connecting' ? 'MENGHUBUNGKAN KE SERVER INDEKS…' : 'DATA UNAVAILABLE — SEMUA SUMBER INDEKS GAGAL (LIHAT ERROR DI CONSOLE SERVER)'}
          </div>
        )}
      </div>
      {d && d.errors.length > 0 && (
        <p className="border-t border-edge px-3 py-1 font-mono text-[9px] text-amber">
          SEBAGIAN INDEKS GAGAL: {d.errors.join(' · ')} — yang gagal TIDAK ditampilkan sebagai 0.
        </p>
      )}
      <p className="border-t border-edge px-3 py-1 font-mono text-[9px] text-ink-4">
        SUMBER: YAHOO FINANCE (CADANGAN STOOQ) VIA API SERVER INI · PENDEKATAN TANPA KEY · <UpdatedAt at={s.indices.at} status={s.indices.status} />
        <span className="ml-2"><StatusPill status={s.indices.status} /></span>
      </p>
    </div>
  );
}
