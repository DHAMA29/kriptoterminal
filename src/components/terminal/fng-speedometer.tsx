'use client';

// SPEEDOMETER FEAR & GREED (0–100, busur 180°, gaya terminal)
// ------------------------------------------------------------
// 5 zona warna sesuai ambang resmi alternative.me:
//   0–25 EXTREME TAKUT (merah) · 25–45 TAKUT (oranye) · 45–55 NETRAL (amber)
//   55–75 SERAKAH (hijau muda) · 75–100 EXTREME SERAKAH (hijau)
// Jarum beranimasi (transisi CSS) + tanda tick 0/25/50/75/100.
// Skala SVG tetap (viewBox) → prop `size` mengatur lebar render.

import { fngZoneId, fngColor } from '@/lib/format';

const ZONES: { from: number; to: number; color: string }[] = [
  { from: 0, to: 25, color: '#f6465d' },
  { from: 25, to: 45, color: '#ff8a3d' },
  { from: 45, to: 55, color: '#ffb000' },
  { from: 55, to: 75, color: '#7fd6a4' },
  { from: 75, to: 100, color: '#2ebd85' },
];

const CX = 100;
const CY = 96;
const R = 74;

function pol(v: number, r: number): { x: number; y: number } {
  const a = Math.PI * (1 - v / 100); // 0 = kiri (180°), 100 = kanan (0°)
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
}

function arcPath(a: number, b: number, r: number): string {
  const p1 = pol(a, r);
  const p2 = pol(b, r);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

export function FngSpeedometer({
  value,
  size = 190,
  labels = true,
  showValue = true,
}: {
  value: number;
  size?: number;
  labels?: boolean;
  showValue?: boolean;
}) {
  const v = Math.max(0, Math.min(100, value));
  const color = fngColor(v);
  const zone = fngZoneId(v);
  const needleDeg = v * 1.8 - 90; // jarum menghadap atas = 50

  const tickOut = R + 8;
  const tickIn = R + 2;
  const labelR = R + 17;

  return (
    <div className="relative inline-block" role="img" aria-label={`Fear & Greed ${Math.round(v)} — ${zone}`}>
      <svg
        width={size}
        height={size * 0.66}
        viewBox="0 0 200 132"
        aria-hidden
        style={{ display: 'block' }}
      >
        {/* trek latar di belakang zona */}
        <path d={arcPath(0, 100, R)} fill="none" stroke="#12161b" strokeWidth="16" strokeLinecap="butt" />
        {/* zona warna */}
        {ZONES.map((z) => (
          <path key={z.from} d={arcPath(z.from, z.to, R)} fill="none" stroke={z.color} strokeWidth="12" opacity="0.92" />
        ))}
        {/* garis pembatas zona */}
        {ZONES.slice(1).map((z) => {
          const p1 = pol(z.from, R - 7);
          const p2 = pol(z.from, R + 7);
          return <line key={`sep${z.from}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#080808" strokeWidth="2" />;
        })}

        {/* tick tiap 10 */}
        {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((t) => {
          const p1 = pol(t, tickIn);
          const p2 = pol(t, tickOut);
          return (
            <line
              key={t}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={t % 25 === 0 ? '#646e7a' : '#3a424c'}
              strokeWidth={t % 25 === 0 ? 1.6 : 1}
            />
          );
        })}

        {/* label angka */}
        {labels &&
          [0, 25, 50, 75, 100].map((t) => {
            const p = pol(t, labelR);
            return (
              <text
                key={t}
                x={p.x}
                y={p.y + 3}
                fontSize="9"
                textAnchor="middle"
                fill="#646e7a"
                fontFamily="var(--font-mono)"
              >
                {t}
              </text>
            );
          })}

        {/* jarum (menghadap atas pada viewBox, dirotasi CSS) */}
        <g
          style={{
            transform: `rotate(${needleDeg}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 800ms cubic-bezier(0.2, 0.8, 0.3, 1)',
          }}
        >
          <polygon
            points={`${CX - 3},${CY} ${CX + 3},${CY} ${CX},${CY - (R - 12)}`}
            fill={color}
          />
          <line x1={CX} y1={CY} x2={CX} y2={CY - (R - 12) - 6} stroke={color} strokeWidth="1.6" />
        </g>
        {/* hub poros */}
        <circle cx={CX} cy={CY} r="5.5" fill="#12161b" stroke={color} strokeWidth="1.6" />
        <circle cx={CX} cy={CY} r="1.8" fill={color} />
      </svg>

      {showValue && (
        <div
          className="absolute inset-x-0 flex flex-col items-center"
          style={{ bottom: size * 0.08 }}
        >
          <span className="tnum font-mono text-[19px] font-semibold leading-none" style={{ color }}>
            {Math.round(v)}
          </span>
          <span className="mt-0.5 font-mono text-[8px] tracking-[0.14em] text-ink-3">{zone}</span>
        </div>
      )}
    </div>
  );
}
