'use client';

import type { ReactNode } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Composite, FactorResult } from '@/lib/algorithm';
import type { FundingPoint, OiPoint, PremiumIndex, RatioPoint, Timeframe } from '@/lib/binance';
import { fmtNum, fmtPct, fmtUsd, TF_LABEL } from '@/lib/format';

// ---------- kerangka kartu stat ----------
function StatCard({
  title,
  children,
  ariaLabel,
}: {
  title: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Card className="border-edge bg-panel" aria-label={ariaLabel}>
      <CardHeader className="px-4 pb-0 pt-3.5">
        <CardTitle className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 px-4 pb-4 pt-2.5">{children}</CardContent>
    </Card>
  );
}

function Meaning({ f, invert }: { f?: FactorResult; invert?: boolean }) {
  if (!f) return null;
  const bull = invert ? f.score < 0 : f.score > 0;
  return (
    <p
      className={`text-[11px] leading-relaxed ${!f.available ? 'text-ink-4' : bull ? 'text-up' : 'text-down'}`}
    >
      {f.meaning}
    </p>
  );
}

const chip = (up: boolean) =>
  `rounded border px-1.5 py-px text-[10px] font-semibold tabular-nums ${
    up ? 'border-up/40 text-up' : 'border-down/40 text-down'
  }`;

// ---------- FUNDING ----------
export function FundingCard({
  premium,
  fundingHist,
  factor,
}: {
  premium: PremiumIndex | null;
  fundingHist: FundingPoint[];
  factor?: FactorResult;
}) {
  const cur = premium?.lastFundingRate;
  const bars = fundingHist.slice(-24);
  const maxAbs = Math.max(...bars.map((b) => Math.abs(b.rate)), 1e-9);
  const nextIn = premium ? premium.nextFundingTime - Date.now() : 0;
  const up = (cur ?? 0) >= 0;

  return (
    <StatCard title="Funding Rate (8 jam)" ariaLabel="Funding rate">
      <div className="flex items-end justify-between gap-2">
        <span
          className={`font-mono text-xl font-semibold tabular-nums ${!cur ? 'text-ink-3' : up ? 'text-amber' : 'text-ink-2'}`}
        >
          {cur !== undefined && premium ? fmtPct(cur * 100, 4) : '—'}
        </span>
        {premium && (
          <span className="text-right text-[10px] leading-tight text-ink-4">
            funding berikutnya
            <br />
            <span className="font-mono tabular-nums text-ink-2">
              {nextIn > 0 ? fmtDurationSafe(nextIn) : 'sedang dibayar'}
            </span>
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 text-[10px] text-ink-4">
        <span>≈ {fmtNum((cur ?? 0) * 3 * 365 * 100, 1)}% per tahun</span>
        <span>·</span>
        <span>positif = long membayar short</span>
      </div>

      {/* sparkline 24×8 jam */}
      <div className="flex h-10 items-end gap-[3px]" aria-hidden>
        {bars.map((b, i) => {
          const h = Math.max(2, (Math.abs(b.rate) / maxAbs) * 38);
          return (
            <div key={i} className="flex flex-1 flex-col items-center justify-end gap-px">
              {b.rate >= 0 && <div className="w-full rounded-[1px] bg-amber/60" style={{ height: h }} />}
              <div className="h-px w-full bg-edge" />
              {b.rate < 0 && <div className="w-full rounded-[1px] bg-ink-3/60" style={{ height: h }} />}
            </div>
          );
        })}
      </div>
      <div className="text-[9px] text-ink-4">24 pembayaran funding terakhir (8 hari)</div>
      <Meaning f={factor} />
    </StatCard>
  );
}

function fmtDurationSafe(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return h > 0 ? `${h} j ${rm} m` : `${m} mnt`;
}

// ---------- OPEN INTEREST ----------
export function OiCard({
  oiHist,
  factor,
  tf,
}: {
  oiHist: OiPoint[];
  factor?: FactorResult;
  tf: Timeframe;
}) {
  const cur = oiHist.length > 0 ? oiHist[oiHist.length - 1].value : null;
  const prev = oiHist.length > 1 ? oiHist[oiHist.length - 2].value : null;
  const delta = cur !== null && prev ? ((cur - prev) / prev) * 100 : null;
  const data = oiHist.slice(-60).map((p) => ({ v: p.value, t: p.time }));

  return (
    <StatCard title="Open Interest (Notional)" ariaLabel="Open interest">
      <div className="flex items-end justify-between gap-2">
        <span className="font-mono text-xl font-semibold tabular-nums text-ink">
          {cur !== null ? fmtUsd(cur) : '—'}
        </span>
        {delta !== null && <span className={chip(delta >= 0)}>{fmtPct(delta)} / {TF_LABEL[tf]}</span>}
      </div>
      <div className="h-14">
        {data.length > 2 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <YAxis hide domain={['auto', 'auto']} />
              <Tooltip
                contentStyle={{
                  background: '#10151d',
                  border: '1px solid #26303c',
                  borderRadius: 4,
                  fontSize: 11,
                  color: '#e8ebf0',
                }}
                labelFormatter={(l) => new Date(Number(l) * 1000).toLocaleString('id-ID', { hour12: false })}
                formatter={(v) => [fmtUsd(Number(v)), 'OI']}
              />
              <Line type="monotone" dataKey="v" stroke="#e8b64c" strokeWidth={1.25} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] text-ink-4">menunggu data OI…</div>
        )}
      </div>
      <div className="text-[9px] text-ink-4">60 titik terakhir periode {TF_LABEL[tf]} · sumber: Binance</div>
      <Meaning f={factor} />
    </StatCard>
  );
}

// ---------- LONG / SHORT ----------
function RatioRow({
  label,
  ratio,
  hint,
  contrarian,
  factor,
}: {
  label: string;
  ratio: number | null;
  hint: string;
  contrarian: boolean;
  factor?: FactorResult;
}) {
  const max = 2.8;
  const posPct = ratio !== null ? Math.min(ratio / max, 1) * 100 : 0;
  const neutralPct = (1 / max) * 100;
  const color = ratio === null ? '#6b7686' : contrarian ? (ratio > 1.15 ? '#f6465d' : ratio < 0.85 ? '#2ebd85' : '#98a2b0') : ratio >= 1 ? '#2ebd85' : '#f6465d';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] text-ink-2">{label}</span>
        <span className="font-mono text-[13px] font-semibold tabular-nums" style={{ color }}>
          {ratio !== null ? `${fmtNum(ratio)}×` : '—'}
        </span>
      </div>
      <div className="relative mt-1 h-1 rounded-[2px] bg-track" aria-hidden>
        <div className="absolute top-[-1px] h-[calc(100%+2px)] w-px bg-edge-2" style={{ left: `${neutralPct}%` }} />
        {ratio !== null && (
          <div
            className="absolute top-0 h-full rounded-[2px]"
            style={{ left: 0, width: `${posPct}%`, background: color, opacity: 0.8 }}
          />
        )}
      </div>
      <div className="mt-0.5 text-[9px] leading-tight text-ink-4">{hint}</div>
      {factor && factor.available && (
        <div className={`mt-0.5 text-[10px] leading-tight ${factor.score < 0 ? 'text-down' : 'text-up'}`}>
          → skor {factor.score >= 0 ? '+' : ''}
          {fmtNum(factor.score, 2)} (kontrarian)
        </div>
      )}
    </div>
  );
}

export function LsCard({
  topLs,
  globalLs,
  taker,
  topFactor,
  globalFactor,
  takerFactorRes,
}: {
  topLs: RatioPoint[];
  globalLs: RatioPoint[];
  taker: RatioPoint[];
  topFactor?: FactorResult;
  globalFactor?: FactorResult;
  takerFactorRes?: FactorResult;
}) {
  const last = (arr: RatioPoint[]) => (arr.length > 0 ? arr[arr.length - 1].ratio : null);
  return (
    <StatCard title="Rasio Long / Short" ariaLabel="Rasio long short">
      <div className="space-y-3">
        <RatioRow
          label="Top trader (posisi)"
          ratio={last(topLs)}
          hint="garis tegak = 1,0 (seimbang)"
          contrarian
          factor={topFactor}
        />
        <RatioRow
          label="Akun global (retail)"
          ratio={last(globalLs)}
          hint="> 1 = lebih banyak akun long"
          contrarian
          factor={globalFactor}
        />
        <RatioRow
          label="Taker beli / jual"
          ratio={last(taker)}
          hint="> 1 = agresif beli dominan (mengikuti arah)"
          contrarian={false}
          factor={takerFactorRes}
        />
      </div>
    </StatCard>
  );
}

// ---------- FEAR & GREED ----------
const FNG_ID: Record<string, string> = {
  'Extreme Fear': 'Ketakutan Ekstrem',
  Fear: 'Ketakutan',
  Neutral: 'Netral',
  Greed: 'Keserakahan',
  'Extreme Greed': 'Keserakahan Ekstrem',
};

/** Skala diskrit 5 zona 0–100 (bukan gradien) dengan penanda garis tipis. */
function FngScale({ v }: { v: number | null }) {
  const zones = [
    { w: '25%', cls: 'bg-down/30' },
    { w: '19%', cls: 'bg-down/12' },
    { w: '11%', cls: 'bg-track' },
    { w: '20%', cls: 'bg-up/12' },
    { w: '25%', cls: 'bg-up/30' },
  ];
  return (
    <div className="relative flex h-2 gap-px" aria-hidden>
      {zones.map((z, i) => (
        <div key={i} className={`${z.w} ${z.cls} rounded-[1px]`} />
      ))}
      {v !== null && (
        <div
          className="absolute -top-1 h-4 w-[2px] -translate-x-1/2 rounded-[1px] bg-ink transition-all duration-300 ease-out"
          style={{ left: `${Math.min(Math.max(v, 0), 100)}%` }}
        />
      )}
    </div>
  );
}

export function FngCard({ fng }: { fng: { value: number; label: string; time: number } | null }) {
  const v = fng?.value ?? null;
  const color =
    v === null
      ? 'text-ink-3'
      : v <= 44
        ? 'text-down'
        : v <= 55
          ? 'text-ink-2'
          : 'text-up';
  const label = fng ? (FNG_ID[fng.label] ?? fng.label) : '—';
  return (
    <StatCard title="Fear & Greed (pasar spot)" ariaLabel="Fear and greed index">
      <div className="flex items-end justify-between gap-2">
        <span className={`font-mono text-xl font-semibold tabular-nums ${color}`}>{v ?? '—'}</span>
        <span className={`text-[10px] font-semibold ${color}`}>{label}</span>
      </div>
      <FngScale v={v} />
      <div className="flex justify-between text-[9px] tabular-nums text-ink-4">
        <span>0 takut</span>
        <span>100 serakah</span>
      </div>
      <p className="text-[11px] leading-relaxed text-ink-3">
        Indikator agregat pasar spot &amp; volatilitas. Panel informasi — tidak ikut dihitung ke skor
        komposit yang fokus pada derivatif.
      </p>
      {fng && <div className="text-[9px] text-ink-4">sumber: alternative.me · {new Date(fng.time).toLocaleDateString('id-ID')}</div>}
    </StatCard>
  );
}

// ---------- wrapper grid 4 kartu ----------
export function MarketCards({
  snap,
  composite,
  tf,
  fng,
}: {
  snap: {
    premium: PremiumIndex | null;
    fundingHist: FundingPoint[];
    oiHist: OiPoint[];
    topLs: RatioPoint[];
    globalLs: RatioPoint[];
    taker: RatioPoint[];
  } | null;
  composite: Composite;
  tf: Timeframe;
  fng: { value: number; label: string; time: number } | null;
}) {
  const byId = (id: string) => composite.factors.find((f) => f.id === id);
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <FundingCard
        premium={snap?.premium ?? null}
        fundingHist={snap?.fundingHist ?? []}
        factor={byId('funding')}
      />
      <OiCard oiHist={snap?.oiHist ?? []} factor={byId('oi')} tf={tf} />
      <LsCard
        topLs={snap?.topLs ?? []}
        globalLs={snap?.globalLs ?? []}
        taker={snap?.taker ?? []}
        topFactor={byId('topLS')}
        globalFactor={byId('globalLS')}
        takerFactorRes={byId('taker')}
      />
      <FngCard fng={fng} />
    </div>
  );
}
