'use client';

// Pegangan resize panel (drag). Vertical = atur lebar kolom kiri/kanan,
// horizontal = atur tinggi panel bawah. Pointer events + capture.

import { useCallback, useRef } from 'react';

export function VResizer({ onDelta }: { onDelta: (dx: number) => void }) {
  const last = useRef(0);
  const down = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      last.current = e.clientX;
    },
    [],
  );
  const move = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - last.current;
      last.current = e.clientX;
      if (dx !== 0) onDelta(dx);
    },
    [onDelta],
  );
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Pegangan lebar panel"
      onPointerDown={down}
      onPointerMove={move}
      className="hidden w-[5px] shrink-0 cursor-col-resize border-x border-edge bg-background transition-colors hover:bg-amber/30 lg:block"
    />
  );
}

export function HResizer({ onDelta }: { onDelta: (dy: number) => void }) {
  const last = useRef(0);
  const down = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      last.current = e.clientY;
    },
    [],
  );
  const move = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const dy = e.clientY - last.current;
      last.current = e.clientY;
      if (dy !== 0) onDelta(dy);
    },
    [onDelta],
  );
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Pegangan tinggi panel"
      onPointerDown={down}
      onPointerMove={move}
      className="hidden h-[5px] shrink-0 cursor-row-resize border-y border-edge bg-background transition-colors hover:bg-amber/30 lg:block"
    />
  );
}
