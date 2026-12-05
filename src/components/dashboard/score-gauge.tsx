'use client';

import { TrendingDown, TrendingUp, MoveRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Composite } from '@/lib/algorithm';
import type { Timeframe } from '@/lib/binance';
import { TF_LABEL } from '@/lib/format';

interface ScoreGaugeProps {
  composite: Composite;
  tf: Timeframe;
}

/** Skala diskrit −100…+100: 5 zona dengan intensitas berbeda, penanda garis tipis. */
function ZoneScale({ s }: { s: number }) {
  const clamped = Math.max(-100, Math.min(100, s));
  const markerLeft = 50 + clamped / 2;
  const zones = [
    { w: '20%', cls: 'bg-down/30' },
    { w: '15%', cls: 'bg-down/12' },
    { w: '30%', cls: 'bg-track' },
    { w: '15%', cls: 'bg-up/12' },
    { w: '20%', cls: 'bg-up/30' },
  ];
  return (
    <div
      role="img"
      aria-label={`Skor komposit ${Math.round(s)} dari -100 sampai +100`}
      className="space-y-1.5"
    >
      <div className="relative flex h-2 gap-px" aria-hidden>
        {zones.map((z, i) => (
          <div key={i} className={`${z.w} ${z.cls} rounded-[1px]`} />
        ))}
        <div
          className="absolute -top-1 h-4 w-[2px] -translate-x-1/2 rounded-[1px] bg-ink transition-all duration-300 ease-out"
          style={{ left: `${markerLeft}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-[10px] tabular-nums text-ink-4" aria-hidden>
        <span>−100</span>
        <span>−25</span>
        <span>+25</span>
        <span>+100</span>
      </div>
    </div>
  );
}

export function ScoreGauge({ composite, tf }: ScoreGaugeProps) {
  const s = composite.score;
  const rounded = Math.round(s); // tanda mengikuti nilai yang ditampilkan, bukan nilai mentah
  const bull = rounded >= 25;
  const bear = rounded <= -25;
  const color = bull ? 'text-up' : bear ? 'text-down' : 'text-ink';
  const chip = bull
    ? 'border-up/40 text-up'
    : bear
      ? 'border-down/40 text-down'
      : 'border-edge-2 text-ink-2';
  const top = composite.factors.find((f) => f.top && f.available);

  return (
    <Card className="h-full border-edge bg-panel">
      <CardHeader className="px-4 pb-0 pt-3.5">
        <CardTitle className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          <span>Skor Komposit Derivatif</span>
          <span className="rounded border border-edge-2 bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-ink-2">
            {TF_LABEL[tf]}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col space-y-4 px-4 pb-4 pt-3">
        <div className="flex items-center gap-3">
          <div className={`font-mono text-[44px] font-semibold leading-none tabular-nums ${color}`}>
            {rounded > 0 ? '+' : ''}
            {rounded}
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold ${chip}`}
          >
            {bull ? (
              <TrendingUp size={13} aria-hidden />
            ) : bear ? (
              <TrendingDown size={13} aria-hidden />
            ) : (
              <MoveRight size={13} aria-hidden />
            )}
            {composite.label}
          </span>
        </div>

        <ZoneScale s={s} />

        <div className="flex items-center justify-between border-t border-edge pt-3 text-[11px] text-ink-3">
          <span>
            <span className="font-mono font-semibold tabular-nums text-ink-2">
              {composite.activeCount}
            </span>
            /{composite.totalFactors} faktor aktif
          </span>
          <span className="text-[10px] text-ink-4">
            bobot dinormalisasi ulang bila ada faktor nonaktif
          </span>
        </div>

        {/* Faktor dominan (kontribusi persen terbesar) */}
        {top && (
          <div className="mt-auto rounded border border-edge border-l-2 border-l-amber bg-panel-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-amber">
                Faktor Dominan
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-amber">
                {top.contributionPct.toFixed(0)}% dari skor
              </span>
            </div>
            <div className="mt-1 text-[13px] font-semibold text-ink">{top.label}</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-2">{top.meaning}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
