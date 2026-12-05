'use client';

// Bingkai seksi terminal: strip judul berwarna + badan scroll.
// Sengaja BUKAN card: tanpa rounded, tanpa shadow, dipisah garis 1px.

import { cn } from '@/lib/utils';

export type Tone = 'amber' | 'cyan' | 'purple' | 'green' | 'red' | 'dim';

const TONE_CLASS: Record<Tone, string> = {
  amber: '',
  cyan: 'sec-head-cyan',
  purple: 'sec-head-purple',
  green: 'sec-head-green',
  red: 'sec-head-red',
  dim: 'sec-head-dim',
};

export function PanelFrame({
  title,
  tone = 'amber',
  right,
  children,
  className,
  bodyClass,
}: {
  title: string;
  tone?: Tone;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={cn('flex min-h-0 flex-col border-b border-edge bg-panel', className)}>
      <header className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-edge bg-panel-2 px-2">
        <h2 className={cn('sec-head whitespace-nowrap', TONE_CLASS[tone])}>{title}</h2>
        {right ? <div className="flex min-w-0 items-center gap-2">{right}</div> : null}
      </header>
      <div className={cn('min-h-0 flex-1 overflow-auto custom-scroll', bodyClass)}>{children}</div>
    </section>
  );
}
