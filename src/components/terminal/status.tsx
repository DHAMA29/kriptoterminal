'use client';

// Komponen status data (spesifikasi §4) — pill LIVE/CONNECTING/DISCONNECTED/
// STALE/API ERROR/DATA UNAVAILABLE + sel nilai dengan pelindung anti-nol-palsu.
// Semua label terminal: mono, kapital, kecil.

import { cn } from '@/lib/utils';
import { dataAgeSec, useNow, type DataStatus } from '@/lib/conn';
import { fmtClockWib } from '@/lib/format';

const PILL: Record<DataStatus, { label: string; cls: string; dot: string }> = {
  live: { label: 'LIVE', cls: 'text-up', dot: 'bg-up dot-live' },
  stale: { label: 'TERAKHIR', cls: 'text-amber', dot: 'bg-amber' },
  connecting: { label: 'CONNECTING', cls: 'text-amber', dot: 'bg-amber dot-live' },
  error: { label: 'API ERROR', cls: 'text-down', dot: 'bg-down' },
  empty: { label: 'DATA UNAVAILABLE', cls: 'text-ink-4', dot: 'bg-ink-4' },
};

export function StatusPill({ status, className }: { status: DataStatus; className?: string }) {
  const p = PILL[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold tracking-[0.1em]', p.cls, className)}>
      <span className={cn('h-1.5 w-1.5 shrink-0', p.dot)} />
      {p.label}
    </span>
  );
}

/** Baris transparansi untuk modul yang sumbernya butuh API key / tidak tersedia. */
export function UnavailableNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="border border-dashed border-edge-2 bg-panel-2 px-2 py-1.5 font-mono text-[9px] leading-relaxed tracking-[0.04em] text-ink-4">
      <span className="font-semibold text-ink-3">DATA UNAVAILABLE · </span>
      {children}
    </p>
  );
}

/**
 * Sel nilai aman: angka non-finite/null → '—' (BUKAN 0).
 * na bila pemanggil tahu sumbernya tidak menyediakan field (berbeda dari gagal fetch).
 */
export function Val({
  v,
  fmt,
  na,
  className,
  children,
}: {
  v: number | null | undefined;
  fmt: (n: number) => string;
  na?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  if (children !== undefined) return <span className={className}>{children}</span>;
  if (na || v === null || v === undefined || !Number.isFinite(v)) {
    return <span className={cn('text-ink-4', className)}>—</span>;
  }
  return <span className={className}>{fmt(v)}</span>;
}

/** Stempel waktu pembaruan: "UPDATE 12:34:56 WIB · 12 DTK LALU", amber bila stale. */
export function UpdatedAt({
  at,
  status,
  className,
}: {
  at: number;
  status: DataStatus;
  className?: string;
}) {
  const now = useNow(1000);
  const age = dataAgeSec(at, now || Date.now());
  const stale = status === 'stale' || status === 'error' || status === 'empty';
  return (
    <span
      suppressHydrationWarning
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-[9px] tracking-[0.06em] tabular-nums',
        stale ? 'text-amber' : 'text-ink-4',
        className,
      )}
    >
      {at > 0 ? `UPDATE ${fmtClockWib(at)}` : 'MENUNGGU DATA'}
      {age !== null ? ` · ${age < 90 ? `${age} DTK` : `${Math.floor(age / 60)} MNT`} LALU` : ''}
    </span>
  );
}
