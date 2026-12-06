'use client';

// SEKSI 1 — MARKET OVERVIEW CRYPTO (strip metrik global, bukan kartu besar):
// total mcap, dominansi BTC/ETH, volume 24j Binance, OI 6 aset utama
// (cakupan diungkap), likuidasi WS sejak halaman dibuka (jujur: '—' bila
// belum ada cetakan), Fear & Greed speedometer mini, sentimen funding.
// Semua sel menampilkan '—' saat sumber mati (tidak pernah 0 palsu).

import { cn } from '@/lib/utils';
import { fmtNum, fmtPct, fmtUsd, fngColor } from '@/lib/format';
import { isNum } from '@/lib/conn';
import { StatusPill, UpdatedAt } from '@/components/terminal/status';
import { FngSpeedometer } from '@/components/terminal/fng-speedometer';
import type { useCryptoPage } from '@/hooks/use-crypto-page';

type CryptoPage = ReturnType<typeof useCryptoPage>;

export function OverviewStrip({
  t,
  liq24hUsd,
  liqCount,
  updatedAt,
}: {
  t: CryptoPage;
  liq24hUsd: number;
  liqCount: number;
  updatedAt: number;
}) {
  const g = t.global.data;
  const oi = t.oiAgg.data;
  const fng = t.fng.data;
  const vol24 = t.instruments.reduce((a, i) => a + (isNum(i.volumeUsd) ? i.volumeUsd : 0), 0);

  const fundingVals = t.instruments.filter((i) => i.funding !== null).map((i) => i.funding as number);
  const fundingAvg = fundingVals.length > 0 ? fundingVals.reduce((a, v) => a + v, 0) / fundingVals.length : null;

  return (
    <div className="grid grid-cols-2 divide-edge md:grid-cols-4 md:divide-x lg:grid-cols-7">
      <Cell
        label="TOTAL MCAP"
        big={g && isNum(g.totalUsd) ? fmtUsd(g.totalUsd) : '—'}
        sub={g && isNum(g.changePct24h) ? `24J ${fmtPct(g.changePct24h)}` : 'COINGECKO: MENUNGGU'}
        tone={g && isNum(g.changePct24h) ? (g.changePct24h >= 0 ? 'text-up' : 'text-down') : 'text-ink'}
        right={<UpdatedAt at={t.global.at} status={t.global.status} />}
      />
      <Cell
        label="DOMINANSI BTC / ETH"
        big={g && isNum(g.btcDominance) ? `${fmtNum(g.btcDominance, 1)}%` : '—'}
        sub={g && isNum(g.ethDominance) ? `ETH ${fmtNum(g.ethDominance, 1)}%` : 'COINGECKO: MENUNGGU'}
        tone="text-amber"
      />
      <Cell
        label="VOLUME 24J FUTURES"
        big={vol24 > 0 ? fmtUsd(vol24) : '—'}
        sub={`${t.instruments.length} SIMBOL`}
        right={<UpdatedAt at={t.tickers.at} status={t.tickers.status} />}
      />
      <Cell
        label="OPEN INTEREST"
        big={oi && oi.covered > 0 ? fmtUsd(oi.usd) : '—'}
        sub={oi ? `CAKUPAN ${oi.covered}/${oi.requested}` : 'BINANCE: MENUNGGU'}
        badge={
          oi ? (
            <span className={cn('font-mono text-[8px] tracking-[0.08em]', oi.covered === oi.requested ? 'text-up' : 'text-amber')}>
              {oi.covered === oi.requested ? 'PENUH' : 'SEBAGIAN'}
            </span>
          ) : undefined
        }
        right={<UpdatedAt at={t.oiAgg.at} status={t.oiAgg.status} />}
      />
      <Cell
        label="LIKUIDASI (SEJAK DIBUKA)"
        big={liqCount > 0 ? fmtUsd(liq24hUsd) : '—'}
        sub={liqCount > 0 ? `${liqCount} EVENT` : 'MENUNGGU CETAKAN…'}
        tone={t.liq.status === 'live' ? 'text-ink' : 'text-amber'}
        badge={
          <StatusPill
            status={
              t.liq.status === 'live' ? 'live' : t.liq.status === 'connecting' || t.liq.status === 'idle' ? 'connecting' : 'error'
            }
          />
        }
      />
      <Cell
        label="FEAR & GREED"
        big={fng && isNum(fng.value) ? String(fng.value) : '—'}
        tone={fng && isNum(fng.value) ? (fng.value >= 55 ? 'text-up' : fng.value < 45 ? 'text-down' : 'text-amber') : 'text-ink'}
        speedo={fng && isNum(fng.value) ? <FngSpeedometer value={fng.value} size={70} labels={false} showValue={false} /> : undefined}
        sub={fng && isNum(fng.value) ? <span style={{ color: fngColor(fng.value) }}>alternative.me</span> : 'SUMBER OFFLINE'}
        right={<UpdatedAt at={t.fng.at} status={t.fng.status} />}
      />
      <Cell
        label="SENTIMEN FUNDING"
        big={
          fundingAvg !== null
            ? fundingAvg >= 0
              ? 'LONG BAYAR'
              : 'SHORT BAYAR'
            : '—'
        }
        sub={fundingAvg !== null ? `RERATA ${fmtPct(fundingAvg * 100, 4)}/8J` : 'BINANCE: MENUNGGU'}
        tone={fundingAvg !== null ? (fundingAvg >= 0 ? 'text-down' : 'text-up') : 'text-ink'}
        right={<UpdatedAt at={t.premiumAll.at} status={t.premiumAll.status} />}
      />
    </div>
  );
}

function Cell({
  label,
  big,
  sub,
  tone = 'text-ink',
  badge,
  right,
  speedo,
}: {
  label: string;
  big: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
  badge?: React.ReactNode;
  right?: React.ReactNode;
  speedo?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 border-r border-edge px-3 py-2 last:border-r-0">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[9px] tracking-[0.12em] text-ink-3">{label}</span>
        {badge}
      </div>
      <div className="flex items-center gap-2">
        <div className={cn('tnum min-w-0 flex-1 truncate text-[15px] font-semibold leading-tight', tone)}>{big}</div>
        {speedo && <div className="shrink-0">{speedo}</div>}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        {sub ? <div className="tnum min-w-0 flex-1 truncate text-[9px] text-ink-4">{sub}</div> : <span />}
        {right}
      </div>
    </div>
  );
}
