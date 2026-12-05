'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Composite, FactorResult } from '@/lib/algorithm';
import { fmtNum } from '@/lib/format';

/** Bar sinyal dua arah: pusat = 0 (netral), kanan naik, kiri turun. */
function SignalBar({ score }: { score: number }) {
  const w = Math.min(Math.abs(score), 1) * 50;
  const pos = score >= 0;
  return (
    <div className="relative h-1.5 w-full min-w-[64px] rounded-[2px] bg-track" aria-hidden>
      <div className="absolute left-1/2 top-[-2px] h-[calc(100%+4px)] w-px bg-edge-2" />
      {w > 0.5 && (
        <div
          className={`absolute top-0 h-full rounded-[2px] ${pos ? 'bg-up/85' : 'bg-down/85'}`}
          style={pos ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }}
        />
      )}
    </div>
  );
}

function FactorRow({ f }: { f: FactorResult }) {
  const scoreColor = !f.available
    ? 'text-ink-4'
    : f.score > 0.05
      ? 'text-up'
      : f.score < -0.05
        ? 'text-down'
        : 'text-ink-2';
  const contribColor = !f.available ? 'text-ink-4' : f.score >= 0 ? 'text-up' : 'text-down';
  const barColor = !f.available ? '' : f.score >= 0 ? 'bg-up/70' : 'bg-down/70';
  return (
    <div
      className={`grid grid-cols-1 gap-x-4 gap-y-2 px-4 py-2.5 sm:grid-cols-[190px_1fr_56px_84px] lg:grid-cols-[200px_minmax(120px,1fr)_56px_96px_minmax(0,1.05fr)] lg:items-center ${
        f.top && f.available
          ? 'border-b border-edge bg-amber/[0.045] lg:border-l-2 lg:border-l-amber lg:pl-3.5'
          : 'border-b border-edge/60'
      } ${!f.available ? 'opacity-50' : ''}`}
    >
      {/* Nama faktor + nilai mentah */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-ink">{f.label}</span>
          {f.top && f.available && (
            <span className="inline-flex items-center rounded border border-amber/50 px-1 py-px text-[8px] font-bold uppercase leading-[1.4] tracking-[0.08em] text-amber">
              Dominan
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-ink-4">{f.raw}</div>
      </div>

      {/* Bar sinyal */}
      <div className="flex items-center gap-2">
        <SignalBar score={f.available ? f.score : 0} />
        <span className={`w-11 shrink-0 text-right font-mono text-[11px] tabular-nums ${scoreColor}`}>
          {f.available ? (f.score >= 0 ? '+' : '') + fmtNum(f.score, 2) : '—'}
        </span>
      </div>

      {/* Bobot efektif */}
      <div className="text-right font-mono text-[11px] tabular-nums text-ink-2 lg:text-center">
        {f.available ? `${(f.effectiveWeight * 100).toFixed(0)}%` : '—'}
      </div>

      {/* Kontribusi: bar proporsional + angka */}
      <div className="flex items-center justify-end gap-2 lg:justify-start">
        <div className="h-[3px] w-12 overflow-hidden rounded-[2px] bg-track" aria-hidden>
          {f.available && (
            <div
              className={`h-full rounded-[2px] ${barColor}`}
              style={{ width: `${Math.min(f.contributionPct, 100)}%` }}
            />
          )}
        </div>
        <span className={`w-10 text-right font-mono text-xs font-semibold tabular-nums ${contribColor}`}>
          {f.available ? `${f.contributionPct.toFixed(0)}%` : '—'}
        </span>
      </div>

      {/* Makna */}
      <div className="hidden text-[11px] leading-relaxed text-ink-3 lg:block">{f.meaning}</div>
    </div>
  );
}

export function FactorTable({ composite }: { composite: Composite }) {
  return (
    <Card className="border-edge bg-panel">
      <CardHeader className="px-4 pb-0 pt-3.5">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          <span>Faktor &amp; Kontribusi terhadap Skor</span>
          <span className="text-[10px] font-normal normal-case tracking-normal text-ink-4">
            diurutkan dari kontribusi terbesar · skor faktor −1 (dorong turun) … +1 (dorong naik)
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 pb-0">
        <div className="mt-3 hidden grid-cols-[200px_minmax(120px,1fr)_56px_96px_minmax(0,1.05fr)] items-center border-b border-edge bg-panel-2/60 px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-4 lg:grid">
          <div>Faktor</div>
          <div>Sinyal</div>
          <div className="text-center">Bobot</div>
          <div>Kontribusi</div>
          <div>Interpretasi Objektif</div>
        </div>
        <div>
          {composite.factors.map((f) => (
            <FactorRow key={f.id} f={f} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
