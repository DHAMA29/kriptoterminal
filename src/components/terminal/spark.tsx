'use client';

// Sparkline SVG minimal (tanpa dependensi chart) untuk riwayat funding/OI.

import { sparkPath } from '@/lib/indicators';
import { fngColor } from '@/lib/format';

export function Spark({
  values,
  color,
  width = 110,
  height = 26,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const d = sparkPath(values, width, height);
  if (!d) return <span className="text-[10px] text-ink-4">—</span>;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth="1.2" />
    </svg>
  );
}

// ---------- Gauge Fear & Greed (busur 180°, gaya terminal) ----------

export function FngGauge({ value, size = 96 }: { value: number; size?: number }) {
  const r = 38;
  const cx = 50;
  const cy = 50;
  const rad = (v: number) => Math.PI * (1 - v / 100); // 0 kiri, 100 kanan
  const x = (v: number) => cx + r * Math.cos(rad(v));
  const y = (v: number) => cy - r * Math.sin(rad(v));
  const arc = (a: number, b: number) => `M ${x(a)} ${y(a)} A ${r} ${r} 0 0 1 ${x(b)} ${y(b)}`;
  const color = fngColor(value);
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden>
      <path d={arc(0, 100)} fill="none" stroke="#1a1e24" strokeWidth="7" />
      <path d={arc(0, Math.max(value, 1))} fill="none" stroke={color} strokeWidth="7" />
      <line x1={cx} y1={cy} x2={x(value)} y2={y(value)} stroke="#d8dce2" strokeWidth="1.4" />
      <circle cx={cx} cy={cy} r="2.4" fill="#d8dce2" />
      <text x="4" y="60" fontSize="7" fill="#646e7a" fontFamily="var(--font-mono)">0</text>
      <text x="90" y="60" fontSize="7" fill="#646e7a" fontFamily="var(--font-mono)">100</text>
    </svg>
  );
}
