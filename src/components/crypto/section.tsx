'use client';

// Seksi halaman scroll (bukan panel fixed): header strip + badan yang tumbuh
// alami mengikuti isi. scroll-mt menahan jarak dari sticky nav saat anchor.

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Tone } from '@/components/terminal/panel-frame';

const TONE_CLASS: Record<Tone, string> = {
  amber: '',
  cyan: 'sec-head-cyan',
  purple: 'sec-head-purple',
  green: 'sec-head-green',
  red: 'sec-head-red',
  dim: 'sec-head-dim',
};

export function PageSection({
  id,
  title,
  tone = 'amber',
  right,
  children,
  className,
}: {
  id: string;
  title: string;
  tone?: Tone;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn('scroll-mt-[76px] border-b border-edge bg-panel', className)}>
      <header className="sticky top-[64px] z-20 flex h-8 items-center justify-between gap-3 border-b border-edge bg-panel-2 px-3">
        <h2 className={cn('sec-head whitespace-nowrap', TONE_CLASS[tone])}>{title}</h2>
        {right ? <div className="flex min-w-0 items-center gap-2 overflow-hidden">{right}</div> : null}
      </header>
      <div>{children}</div>
    </section>
  );
}

/** Bar navigasi seksi (sticky di bawah navbar) + scroll-spy sederhana. */
export function SectionNav({ links }: { links: { id: string; label: string }[] }) {
  const [active, setActive] = useState(links[0]?.id ?? '');

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const line = 96;
        let cur = links[0]?.id ?? '';
        for (const l of links) {
          const el = document.getElementById(l.id);
          if (!el) continue;
          if (el.getBoundingClientRect().top <= line) cur = l.id;
        }
        setActive(cur);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [links]);

  return (
    <nav
      aria-label="Navigasi seksi"
      className="sticky top-9 z-30 flex h-7 items-stretch overflow-x-auto border-b border-edge bg-panel"
    >
      {links.map((l) => (
        <a
          key={l.id}
          href={`#${l.id}`}
          aria-current={active === l.id ? 'true' : undefined}
          className={cn(
            'flex shrink-0 items-center border-b-2 px-3 font-mono text-[9px] font-semibold tracking-[0.12em] transition-colors',
            active === l.id ? 'border-amber text-amber' : 'border-transparent text-ink-4 hover:text-ink-2',
          )}
        >
          {l.label}
        </a>
      ))}
    </nav>
  );
}
