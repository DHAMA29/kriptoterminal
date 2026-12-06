'use client';

// PANEL MAKRO GLOBAL — penggerak pasar yang paling mempengaruhi crypto,
// dirancang mudah dipahami: setiap kartu membawa SATU baris "kenapa penting".
// Data: /api/macro (Yahoo + CoinPaprika). Nilai gagal → '—' (bukan 0).

import { StatusPill, UpdatedAt, Val } from '@/components/terminal/status';
import { fmtNum, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MacroPayload } from '@/lib/forex';

const CARD_ORDER = ['dxy', 'gold', 'spx', 'ndq', 'us10y'];

export function MacroPanel({
  m,
  at,
  status,
}: {
  m: MacroPayload | null;
  at: number;
  status: 'live' | 'stale' | 'connecting' | 'error' | 'empty';
}) {
  const rows = CARD_ORDER.map((k) => m?.rows.find((r) => r.key === k)).filter(
    (r): r is NonNullable<typeof r> => Boolean(r),
  );
  const dom = m?.btcDominance ?? null;
  const cap = m?.totalMcapUsd ?? null;
  const capChg = m?.mcapChangePct ?? null;

  const chg = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return null;
    return (
      <span className={cn('tnum text-[11px] font-semibold', v >= 0 ? 'text-up' : 'text-down')}>
        {v >= 0 ? '▲ +' : '▼ '}
        {fmtNum(v, 2)}%
      </span>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">SUMBER: YAHOO FINANCE · COINPAPRIKA · CACHE 5 MENIT</span>
        <span className="ml-auto flex items-center gap-3">
          <StatusPill status={status} />
          <UpdatedAt at={at} status={status} />
        </span>
      </div>

      <div className="grid gap-px bg-edge md:grid-cols-3 xl:grid-cols-4">
        {/* kartu makro dari payload */}
        {CARD_ORDER.map((k) => {
          const r = m?.rows.find((x) => x.key === k);
          if (!r) {
            return (
              <div key={k} className="bg-panel px-3 py-2.5">
                <p className="font-mono text-[8px] tracking-[0.14em] text-ink-4">{k.toUpperCase()} — DATA UNAVAILABLE</p>
                <p className="tnum mt-1 text-[16px] text-ink-4">—</p>
              </div>
            );
          }
          const isYield = r.unit === 'yield';
          return (
            <div key={r.key} className="bg-panel px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono text-[8px] tracking-[0.14em] text-ink-3">{r.name}</p>
                {chg(r.changePct)}
              </div>
              <p className="tnum mt-0.5 text-[17px] font-semibold text-ink">
                <Val v={r.last} fmt={(v) => (isYield ? `${fmtNum(v, 2)}%` : fmtNum(v, r.key === 'dxy' ? 2 : 2))} />
              </p>
              <p className="mt-1 min-h-[30px] font-mono text-[9px] leading-[13px] text-ink-4">{r.why}</p>
              <p className="font-mono text-[8px] tracking-[0.1em] text-ink-4">SUMBER {r.source}</p>
            </div>
          );
        })}

        {/* dominasi BTC */}
        <div className="bg-panel px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono text-[8px] tracking-[0.14em] text-ink-3">DOMINASI BTC</p>
            {dom !== null && dom >= 50 ? (
              <span className="font-mono text-[9px] tracking-[0.08em] text-amber">ALT LEMAH</span>
            ) : dom !== null ? (
              <span className="font-mono text-[9px] tracking-[0.08em] text-cyan">ALT KUAT</span>
            ) : null}
          </div>
          <p className="tnum mt-0.5 text-[17px] font-semibold text-ink">
            <Val v={dom} fmt={(v) => `${fmtNum(v, 1)}%`} />
          </p>
          <p className="mt-1 min-h-[30px] font-mono text-[9px] leading-[13px] text-ink-4">
            Dominasi naik = modal berkonsentrasi ke BTC (altcoin lemah). Turun = rotasi ke altcoin (altseason potensial).
          </p>
          <p className="font-mono text-[8px] tracking-[0.1em] text-ink-4">SUMBER {m?.domSource ?? '—'}</p>
        </div>

        {/* total market cap */}
        <div className="bg-panel px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono text-[8px] tracking-[0.14em] text-ink-3">TOTAL MARKET CAP CRYPTO</p>
            {chg(capChg)}
          </div>
          <p className="tnum mt-0.5 text-[17px] font-semibold text-ink">
            <Val v={cap} fmt={(v) => fmtUsd(v, 2)} />
          </p>
          <p className="mt-1 min-h-[30px] font-mono text-[9px] leading-[13px] text-ink-4">
            Ukuran seluruh pasar crypto. Perubahan 24 jam menunjukkan arus masuk/keluar modal tingkat pasar keseluruhan.
          </p>
          <p className="font-mono text-[8px] tracking-[0.1em] text-ink-4">SUMBER {m?.domSource ?? '—'}</p>
        </div>
      </div>

      <p className="border-t border-edge bg-panel-2 px-3 py-1.5 font-mono text-[9px] leading-relaxed text-ink-3">
        PANDUAN MEMBACA (SIKLUS MAKRO): <span className="text-up">DXY turun + yield turun + saham naik</span> = lingkungan
        yang biasanya menguntungkan BTC. <span className="text-down">DXY naik + yield naik + saham jatuh</span> = tekanan
        pada aset risiko. Gunakan sebagai KONTEKS, bukan sinyal entry.
      </p>
    </div>
  );
}
