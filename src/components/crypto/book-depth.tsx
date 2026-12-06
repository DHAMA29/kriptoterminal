'use client';

// SEKSI 4 — ORDER BOOK & KEDALAMAN (simbol aktif, poll 5 dtk):
//   • ladder dua sisi (bid hijau / ask merah) dengan akumulasi notional
//   • BID/ASK RATIO (±0,5%), spread, total dua sisi
//   • chart kedalaman SVG interaktif: hover menampilkan harga & kumulatif USD
//   • deteksi ORDER WALL: level ≥ 3× median level + ≥ $250rb (ambang tetap,
//     deterministik — ditandai DINDING)
// Tidak ada data → '—' + status; tidak pernah membagi dengan 0.

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { fmtNum, fmtPrice, fmtQty, fmtUsd } from '@/lib/format';
import { isNum } from '@/lib/conn';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import type { useCryptoPage } from '@/hooks/use-crypto-page';
import type { DepthRow } from '@/lib/binance';

type CryptoPage = ReturnType<typeof useCryptoPage>;

const UP = '#2ebd85';
const DOWN = '#f6465d';

const WALL_MULT = 3; // ≥ 3× median notional level
const WALL_MIN_USD = 250_000;

interface Level extends DepthRow {
  usd: number;
  cum: number;
  wall: boolean;
}

function buildLevels(rows: DepthRow[]): Level[] {
  const notionals = rows.map((r) => r.price * r.qty);
  const sorted = notionals.slice().sort((a, b) => a - b);
  const median = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0;
  let cum = 0;
  return rows.map((r, i) => {
    const usd = r.price * r.qty;
    cum += usd;
    return {
      ...r,
      usd,
      cum,
      wall: median > 0 && usd >= Math.max(WALL_MIN_USD, WALL_MULT * median),
    };
  });
}

function LadderSide({ levels, side }: { levels: Level[]; side: 'bid' | 'ask' }) {
  const maxCum = levels.length > 0 ? levels[levels.length - 1].cum : 0;
  const list = side === 'ask' ? levels.slice().reverse() : levels;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between border-b border-edge px-2 py-[3px] font-mono text-[8px] tracking-[0.1em] text-ink-4">
        <span>{side === 'ask' ? 'HARGA (ASK)' : 'HARGA (BID)'}</span>
        <span className="text-right">QTY</span>
        <span className="text-right">KUMULATIF</span>
      </div>
      {list.map((r, i) => (
        <div
          key={`${side}-${i}-${r.price}`}
          className={cn('relative flex items-baseline justify-between px-2 text-[10px] leading-[18px]', r.wall && 'bg-amber/10')}
        >
          <div
            className={cn('absolute inset-y-0 right-0', side === 'ask' ? 'bg-down/10' : 'bg-up/10')}
            style={{ width: `${maxCum > 0 ? (r.cum / maxCum) * 100 : 0}%` }}
          />
          <span className={cn('tnum relative z-10 w-1/3', side === 'ask' ? 'text-down' : 'text-up')}>
            {fmtPrice(r.price)}
            {r.wall && <span className="ml-1 font-mono text-[8px] text-amber">DINDING</span>}
          </span>
          <span className="tnum relative z-10 w-1/3 text-right text-ink-2">{fmtQty(r.qty)}</span>
          <span className="tnum relative z-10 w-1/3 text-right text-ink-3">{fmtUsd(r.cum, 1)}</span>
        </div>
      ))}
    </div>
  );
}

/** Chart kedalaman: kumulatif dari mid ke luar; hover → tooltip. */
function DepthChart({ bids, asks, mid }: { bids: Level[]; asks: Level[]; mid: number | null }) {
  const [hover, setHover] = useState<{ x: number; side: 'bid' | 'ask'; level: Level } | null>(null);
  const W = 560;
  const H = 120;
  if (bids.length === 0 || asks.length === 0 || mid === null) {
    return <div className="flex h-[120px] items-center justify-center border-b border-edge font-mono text-[10px] text-ink-4">DEPTH CHART — DATA BELUM TERSEDIA</div>;
  }
  const maxCum = Math.max(bids[bids.length - 1].cum, asks[asks.length - 1].cum);
  if (!(maxCum > 0)) return null;
  const half = W / 2 - 24;
  // x kiri→kanan: bid terjauh … bid terdekat | mid | ask terdekat … ask terjauh
  const px = (i: number, side: 'bid' | 'ask') =>
    side === 'bid' ? W / 2 - 24 - (i / (bids.length - 1 || 1)) * half : W / 2 + 24 + (i / (asks.length - 1 || 1)) * half;
  const y = (cum: number) => H - 8 - (cum / maxCum) * (H - 22);
  const path = (levels: Level[], side: 'bid' | 'ask') =>
    levels
      .map((l, i) => `${i === 0 ? 'M' : 'L'}${px(i, side).toFixed(1)},${y(l.cum).toFixed(1)}`)
      .join(' ') + ` L${px(levels.length - 1, side).toFixed(1)},${H - 8} L${px(0, side).toFixed(1)},${H - 8} Z`;

  return (
    <div className="relative border-b border-edge">
      <svg
        width="100%"
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const vx = ((e.clientX - rect.left) / rect.width) * W;
          if (vx < W / 2 - 24) {
            const i = Math.round(((W / 2 - 24 - vx) / half) * (bids.length - 1));
            const lvl = bids[Math.max(0, Math.min(bids.length - 1, i))];
            if (lvl) setHover({ x: px(Math.max(0, Math.min(bids.length - 1, i)), 'bid'), side: 'bid', level: lvl });
          } else if (vx > W / 2 + 24) {
            const i = Math.round(((vx - W / 2 - 24) / half) * (asks.length - 1));
            const idx = Math.max(0, Math.min(asks.length - 1, i));
            setHover({ x: px(idx, 'ask'), side: 'ask', level: asks[idx] });
          } else setHover(null);
        }}
      >
        <path d={path(bids, 'bid')} fill="rgba(46,189,133,0.18)" stroke={UP} strokeWidth="1.2" />
        <path d={path(asks, 'ask')} fill="rgba(246,70,93,0.18)" stroke={DOWN} strokeWidth="1.2" />
        <line x1={W / 2 - 24} y1={8} x2={W / 2 - 24} y2={H - 8} stroke="#464e58" strokeWidth="1" strokeDasharray="3 3" />
        <line x1={W / 2 + 24} y1={8} x2={W / 2 + 24} y2={H - 8} stroke="#464e58" strokeWidth="1" strokeDasharray="3 3" />
        <text x={W / 2} y={16} textAnchor="middle" fill="#ffb000" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          MID {fmtPrice(mid)}
        </text>
        <text x={8} y={H - 2} fill="#646e7a" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          BID JAUH
        </text>
        <text x={W - 8} y={H - 2} textAnchor="end" fill="#646e7a" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          ASK JAUH
        </text>
        {hover && (
          <>
            <line x1={hover.x} y1={8} x2={hover.x} y2={H - 8} stroke={hover.side === 'bid' ? UP : DOWN} strokeWidth="1" />
            <text
              x={hover.x + (hover.x > W / 2 ? -6 : 6)}
              y={24}
              textAnchor={hover.x > W / 2 ? 'end' : 'start'}
              fill={hover.side === 'bid' ? UP : DOWN}
              fontSize="9"
              fontFamily="IBM Plex Mono, monospace"
            >
              {fmtPrice(hover.level.price)} · {fmtUsd(hover.level.cum, 1)}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

export function BookDepth({ t }: { t: CryptoPage }) {
  const d = t.depth.data;
  const levels = useMemo(() => {
    if (!d) return null;
    const bids = buildLevels(d.bids);
    const asks = buildLevels(d.asks);
    const bestBid = bids[0]?.price;
    const bestAsk = asks[0]?.price;
    const mid = bestBid !== undefined && bestAsk !== undefined ? (bestBid + bestAsk) / 2 : null;
    const bidUsd = bids.length > 0 ? bids[bids.length - 1].cum : 0;
    const askUsd = asks.length > 0 ? asks[asks.length - 1].cum : 0;
    const ratio = askUsd > 0 ? bidUsd / askUsd : null;
    const spread = mid !== null ? bestAsk - bestBid : null;
    const spreadPct = mid !== null && spread !== null ? (spread / mid) * 100 : null;
    const walls = { bid: bids.find((l) => l.wall) ?? null, ask: asks.find((l) => l.wall) ?? null };
    return { bids, asks, mid, bidUsd, askUsd, ratio, spread, spreadPct, walls };
  }, [d]);

  return (
    <div>
      {/* ringkasan */}
      <div className="grid grid-cols-2 divide-edge border-b border-edge bg-panel-2 md:grid-cols-5 md:divide-x">
        <MiniCell label="MID" value={levels?.mid !== null && levels ? fmtPrice(levels.mid) : '—'} tone="text-amber" />
        <MiniCell
          label="SPREAD"
          value={levels?.spread !== null && levels?.spread !== undefined ? `${fmtPrice(levels.spread)} (${fmtNum(levels.spreadPct ?? 0, 3)}%)` : '—'}
        />
        <MiniCell
          label="TOTAL BID (50 LEVEL)"
          value={levels && levels.bidUsd > 0 ? fmtUsd(levels.bidUsd, 1) : '—'}
          tone="text-up"
        />
        <MiniCell
          label="TOTAL ASK (50 LEVEL)"
          value={levels && levels.askUsd > 0 ? fmtUsd(levels.askUsd, 1) : '—'}
          tone="text-down"
        />
        <MiniCell
          label="BID/ASK RATIO"
          value={levels?.ratio !== null && levels?.ratio !== undefined ? `${fmtNum(levels.ratio, 2)}×` : '—'}
          tone={levels?.ratio !== null && levels?.ratio !== undefined && levels.ratio >= 1 ? 'text-up' : 'text-down'}
          right={<span className="flex items-center gap-2"><StatusPill status={t.depth.status} /><UpdatedAt at={t.depth.at} status={t.depth.status} /></span>}
        />
      </div>

      <DepthChart bids={levels?.bids ?? []} asks={levels?.asks ?? []} mid={levels?.mid ?? null} />

      {/* ladder */}
      <div className="flex">
        <LadderSide levels={(levels?.bids ?? []).slice(0, 15)} side="bid" />
        <div className="w-px shrink-0 bg-edge" />
        <LadderSide levels={(levels?.asks ?? []).slice(0, 15)} side="ask" />
      </div>

      <p className="border-t border-edge px-3 py-1 font-mono text-[9px] leading-relaxed text-ink-4">
        ORDER WALL: level dengan notional ≥ {WALL_MULT}× median level DAN ≥ {fmtUsd(WALL_MIN_USD, 0)} (ambang tetap, deterministik). Hover
        chart kedalaman utk harga &amp; kumulatif USD. Data order book REST poll 5 dtk (bukan stream penuh) — ditampilkan apa adanya.
      </p>
    </div>
  );
}

function MiniCell({
  label,
  value,
  tone = 'text-ink',
  right,
}: {
  label: string;
  value: string;
  tone?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 px-3 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[9px] tracking-[0.1em] text-ink-3">{label}</span>
        {right}
      </div>
      <div className={cn('tnum truncate text-[13px] font-semibold', tone)}>{value}</div>
    </div>
  );
}
