'use client';

// SEKSI 3 — LONG vs SHORT (khusus simbol aktif):
//   • % akun/posisi long vs short dari rasio Binance (top trader, global, taker)
//     → long% = R/(1+R)×100 (matematika langsung, tanpa interpretasi).
//   • Bar stack hijau/merah, sisi TERBESAR ditebalkan + disebut di footer.
//   • Multi-timeframe: 15m / 1h / 4h / 1d (memicu fetch baru per TF).
//   • Lintas exchange: Bybit (rasio akun) & OKX (ticker/funding/OI) — setiap
//     baris berlabel sumber + timestamp sendiri; gagal → API ERROR per baris.
//   • Sparkline riwayat rasio (24 titik terakhir).

import { cn } from '@/lib/utils';
import { fmtNum, fmtPct, fmtPrice, fmtUsd } from '@/lib/format';
import { sparkPath } from '@/lib/indicators';
import { isNum, type Src } from '@/lib/conn';
import { StatusPill, UpdatedAt, Val } from '@/components/terminal/status';
import { LS_TFS, type LsTf, type useCryptoPage } from '@/hooks/use-crypto-page';
import type { RatioPoint } from '@/lib/binance';
import type { XcLs, XcTicker } from '@/lib/cross-exchange';

type CryptoPage = ReturnType<typeof useCryptoPage>;

const UP = '#2ebd85';
const DOWN = '#f6465d';

function RatioSpark({ points, color }: { points: RatioPoint[]; color: string }) {
  const vals = points.slice(-24).map((p) => p.ratio);
  const d = sparkPath(vals, 110, 26);
  if (!d) return null;
  return (
    <svg width={110} height={26} viewBox="0 0 110 26" aria-hidden className="shrink-0">
      <path d={d} fill="none" stroke={color} strokeWidth="1.2" />
    </svg>
  );
}

/** Bar stack long vs short dalam %; sisi terbesar diberi label ▲. */
function StackBar({ longPct, shortPct }: { longPct: number | null; shortPct: number | null }) {
  if (longPct === null || shortPct === null) {
    return <div className="h-3 w-full border border-edge bg-track" />;
  }
  const lp = Math.max(0, Math.min(100, longPct));
  const sp = 100 - lp;
  return (
    <div className="relative h-3 w-full border border-edge bg-track">
      <div className="absolute inset-y-0 left-0 bg-up/60" style={{ width: `${lp}%` }} />
      <div className="absolute inset-y-0 right-0 bg-down/60" style={{ width: `${sp}%` }} />
      <div className="absolute inset-y-0 left-1/2 w-px bg-ink-3/60" />
    </div>
  );
}

function LsBlock({
  title,
  tone,
  ratio,
  spark,
  note,
}: {
  title: string;
  tone: string;
  ratio: number | null;
  spark?: React.ReactNode;
  note: string;
}) {
  const { longPct, shortPct } = (() => {
    if (ratio === null || !(ratio > 0)) return { longPct: null, shortPct: null };
    const lp = (ratio / (1 + ratio)) * 100;
    return { longPct: lp, shortPct: 100 - lp };
  })();
  const bigSide = longPct !== null ? (longPct >= 50 ? 'LONG' : 'SHORT') : null;
  return (
    <div className="min-w-0 px-3 py-2">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className={cn('sec-head', tone)}>{title}</h3>
        <span className="tnum text-[11px] text-ink-2">
          {ratio !== null ? `${fmtNum(ratio, 2)}×` : '—'}
        </span>
      </div>
      <StackBar longPct={longPct} shortPct={shortPct} />
      <div className="mt-0.5 flex items-baseline justify-between font-mono text-[9px] tracking-[0.04em]">
        <span className={cn('tnum', longPct === null ? 'text-ink-4' : longPct >= 50 ? 'text-up font-semibold' : 'text-up')}>
          LONG {longPct !== null ? `${fmtNum(longPct, 1)}%` : '—'}
          {bigSide === 'LONG' && <span className="ml-1 text-ink">▲</span>}
        </span>
        {spark}
        <span className={cn('tnum', shortPct === null ? 'text-ink-4' : shortPct >= 50 ? 'text-down font-semibold' : 'text-down')}>
          SHORT {shortPct !== null ? `${fmtNum(shortPct, 1)}%` : '—'}
          {bigSide === 'SHORT' && <span className="ml-1 text-ink">▲</span>}
        </span>
      </div>
      <p className="mt-1 font-mono text-[8px] leading-relaxed text-ink-4">{note}</p>
    </div>
  );
}

function XcTickerRow({
  label,
  src,
  symbolLabel,
}: {
  label: string;
  src: Src<XcTicker>;
  symbolLabel: string;
}) {
  const d = src.data;
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-edge/60 px-3 py-1.5 font-mono text-[10px]">
      <span className="w-16 shrink-0 font-semibold tracking-[0.08em] text-cyan">{label}</span>
      <span className="w-24 shrink-0 text-ink-2">{symbolLabel}</span>
      {src.status === 'live' && d ? (
        <>
          <span className="tnum text-ink">
            P <Val v={d.lastPrice} fmt={(n) => fmtPrice(n)} />
          </span>
          <span className="tnum text-ink-2">
            F <Val v={d.fundingRate} fmt={(n) => fmtPct(n * 100, 4)} />
          </span>
          <span className="tnum text-ink-2">
            OI <Val v={d.oiUsd} fmt={(n) => fmtUsd(n, 1)} />
          </span>
          {d.volumeUsd !== null && <span className="tnum text-ink-4">VOL {fmtUsd(d.volumeUsd, 1)}</span>}
          <span className="tnum ml-auto text-ink-4">UPDATE {new Date(d.ts).toLocaleTimeString('id-ID', { hour12: false })}</span>
        </>
      ) : (
        <span className={cn('font-mono text-[9px] tracking-[0.08em]', src.status === 'connecting' ? 'text-amber' : 'text-down')}>
          {src.status === 'connecting' ? 'CONNECTING…' : src.status === 'error' ? `API ERROR — ${src.error ?? 'TIDAK DIKETAHUI'}` : 'DATA UNAVAILABLE'}
        </span>
      )}
    </div>
  );
}

export function LongShortPanel({ t }: { t: CryptoPage }) {
  const topRatio = t.lastRatio(t.lsTop.data ?? []);
  const globalRatio = t.lastRatio(t.lsGlobal.data ?? []);
  const takerRatio = t.lastRatio(t.lsTaker.data ?? []);
  const byLs = t.bybitLs.data;

  // sisi terbesar keseluruhan (global akun — sampel terbesar)
  const overall = (() => {
    if (globalRatio === null) return null;
    const lp = (globalRatio / (1 + globalRatio)) * 100;
    return lp >= 50
      ? { side: 'LONG', pct: lp, label: 'GLOBAL AKUN' }
      : { side: 'SHORT', pct: 100 - lp, label: 'GLOBAL AKUN' };
  })();

  const byLsBig = byLs && isNum(byLs.buyPct) && isNum(byLs.sellPct) ? (byLs.buyPct >= byLs.sellPct ? 'LONG' : 'SHORT') : null;

  return (
    <div className="grid gap-0 lg:grid-cols-2 lg:gap-6">
      <div className="min-w-0">
        {/* pemilih TF */}
        <div className="flex items-center gap-3 border-b border-edge bg-panel-2 px-3 py-1.5">
          <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">TIMEFRAME</span>
          {LS_TFS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => t.setLsTf(f)}
              className={cn(
                'font-mono text-[10px] font-semibold tracking-[0.1em]',
                t.lsTf === f ? 'border-b border-amber pb-px text-amber' : 'text-ink-4 hover:text-ink-2',
              )}
            >
              {f.toUpperCase()}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <StatusPill status={t.lsGlobal.status} />
            <UpdatedAt at={t.lsGlobal.at} status={t.lsGlobal.status} />
          </span>
        </div>

        <LsBlock
          title="TOP TRADER — POSISI (BINANCE)"
          tone="sec-head-purple"
          ratio={topRatio}
          spark={<RatioSpark points={t.lsTop.data ?? []} color="#a684f8" />}
          note="Rasio posisi akun top trader. Rasio tinggi = long crowding (kontrarian di skor komposit)."
        />
        <div className="border-t border-edge" />
        <LsBlock
          title="GLOBAL AKUN (BINANCE)"
          tone="sec-head-cyan"
          ratio={globalRatio}
          spark={<RatioSpark points={t.lsGlobal.data ?? []} color="#38c8dc" />}
          note="Rasio akun global long/short. Sampel terbesar — dipakai sebagai penentu sisi terbesar."
        />
        <div className="border-t border-edge" />
        <LsBlock
          title="TAKER BUY/SELL (VOLUME AGRESIF)"
          tone="sec-head-green"
          ratio={takerRatio}
          spark={<RatioSpark points={t.lsTaker.data ?? []} color="#2ebd85" />}
          note="Rasio volume agresif beli vs jual. >1 = taker condong beli."
        />

        <div className="border-t border-edge px-3 py-2">
          {overall ? (
            <p className="font-mono text-[10px] tracking-[0.08em] text-amber">
              SISI TERBESAR: {overall.side} {fmtNum(overall.pct, 1)}% ({overall.label}, {t.lsTf.toUpperCase()})
            </p>
          ) : (
            <p className="font-mono text-[10px] tracking-[0.08em] text-ink-4">SISI TERBESAR: — (DATA RASIO BELUM CUKUP)</p>
          )}
          {(t.lsTop.status === 'stale' || t.lsGlobal.status === 'stale') && (
            <p className="font-mono text-[9px] text-amber">POLL TERAKHIR GAGAL — ANGKA DITAMPILKAN DARI DATA SUKSES TERAKHIR.</p>
          )}
        </div>
      </div>

      {/* lintas exchange */}
      <div className="min-w-0 border-t border-edge lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between border-b border-edge bg-panel-2 px-3 py-1.5">
          <h3 className="sec-head">PERBANDINGAN LINTAS EXCHANGE</h3>
          <span className="font-mono text-[8px] text-ink-4">{t.symbol.replace('USDT', '')} PERPETUAL</span>
        </div>
        {/* ringkasan BINANCE simbol aktif (dari sumber yang sama dengan halaman) */}
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-edge/60 px-3 py-1.5 font-mono text-[10px]">
          <span className="w-16 shrink-0 font-semibold tracking-[0.08em] text-amber">BINANCE</span>
          <span className="w-24 shrink-0 text-ink-2">{t.symbol}</span>
          {t.ticker1.status === 'live' && t.ticker1.data ? (
            <>
              <span className="tnum text-ink">P {fmtPrice(t.ticker1.data.lastPrice)}</span>
              <span className="tnum text-ink-2">
                F{' '}
                <Val
                  v={t.premiumAll.data && isNum(t.premiumAll.data[t.symbol]) ? (t.premiumAll.data[t.symbol] as number) : null}
                  fmt={(n) => fmtPct(n * 100, 4)}
                />
              </span>
              <span className="tnum text-ink-2">
                OI{' '}
                <Val v={t.oiAgg.data?.perSymbol.get(t.symbol)?.usd ?? null} fmt={(n) => fmtUsd(n, 1)} />
              </span>
              <span className="tnum ml-auto text-ink-4">24J {fmtPct(t.ticker1.data.changePct)}</span>
            </>
          ) : (
            <span className={cn('font-mono text-[9px] tracking-[0.08em]', t.ticker1.status === 'connecting' ? 'text-amber' : 'text-down')}>
              {t.ticker1.status === 'connecting' ? 'CONNECTING…' : 'DATA UNAVAILABLE'}
            </span>
          )}
        </div>
        <XcTickerRow label="BYBIT" src={t.bybit} symbolLabel={t.symbol} />
        <div className="border-t border-edge/60" />
        <XcTickerRow label="OKX" src={t.okx} symbolLabel={t.symbol} />
        <div className="border-t border-edge/60" />

        {/* rasio akun Bybit */}
        <div className="px-3 py-2">
          <h4 className="mb-1 font-mono text-[9px] tracking-[0.12em] text-cyan">RASIO AKUN LONG/SHORT — BYBIT</h4>
          {t.bybitLs.status === 'live' && byLs && isNum(byLs.buyPct) && isNum(byLs.sellPct) ? (
            <>
              <StackBar longPct={byLs.buyPct} shortPct={byLs.sellPct} />
              <div className="mt-0.5 flex justify-between font-mono text-[9px]">
                <span className="text-up">
                  LONG {fmtNum(byLs.buyPct, 1)}%
                  {byLsBig === 'LONG' && <span className="ml-1 text-ink">▲</span>}
                </span>
                <span className="tnum text-ink-4">RASIO {fmtNum(byLs.ratio ?? 0, 2)}× · BYBIT v5</span>
                <span className="text-down">
                  SHORT {fmtNum(byLs.sellPct, 1)}%
                  {byLsBig === 'SHORT' && <span className="ml-1 text-ink">▲</span>}
                </span>
              </div>
            </>
          ) : (
            <p className={cn('font-mono text-[9px] tracking-[0.06em]', t.bybitLs.status === 'connecting' ? 'text-amber' : 'text-down')}>
              {t.bybitLs.status === 'connecting'
                ? 'CONNECTING…'
                : t.bybitLs.status === 'error'
                  ? `API ERROR — ${t.bybitLs.error ?? 'CORS/jaringan diblok'}`
                  : 'DATA UNAVAILABLE'}
            </p>
          )}
          <p className="mt-1 font-mono text-[8px] leading-relaxed text-ink-4">
            Setiap baris memakai sumber &amp; timestamp-nya sendiri; definisi rasio antar bursa TIDAK identik (akun vs posisi) —
            jangan dijumlahkan. OKX tidak menyediakan rasio akun publik → tidak ditampilkan, bukan diduga 50/50.
          </p>
        </div>
      </div>
    </div>
  );
}
