'use client';

// PANEL KANAN — Quantitative Intelligence:
// skor komposit derivatif, kontribusi faktor, ringkasan teknikal,
// level S/R & risk/reward, probabilitas historis, sinyal, berita dampak tinggi.

import type { Composite } from '@/lib/algorithm';
import {
  continuationStat,
  detectSignals,
  riskReward,
  techSummary,
  type SignalMark,
} from '@/lib/indicators';
import type { Candle, ChartTf, Fng } from '@/lib/binance';
import { fngColor, fmtNum, fmtPct, fmtPrice, fmtRelTime, fmtUsd } from '@/lib/format';
import { PanelFrame } from './panel-frame';
import type { NewsPayload } from '@/hooks/use-news';
import type { Timeframe } from '@/lib/binance';

const SCORE_COLOR = (s: number) => (s >= 25 ? 'text-up' : s <= -25 ? 'text-down' : 'text-amber');

export function RightPanel({
  composite,
  candles,
  tf,
  atf,
  fng,
  news,
  className,
  style,
}: {
  composite: Composite;
  candles: Candle[];
  tf: ChartTf;
  atf: Timeframe;
  fng: Fng | null;
  news: NewsPayload | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  const tech = techSummary(candles);
  const rr = riskReward(candles);
  const cont = continuationStat(candles);
  const sigs: SignalMark[] = detectSignals(candles).slice(-5).reverse();
  const topNews = (news?.items ?? []).filter((n) => n.impact === 'TINGGI').slice(0, 3);
  const topFactor = composite.factors.find((f) => f.available && f.top);
  const score = composite.score;

  const pct = (v: number) => `${((Math.abs(v) / 100) * 50).toFixed(0)}%`;
  const barW = (f: (typeof composite.factors)[number]) =>
    f.available ? Math.max(2, Math.round(f.contributionPct)) : 0;

  return (
    <div className={`flex min-h-0 flex-col divide-y divide-edge overflow-y-auto custom-scroll ${className ?? ''}`} style={style}>
      {/* SKOR KOMPOSIT */}
      <section className="shrink-0 border-b border-edge bg-panel">
        <header className="flex h-7 items-center justify-between border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head">SKOR KOMPOSIT {atf.toUpperCase()}</h2>
          <span className="tnum text-[9px] text-ink-4">{composite.activeCount}/{composite.totalFactors} FAKTOR</span>
        </header>
        <div className="px-2 py-2">
          <div className="flex items-baseline justify-between">
            <span className={`tnum text-[26px] font-bold leading-none ${SCORE_COLOR(score)}`}>
              {score > 0 ? '+' : ''}{fmtNum(score, 1)}
            </span>
            <span className={`font-mono text-[10px] font-semibold tracking-[0.1em] ${SCORE_COLOR(score)}`}>
              {score >= 25 ? '▲' : score <= -25 ? '▼' : '■'} {composite.label.toUpperCase()}
            </span>
          </div>
          {/* skala -100..+100: bar terbagi di tengah */}
          <div className="mt-2 flex h-[10px] w-full border border-edge">
            <div className="relative flex-1 bg-[rgba(246,70,93,0.16)]">
              {score < 0 && (
                <div className="absolute right-0 top-0 h-full bg-down" style={{ width: pct(score) }} />
              )}
            </div>
            <div className="h-full w-px bg-ink-4" />
            <div className="relative flex-1 bg-[rgba(46,189,133,0.16)]">
              {score > 0 && (
                <div className="absolute left-0 top-0 h-full bg-up" style={{ width: pct(score) }} />
              )}
            </div>
          </div>
          <div className="mt-0.5 flex justify-between font-mono text-[8px] text-ink-4">
            <span>BEARISH −100</span>
            <span>NETRAL</span>
            <span>+100 BULLISH</span>
          </div>
          {topFactor && (
            <p className="mt-1.5 text-[10px] leading-snug text-ink-3">
              Penggerak utama: <span className="font-mono text-[10px] text-amber">{topFactor.label.toUpperCase()}</span>{' '}
              ({fmtNum(topFactor.contributionPct, 0)}%) — {topFactor.meaning}
            </p>
          )}
        </div>
      </section>

      {/* KONTRIBUSI FAKTOR */}
      <section className="shrink-0 border-b border-edge bg-panel">
        <header className="flex h-7 items-center border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head sec-head-cyan">KONTRIBUSI FAKTOR</h2>
        </header>
        <div className="px-2 py-1">
          {composite.factors.map((f) => (
            <div key={f.id} className={`py-[3px] ${f.available ? '' : 'opacity-50'}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className={`truncate font-mono text-[9px] tracking-[0.06em] ${f.top ? 'text-amber' : 'text-ink-2'}`}>
                  {f.top ? '★ ' : ''}{f.label.toUpperCase()}
                </span>
                <span className={`tnum shrink-0 text-[10px] ${f.score > 0.05 ? 'text-up' : f.score < -0.05 ? 'text-down' : 'text-ink-3'}`}>
                  {f.available ? `${f.score > 0 ? '+' : ''}${fmtNum(f.score, 2)}` : '—'}
                </span>
              </div>
              <div className="mt-[2px] flex h-[5px] items-center">
                <div className="flex h-full w-full bg-track">
                  {f.available && (
                    <div
                      className={`h-full ${f.score >= 0 ? 'bg-up' : 'bg-down'}`}
                      style={{ width: `${Math.min(100, barW(f))}%` }}
                    />
                  )}
                </div>
                <span className="tnum ml-2 w-9 shrink-0 text-right text-[9px] text-ink-4">
                  {f.available ? `${fmtNum(f.contributionPct, 0)}%` : ''}
                </span>
              </div>
              <div className="font-mono text-[8px] text-ink-4">{f.raw}</div>
            </div>
          ))}
        </div>
      </section>

      {/* TEKNIKAL */}
      <section className="shrink-0 border-b border-edge bg-panel">
        <header className="flex h-7 items-center justify-between border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head sec-head-purple">TEKNIKAL {tf.toUpperCase()}</h2>
        </header>
        <div className="px-2 py-1">
          {tech ? (
            <>
              <div className="kv">
                <span className="k">RSI(14)</span>
                <span className={`tnum text-[11px] ${(tech.rsi ?? 50) >= 70 ? 'text-down' : (tech?.rsi ?? 50) <= 30 ? 'text-up' : 'text-ink'}`}>
                  {tech.rsi?.toFixed(1) ?? '—'} <span className="text-[9px] text-ink-4">{tech.rsiZone}</span>
                </span>
              </div>
              <div className="kv">
                <span className="k">MACD</span>
                <span className={`font-mono text-[10px] ${(tech.macdHist ?? 0) > 0 ? 'text-up' : 'text-down'}`}>
                  {tech.macdState}
                </span>
              </div>
              <div className="kv">
                <span className="k">EMA20×50</span>
                <span className={`font-mono text-[10px] ${tech.emaTrend === 'NAIK' ? 'text-up' : tech.emaTrend === 'TURUN' ? 'text-down' : 'text-ink-3'}`}>
                  {tech.emaTrend}
                </span>
              </div>
              <div className="kv">
                <span className="k">Bollinger</span>
                <span className="font-mono text-[10px] text-ink-2">{tech.bbNote}</span>
              </div>
              <div className="kv">
                <span className="k">Volatilitas (ATR)</span>
                <span className="tnum text-[11px] text-ink">
                  {tech.atrPct?.toFixed(2) ?? '—'}% <span className="text-[9px] text-amber">{tech.volLabel}</span>
                </span>
              </div>
              <div className="kv">
                <span className="k">Fear &amp; Greed</span>
                <span className="tnum text-[11px]" style={{ color: fng ? fngColor(fng.value) : undefined }}>
                  {fng ? `${fng.value} · ${fngZoneShort(fng.value)}` : '—'}
                </span>
              </div>
            </>
          ) : (
            <p className="py-1.5 font-mono text-[10px] text-ink-4">DATA BELUM CUKUP (MIN. 60 KANDIL)</p>
          )}
        </div>
      </section>

      {/* LEVEL & R/R */}
      <section className="shrink-0 border-b border-edge bg-panel">
        <header className="flex h-7 items-center border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head sec-head-green">LEVEL &amp; RISK/REWARD</h2>
        </header>
        <div className="px-2 py-1">
          <div className="grid grid-cols-2 gap-x-3">
            <div>
              <div className="kv">
                <span className="k">Support</span>
                <span className="tnum text-[11px] text-cyan">{rr.support ? fmtPrice(rr.support) : '—'}</span>
              </div>
              <div className="kv">
                <span className="k">Resistance</span>
                <span className="tnum text-[11px] text-amber">{rr.resistance ? fmtPrice(rr.resistance) : '—'}</span>
              </div>
              <div className="kv">
                <span className="k">Stop Long</span>
                <span className="tnum text-[11px] text-down">{rr.stopLong ? fmtPrice(rr.stopLong) : '—'}</span>
              </div>
              <div className="kv">
                <span className="k">Target Long</span>
                <span className="tnum text-[11px] text-up">{rr.targetLong ? fmtPrice(rr.targetLong) : '—'}</span>
              </div>
            </div>
            <div>
              <div className="kv">
                <span className="k">R/R Long</span>
                <span className={`tnum text-[11px] ${(rr.longRr ?? 0) >= 1.5 ? 'text-up' : 'text-ink-2'}`}>
                  {rr.longRr ? `${fmtNum(rr.longRr, 2)}×` : '—'}
                </span>
              </div>
              <div className="kv">
                <span className="k">R/R Short</span>
                <span className={`tnum text-[11px] ${(rr.shortRr ?? 0) >= 1.5 ? 'text-up' : 'text-ink-2'}`}>
                  {rr.shortRr ? `${fmtNum(rr.shortRr, 2)}×` : '—'}
                </span>
              </div>
              <div className="kv">
                <span className="k">Stop Short</span>
                <span className="tnum text-[11px] text-down">{rr.stopShort ? fmtPrice(rr.stopShort) : '—'}</span>
              </div>
              <div className="kv">
                <span className="k">Target Short</span>
                <span className="tnum text-[11px] text-cyan">{rr.targetShort ? fmtPrice(rr.targetShort) : '—'}</span>
              </div>
            </div>
          </div>
          <p className="mt-1 text-[9px] leading-snug text-ink-4">
            Stop = di luar S/R ± 1,5×ATR. R/R ≥ 1,5 dianggap setup layak; di bawah itu risiko tak sebanding.
          </p>
        </div>
      </section>

      {/* PROBABILITAS + SINYAL */}
      <section className="shrink-0 border-b border-edge bg-panel">
        <header className="flex h-7 items-center border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head sec-head-purple">PROBABILITAS &amp; SINYAL</h2>
        </header>
        <div className="px-2 py-1">
          <div className="kv">
            <span className="k">P(Lanjut Naik)</span>
            <span className={`tnum text-[11px] ${(cont.bullProb ?? 0) >= 55 ? 'text-up' : 'text-ink-2'}`}>
              {cont.bullProb !== null ? `${fmtNum(cont.bullProb, 0)}% (n=${cont.bullSample})` : '—'}
            </span>
          </div>
          <div className="kv">
            <span className="k">P(Lanjut Turun)</span>
            <span className={`tnum text-[11px] ${(cont.bearProb ?? 0) >= 55 ? 'text-down' : 'text-ink-2'}`}>
              {cont.bearProb !== null ? `${fmtNum(cont.bearProb, 0)}% (n=${cont.bearSample})` : '—'}
            </span>
          </div>
          <p className="mt-0.5 text-[9px] leading-snug text-ink-4">
            Frekuensi historis kandil berikutnya searah tren EMA20×50 + RSI — statistik, bukan prediksi.
          </p>
          <div className="mt-1.5 border-t border-edge pt-1.5">
            {sigs.length > 0 ? (
              sigs.map((g) => (
                <div key={g.time} className="kv">
                  <span className="k">{fmtRelTime(g.time * 1000)}</span>
                  <span className={`font-mono text-[10px] font-semibold ${g.type === 'buy' ? 'text-up' : 'text-down'}`}>
                    {g.type === 'buy' ? 'BUY' : 'SELL'} <span className="text-ink-4">{g.label}</span>
                  </span>
                </div>
              ))
            ) : (
              <p className="font-mono text-[10px] text-ink-4">BELUM ADA SINYAL CROSS DI 60 BAR TERAKHIR</p>
            )}
          </div>
        </div>
      </section>

      {/* BERITA DAMPAK TINGGI */}
      <section className="shrink-0 bg-panel">
        <header className="flex h-7 items-center justify-between border-b border-edge bg-panel-2 px-2">
          <h2 className="sec-head sec-head-red">BERITA DAMPAK TINGGI</h2>
          <a href="/news" className="font-mono text-[9px] tracking-[0.1em] text-ink-4 hover:text-amber">
            SEMUA →
          </a>
        </header>
        <div className="px-2 py-1">
          {topNews.length > 0 ? (
            topNews.map((n) => (
              <a
                key={n.id}
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block border-b border-edge/60 py-1 last:border-0 hover:bg-panel-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[9px] text-ink-4">{n.source.toUpperCase()}</span>
                  <span className="font-mono text-[9px] text-ink-4">{fmtRelTime(n.publishedAt)}</span>
                </div>
                <p className="text-[10px] leading-snug text-ink-2 hover:text-ink">
                  {n.titleId ?? n.title}
                </p>
                {n.excerpt && <p className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-ink-4">{n.excerpt}</p>}
              </a>
            ))
          ) : (
            <p className="py-1.5 font-mono text-[10px] text-ink-4">MEMUAT BERITA…</p>
          )}
        </div>
      </section>
    </div>
  );
}

function fngZoneShort(v: number): string {
  if (v < 25) return 'TAKUT EKSTREM';
  if (v < 45) return 'TAKUT';
  if (v < 55) return 'NETRAL';
  if (v < 75) return 'SERAKAH';
  return 'SERAKAH EKSTREM';
}
