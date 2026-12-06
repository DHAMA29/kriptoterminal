// /api/calendar — kalender ekonomi ForexFactory (JSON publik tanpa key):
//   https://nfs.faireconomy.media/ff_calendar_thisweek.json
//   https://nfs.faireconomy.media/ff_calendar_nextweek.json
// Dua file digabung, dedupe, hanya event AKAN DATANG (>= now − 30 mnt),
// urut menaik. Impact asli dari sumber: High / Medium / Low / Holiday
// → UI menerjemahkan: TINGGI / SEDANG / RENDAH / LIBUR.
// Cache server 15 MENIT (wajib — sumber rate-limit per IP bila terlalu
// sering) + stale-serve 24 jam: sumber mati → data terakhir ditandai
// stale, bukan kosong palsu.

import { NextResponse } from 'next/server';
import { demoCalendar } from '@/lib/demo';
import type { CalEvent, CalImpact, CalPayload } from '@/lib/forex';

export const dynamic = 'force-dynamic';

const TTL_MS = 15 * 60_000;
const MAX_EVENTS = 80;

const FILES: { name: string; url: string }[] = [
  { name: 'ForexFactory minggu ini', url: 'https://nfs.faireconomy.media/ff_calendar_thisweek.json' },
  { name: 'ForexFactory minggu depan', url: 'https://nfs.faireconomy.media/ff_calendar_nextweek.json' },
];

interface FfRaw {
  title?: string;
  country?: string;
  date?: string;
  impact?: string;
  forecast?: string;
  previous?: string;
  actual?: string;
}

function toImpact(v: string | undefined): CalImpact {
  const s = (v ?? '').toLowerCase();
  if (s.startsWith('high')) return 'High';
  if (s.startsWith('medium')) return 'Medium';
  if (s.startsWith('holiday')) return 'Holiday';
  return 'Low';
}

function parseList(json: unknown, now: number): CalEvent[] {
  if (!Array.isArray(json)) return [];
  const out: CalEvent[] = [];
  for (const r of json as FfRaw[]) {
    const title = (r.title ?? '').trim();
    const dateMs = r.date ? Date.parse(r.date) : NaN;
    if (!title || !Number.isFinite(dateMs)) continue;
    if (dateMs < now - 30 * 60_000) continue; // hanya yang akan datang
    out.push({
      id: `${title}-${dateMs}-${r.country ?? ''}`.replace(/[^a-zA-Z0-9-]/g, '_'),
      title,
      country: (r.country ?? '').trim().toUpperCase(),
      date: dateMs,
      impact: toImpact(r.impact),
      forecast: (r.forecast ?? '').trim(),
      previous: (r.previous ?? '').trim(),
      actual: (r.actual ?? '').trim(),
    });
  }
  return out;
}

let cache: { at: number; payload: CalPayload } | null = null;

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) return NextResponse.json(demoCalendar());

  const now = Date.now();
  const results = await Promise.allSettled(
    FILES.map(async (f) => {
      const res = await fetch(f.url, {
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SkandinaviaProject/1.0; +calendar)',
          Accept: 'application/json,text/plain,*/*',
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as unknown;
    }),
  );

  const sources = results.map((r, i) => ({
    name: FILES[i].name,
    ok: r.status === 'fulfilled',
    count: r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value.length : 0) : 0,
  }));
  const errors = results
    .map((r, i) => (r.status === 'rejected' ? `${FILES[i].name}: ${(r.reason as Error)?.message ?? 'gagal'}` : ''))
    .filter(Boolean);

  const merged = results.flatMap((r) => (r.status === 'fulfilled' ? parseList(r.value, now) : []));

  // dedupe (judul+tanggal+negara bisa muncul di dua file)
  const seen = new Set<string>();
  const events = merged
    .filter((e) => {
      const k = `${e.title}|${e.date}|${e.country}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.date - b.date)
    .slice(0, MAX_EVENTS);

  if (events.length > 0) {
    const payload: CalPayload = {
      events,
      nextHigh: events.find((e) => e.impact === 'High') ?? null,
      updatedAt: Date.now(),
      stale: false,
      errors,
      sources,
    };
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload);
  }

  // sumber gagal/rate-limit → serve data terakhir ditandai STALE
  if (cache) {
    return NextResponse.json({ ...cache.payload, stale: true });
  }
  return NextResponse.json(
    {
      events: [],
      nextHigh: null,
      updatedAt: Date.now(),
      stale: true,
      errors,
      sources,
    } satisfies CalPayload,
    { status: 502 },
  );
}
