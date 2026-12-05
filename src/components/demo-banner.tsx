'use client';

// Banner mode demo bersama — tampil hanya bila URL memuat ?demo=1.

import { FlaskConical } from 'lucide-react';

export function DemoBanner() {
  return (
    <div className="border-b border-amber/25 bg-amber/[0.05] px-4 py-1.5">
      <div className="mx-auto flex max-w-[1440px] items-center gap-2 text-[11px] text-amber">
        <FlaskConical size={12} className="shrink-0" />
        Mode demo: seluruh angka adalah simulasi deterministik untuk pratinjau UI. Hapus
        <code className="mx-1 whitespace-nowrap rounded border border-amber/30 bg-panel px-1 py-0.5 font-mono text-[10px]">
          ?demo=1
        </code>
        dari URL untuk kembali ke data live.
      </div>
    </div>
  );
}
