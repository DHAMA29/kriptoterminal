'use client';

// Bar kontrol halaman scanner: harga 24 jam, pemilih simbol, refresh.
// Brand & navigasi global ada di SiteHeader (di atasnya).

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Fng, Ticker24 } from '@/lib/binance';
import { SYMBOLS } from '@/lib/binance';
import { fmtClock, fmtNum, fmtPct, fmtPrice, fmtUsd } from '@/lib/format';

interface HeaderProps {
  symbol: string;
  onSymbol: (s: string) => void;
  ticker: Ticker24 | null;
  fng: Fng | null;
  refreshIn: number;
  onRefresh: () => void;
  loading: boolean;
  errors: string[];
  fetchedAt: number | null;
}

function fngColor(v: number): string {
  if (v <= 25) return 'bg-down';
  if (v <= 44) return 'bg-amber';
  if (v <= 55) return 'bg-ink-3';
  return 'bg-up';
}

function fngLabelId(v: number): string {
  if (v <= 25) return 'Takut Ekstrem';
  if (v <= 44) return 'Takut';
  if (v <= 55) return 'Netral';
  if (v <= 75) return 'Serakah';
  return 'Serakah Ekstrem';
}

/** Statistik kecil di header: label kapital + nilai mono. */
function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-ink-4">{label}</span>
      <span className="font-mono text-[11px] tabular-nums text-ink-2">{value}</span>
    </div>
  );
}

export function Header({
  symbol,
  onSymbol,
  ticker,
  fng,
  refreshIn,
  onRefresh,
  loading,
  errors,
  fetchedAt,
}: HeaderProps) {
  const up = (ticker?.changePct ?? 0) >= 0;
  return (
    <header className="sticky top-11 z-40 border-b border-edge bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        {/* Harga & statistik 24 jam */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-baseline gap-2">
            <span
              className={`font-mono text-lg font-semibold tabular-nums leading-none ${up ? 'text-up' : 'text-down'}`}
            >
              {ticker ? fmtPrice(ticker.lastPrice) : '—'}
            </span>
            {ticker && (
              <span
                className={`font-mono text-xs font-medium tabular-nums ${up ? 'text-up' : 'text-down'}`}
              >
                {fmtPct(ticker.changePct)}
              </span>
            )}
          </div>
          {ticker && (
            <div className="hidden items-center gap-4 lg:flex">
              <MiniStat label="24j Tertinggi" value={fmtPrice(ticker.high)} />
              <MiniStat label="24j Terendah" value={fmtPrice(ticker.low)} />
              <MiniStat label="Volume 24j" value={fmtUsd(ticker.quoteVolume)} />
            </div>
          )}
        </div>

        {/* Pasangan trading */}
        <Select value={symbol} onValueChange={onSymbol}>
          <SelectTrigger
            size="sm"
            aria-label="Pilih pasangan trading"
            className="h-8 w-[136px] border-edge-2 bg-panel font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SYMBOLS.map((s) => (
              <SelectItem key={s} value={s} className="font-mono text-xs">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Kontrol kanan */}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {errors.length > 0 && (
            <span
              title={errors.join('\n')}
              className="inline-flex cursor-help items-center gap-1.5 rounded border border-down/40 px-2 py-1 text-[10px] font-semibold text-down"
            >
              <AlertTriangle size={11} /> {errors.length} sumber gagal
            </span>
          )}
          {fng && (
            <span
              title={`Fear & Greed Index: ${fngLabelId(fng.value)} (sumber: alternative.me)`}
              className="inline-flex items-center gap-1.5 rounded border border-edge-2 px-2 py-1 font-mono text-[10px] tabular-nums text-ink-2"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${fngColor(fng.value)}`} aria-hidden />
              F&amp;G {fng.value}
              <span className="font-sans text-ink-3">· {fngLabelId(fng.value)}</span>
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            aria-label={`Refresh sekarang, refresh otomatis dalam ${refreshIn} detik`}
            className="h-8 gap-1.5 border-edge-2 bg-panel px-2.5 font-mono text-[11px] text-ink-2 hover:bg-panel-2 hover:text-ink"
          >
            <RefreshCw size={12} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
            {fmtNum(refreshIn, 0)}s
          </Button>
          {fetchedAt && (
            <span className="hidden font-mono text-[10px] tabular-nums text-ink-4 xl:inline">
              {fmtClock(fetchedAt)}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
