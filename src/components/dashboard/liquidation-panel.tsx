'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { LiqEvent, LiqWindow, WsStatus } from '@/hooks/use-liquidations';
import { fmtClock, fmtDuration, fmtNum, fmtPrice, fmtUsd } from '@/lib/format';

const WIN_LABEL: Record<string, string> = {
  '15m': '15 menit',
  '1h': '1 jam',
  '4h': '4 jam',
  '1d': '1 hari',
};

function WindowStat({ w, symbol }: { w: LiqWindow; symbol: string }) {
  const total = w.longUsd + w.shortUsd;
  const longPct = total > 0 ? (w.longUsd / total) * 100 : 0;
  const covered = w.coveredMs >= w.windowMs * 0.9;
  return (
    <div className="rounded border border-edge bg-panel-2 p-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          {WIN_LABEL[w.key] ?? w.key}
        </span>
        <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">
          {total > 0 ? fmtUsd(total) : '$0'}
        </span>
      </div>
      {/* bar long (merah) vs short (hijau) */}
      <div className="mt-2 flex h-1 gap-px overflow-hidden rounded-[2px]" aria-hidden>
        <div className="h-full bg-down/70" style={{ width: `${longPct}%` }} />
        <div className="h-full flex-1 bg-up/70" />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] tabular-nums">
        <span className="text-down">L {fmtUsd(w.longUsd)} · {w.longCount}x</span>
        <span className="text-up">S {fmtUsd(w.shortUsd)} · {w.shortCount}x</span>
      </div>
      {!covered && (
        <div className="mt-1 text-[9px] leading-tight text-amber/90">
          data terkumpul {fmtDuration(w.coveredMs)} dari {WIN_LABEL[w.key] ?? w.key} — menunggu penuh
        </div>
      )}
      <div className="sr-only">
        Liquidasi {WIN_LABEL[w.key]}: total {fmtUsd(total)}, long {fmtUsd(w.longUsd)}, short{' '}
        {fmtUsd(w.shortUsd)}, {symbol}
      </div>
    </div>
  );
}

export function LiquidationPanel({
  windows,
  feed,
  status,
  symbol,
  openedAt,
}: {
  windows: LiqWindow[];
  feed: LiqEvent[];
  status: WsStatus;
  symbol: string;
  openedAt: number;
}) {
  const dot = status === 'live' ? 'bg-up' : status === 'connecting' ? 'bg-amber' : 'bg-down';
  const statusText = status === 'live' ? 'WS Live' : status === 'connecting' ? 'Menyambung…' : 'Terputus';

  return (
    <Card className="border-edge bg-panel">
      <CardHeader className="px-4 pb-0 pt-3.5">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          <span>
            Liquidasi Real-Time <span className="font-mono normal-case tracking-normal text-ink-2">({symbol})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-sans text-[10px] font-medium normal-case tracking-normal text-ink-2">
            <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
            {statusText}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 px-4 pb-4 pt-3 lg:grid-cols-[1fr_360px]">
        {/* agregat 4 jendela */}
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {windows.map((w) => (
            <WindowStat key={w.key} w={w} symbol={symbol} />
          ))}
          <div className="col-span-2 text-[10px] leading-relaxed text-ink-4 md:col-span-4">
            Dihitung dari stream publik <span className="font-mono">@forceOrder</span> Binance sejak
            halaman dibuka ({fmtDuration(Date.now() - openedAt)}). Merah = posisi long dilikuidasi
            (forced selling), hijau = posisi short dilikuidasi (short squeeze).
          </div>
        </div>

        {/* feed */}
        <div className="min-w-0">
          <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-3">
            Feed Terbaru
          </div>
          <div className="max-h-56 overflow-y-auto rounded border border-edge bg-panel-2 custom-scroll lg:max-h-72">
            {feed.length === 0 ? (
              <div className="px-3 py-6 text-center text-[11px] text-ink-4">
                Belum ada liquidasi sejak halaman dibuka — keadaan pasar tenang.
              </div>
            ) : (
              <ul>
                {feed.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center gap-2 border-b border-edge/60 px-2.5 py-1.5 text-[11px] last:border-0"
                  >
                    <span className="font-mono text-[9px] tabular-nums text-ink-4">{fmtClock(e.ts)}</span>
                    <span
                      className={`rounded border px-1 py-px font-mono text-[9px] font-semibold leading-none ${
                        e.side === 'long'
                          ? 'border-down/40 text-down'
                          : 'border-up/40 text-up'
                      }`}
                    >
                      {e.side === 'long' ? 'L' : 'S'}
                    </span>
                    <span className="truncate font-mono tabular-nums text-ink-2">
                      {fmtNum(e.qty, 3)} {symbol.replace('USDT', '')}
                    </span>
                    <span className="ml-auto shrink-0 font-mono font-semibold tabular-nums text-ink">
                      {fmtUsd(e.usd)}
                    </span>
                    <span className="hidden shrink-0 font-mono text-[10px] tabular-nums text-ink-4 sm:inline">
                      @ {fmtPrice(e.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
