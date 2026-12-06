'use client';

// ============================================================
// HALAMAN /FOREX — EMAS (XAU/USD) · MAJOR PAIRS · KALENDER EKONOMI
// (FOREXFACTORY) · BERITA FOREX
// ------------------------------------------------------------
//   • XAU/USD: Yahoo tidak lagi menyediakan spot XAUUSD=X → proxy standar
//     COMEX Gold Futures (GC=F), DILABELI EKSPLISIT. Tidak ada karangan.
//   • Kalender: data asli ForexFactory (impact High/Medium/Low asli sumber,
//     diterjemahkan TINGGI/SEDANG/RENDAH) + hitung mundur acu berikutnya.
//   • Berita: RSS Investing.com Forex + Economic Indicators + Yahoo emas
//     + MarketWatch, tag deterministik GOLD/CRYPTO/USD/MACRO/UMUM.
//   • Waktu kalender ditampilkan WIB (Asia/Jakarta) — zona pengguna.
// ============================================================

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { NavBar } from '@/components/terminal/nav-bar';
import { StatusBar } from '@/components/terminal/status-bar';
import { PageSection, SectionNav } from '@/components/crypto/section';
import { StatusPill, UpdatedAt, Val } from '@/components/terminal/status';
import { Spark } from '@/components/terminal/spark';
import { useForexPage } from '@/hooks/use-forex-page';
import { isDemoActive } from '@/lib/demo';
import { useNow } from '@/lib/conn';
import { fmtNum, fmtRelTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalEvent, CalImpact, FxNewsTag, FxRow } from '@/lib/forex';

const SECTIONS = [
  { id: 'gold', label: 'XAU/USD' },
  { id: 'pairs', label: 'MAJOR PAIRS' },
  { id: 'calendar', label: 'KALENDER EKONOMI' },
  { id: 'news', label: 'BERITA' },
];

const IMPACT_LABEL: Record<CalImpact, string> = {
  High: 'TINGGI',
  Medium: 'SEDANG',
  Low: 'RENDAH',
  Holiday: 'LIBUR',
};

const IMPACT_CLASS: Record<CalImpact, string> = {
  High: 'border-down/70 text-down',
  Medium: 'border-amber/70 text-amber',
  Low: 'border-edge text-ink-4',
  Holiday: 'border-cyan/60 text-cyan',
};

const TAG_CLASS: Record<FxNewsTag, string> = {
  GOLD: 'border-amber/60 text-amber',
  USD: 'border-down/60 text-down',
  CRYPTO: 'border-up/60 text-up',
  MACRO: 'border-purple/60 text-purple',
  UMUM: 'border-edge text-ink-4',
};

// ---------- helper waktu WIB ----------
const dayKey = (ms: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(ms));

const dayLabel = (ms: number) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(new Date(ms))
    .toUpperCase();

const timeLabel = (ms: number) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));

function dur(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 60) return `${m} MENIT`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} JAM ${m % 60} MENIT`;
  return `${Math.floor(h / 24)} HARI ${h % 24} JAM`;
}

// ---------- baris kuotes (dipakai hero & tabel) ----------
function QuoteRow({ r, big }: { r: FxRow; big?: boolean }) {
  const up = r.changePct >= 0;
  return (
    <div className="flex min-w-0 items-center gap-3 px-3 py-2">
      <div className={cn('shrink-0', big ? 'w-44' : 'w-32')}>
        <p className={cn('font-mono tracking-[0.08em] text-ink', big ? 'text-[11px] font-bold' : 'text-[10px] font-semibold')}>
          {r.name}
        </p>
        <p className="font-mono text-[8px] tracking-[0.1em] text-ink-4">SUMBER {r.source}</p>
      </div>
      <p className={cn('tnum shrink-0 font-semibold', big ? 'w-40 text-[22px]' : 'w-24 text-[13px]', 'text-ink')}>
        <Val v={r.last} fmt={(v) => fmtNum(v, v < 20 ? 4 : 2)} />
      </p>
      <p className={cn('tnum w-16 shrink-0 text-[11px] font-semibold', up ? 'text-up' : 'text-down')}>
        {up ? '▲ +' : '▼ '}
        {fmtNum(r.changePct, 2)}%
      </p>
      <div className={cn('min-w-0 flex-1', big ? 'hidden xl:block' : 'hidden md:block')}>
        <Spark values={r.spark} color={up ? '#2ebd85' : '#f6465d'} width={220} height={26} />
      </div>
    </div>
  );
}

export default function ForexPage() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemo(isDemoActive()), 0);
    return () => clearTimeout(t);
  }, []);

  const t = useForexPage(demo);
  const now = useNow(1000) || Date.now();

  const rows = t.fx.data?.rows ?? [];
  const gold = rows.find((r) => r.key === 'xauusd') ?? null;
  const dxy = rows.find((r) => r.key === 'dxy') ?? null;
  const majors = rows.filter((r) => !['xauusd', 'dxy'].includes(r.key));

  const events = t.cal.data?.events ?? [];
  const nextHigh = t.cal.data?.nextHigh ?? null;
  const newsItems = t.news.data?.items ?? [];

  // kelompokkan per hari (WIB)
  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of events) {
      const k = dayKey(e.date);
      const list = map.get(k) ?? [];
      list.push(e);
      map.set(k, list);
    }
    return [...map.entries()].map(([k, list]) => ({
      key: k,
      label: dayLabel(list[0].date),
      events: list,
    }));
  }, [events]);

  const sourceOk = [t.fx, t.news, t.cal].filter((s) => s.status === 'live').length;
  const fetchedAt = Math.max(t.fx.at, t.news.at, t.cal.at, 0);

  const [clock, setClock] = useState<string | null>(null);
  useEffect(() => {
    const iv = setInterval(() => setClock(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date())), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar sticky demo={demo} />

      <SectionNav links={SECTIONS} />

      {/* header halaman */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-edge bg-panel-2 px-3 py-2">
        <div className="flex items-baseline gap-3">
          <h1 className="font-mono text-[14px] font-bold tracking-tight text-ink">
            FOREX & <span className="text-amber">EMAS</span>
          </h1>
          <span className="font-mono text-[10px] tracking-[0.1em] text-ink-3">
            XAU/USD · MAJOR PAIRS · FOREXFACTORY · RSS
          </span>
        </div>
        <div className="flex items-baseline gap-4 font-mono text-[9px] tracking-[0.08em] text-ink-4">
          <span>
            SUMBER LIVE <span className="text-up">{sourceOk}/3</span>
          </span>
          <span suppressHydrationWarning>{clock ? `${clock} WIB` : '--:--:-- WIB'}</span>
        </div>
      </div>

      <main className="flex-1">
        {/* 1 · EMAS */}
        <PageSection
          id="gold"
          title="1 · EMAS — XAU/USD (FOKUS UTAMA)"
          tone="amber"
          right={
            <span className="font-mono text-[9px] text-ink-4">
              PROXY COMEX GC=F — SPOT XAUUSD=X TIDAK LAGI ADA DI YAHOO, DILABELI APA ADANYA
            </span>
          }
        >
          <div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">INTRADAY 5M · PERUBAHAN VS PENUTUPAN SEBELUMNYA</span>
              <span className="ml-auto flex items-center gap-3">
                <StatusPill status={t.fx.status} />
                <UpdatedAt at={t.fx.at} status={t.fx.status} />
              </span>
            </div>

            {!gold ? (
              <p className="px-3 py-4 font-mono text-[10px] tracking-[0.08em] text-ink-4">
                {t.fx.status === 'connecting'
                  ? 'MENGHITUNG… (MENGAMBIL KUOTES YAHOO)'
                  : 'DATA KUOTES TIDAK TERSEDIA — YAHOO GAGAL / RATE-LIMIT. COBA MUAT ULANG.'}
              </p>
            ) : (
              <div className="grid gap-px bg-edge lg:grid-cols-[1fr_360px]">
                <div className="min-w-0 bg-panel">
                  <QuoteRow r={gold} big />
                  <div className="border-t border-edge px-3 py-2">
                    <p className="font-mono text-[9px] leading-relaxed text-ink-4">
                      EMAS & CRYPTO: emas, BTC, dan aset anti-inflasi lain sering bergerak searah saat ketidakpastian
                      tinggi atau saat dolar melemah. Lonjakan emas yang ditopang kekhawatiran inflasi/geopolitik
                      biasanya menjadi latar bullish untuk BTC; emas turun karena yield naik biasanya menekan BTC.
                    </p>
                  </div>
                </div>
                <div className="min-w-0 bg-panel px-3 py-2.5">
                  <h3 className="sec-head sec-head-cyan mb-1">KONTEKS DOLAR (ANTI-PENDANAAN)</h3>
                  {dxy ? (
                    <QuoteRow r={dxy} />
                  ) : (
                    <p className="font-mono text-[10px] text-ink-4">DXY — DATA UNAVAILABLE</p>
                  )}
                  <p className="mt-1 font-mono text-[9px] leading-relaxed text-ink-4">
                    PANDUAN: <span className="text-up">DXY turun</span> = dolar lemah → biasanya emas & BTC naik.{' '}
                    <span className="text-down">DXY naik</span> = dolar kuat → tekanan pada emas & crypto. Gunakan
                    sebagai KONTEKS arah, bukan sinyal entry.
                  </p>
                </div>
              </div>
            )}
          </div>
        </PageSection>

        {/* 2 · MAJOR PAIRS */}
        <PageSection
          id="pairs"
          title="2 · MAJOR PAIRS — PASAR VALUTA ASING"
          tone="cyan"
          right={<span className="font-mono text-[9px] text-ink-4">7 PASANGAN UTAMA · YAHOO INTRADAY 5M</span>}
        >
          <div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">SPARKLINE = GERAKAN INTRADAY HARI INI</span>
              <span className="ml-auto flex items-center gap-3">
                <UpdatedAt at={t.fx.at} status={t.fx.status} />
              </span>
            </div>
            {majors.length === 0 ? (
              <p className="px-3 py-4 font-mono text-[10px] tracking-[0.08em] text-ink-4">
                {t.fx.status === 'connecting' ? 'MENGHITUNG…' : 'DATA UNAVAILABLE — SUMBER YAHOO GAGAL'}
              </p>
            ) : (
              <div className="divide-y divide-edge">
                {majors.map((r) => (
                  <QuoteRow key={r.key} r={r} />
                ))}
              </div>
            )}
          </div>
        </PageSection>

        {/* 3 · KALENDER EKONOMI */}
        <PageSection
          id="calendar"
          title="3 · KALENDER EKONOMI — FOREXFACTORY (AKAN DATANG)"
          tone="red"
          right={
            <a
              href="https://www.forexfactory.com/calendar"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 font-mono text-[9px] tracking-[0.08em] text-amber hover:text-ink"
            >
              BUKA FOREXFACTORY ↗ <ExternalLink size={10} />
            </a>
          }
        >
          <div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">
                DAMPAK ASLI DARI FOREXFACTORY · WAKTU DITAMPILKAN WIB (ASIA/JAKARTA) · CACHE 15 MENIT
              </span>
              <span className="ml-auto flex items-center gap-3">
                <StatusPill status={t.cal.status} />
                <UpdatedAt at={t.cal.at} status={t.cal.status} />
              </span>
            </div>

            {/* acu berdampak tinggi berikutnya + hitung mundur */}
            {nextHigh && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-down/10 px-3 py-2">
                <span className="border border-down/70 px-1.5 py-px font-mono text-[8px] tracking-[0.14em] text-down">
                  ACU TINGGI BERIKUTNYA
                </span>
                <span className="font-mono text-[11px] font-semibold text-ink">
                  {nextHigh.title} <span className="text-ink-4">({nextHigh.country})</span>
                </span>
                <span className="font-mono text-[10px] text-ink-3">
                  {timeLabel(nextHigh.date)} WIB · {dayLabel(nextHigh.date)}
                </span>
                <span className="tnum font-mono text-[10px] font-semibold text-amber">
                  DALAM {dur(nextHigh.date - now)}
                </span>
                {nextHigh.forecast && (
                  <span className="tnum font-mono text-[9px] text-ink-4">
                    FORECAST {nextHigh.forecast} · SEBELUMNYA {nextHigh.previous || '—'}
                  </span>
                )}
              </div>
            )}

            {events.length === 0 ? (
              <p className="px-3 py-4 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-ink-4">
                {t.cal.status === 'connecting'
                  ? 'MENGHITUNG… (MENGAMBIL KALENDER FOREXFACTORY)'
                  : 'KALENDER TIDAK TERSEDIA — SUMBER FOREXFACTORY RATE-LIMIT / OFFLINE. Server kami hanya mengambil maksimal sekali per 15 menit; coba muat ulang nanti. Data terakhir (bila ada) tetap ditandai TERAKHIR.'}
              </p>
            ) : (
              <div>
                {byDay.map((d) => (
                  <div key={d.key}>
                    <div className="border-b border-edge bg-panel-2/60 px-3 py-1 font-mono text-[9px] font-semibold tracking-[0.14em] text-ink-3">
                      {d.label} (WIB)
                    </div>
                    <div className="divide-y divide-edge">
                      {d.events.map((e) => (
                        <div key={e.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5">
                          <span className="tnum w-14 shrink-0 font-mono text-[10px] text-ink-2">
                            {timeLabel(e.date)}
                          </span>
                          <span className={cn('w-16 shrink-0 border px-1 py-px text-center font-mono text-[8px] font-bold tracking-[0.1em]', IMPACT_CLASS[e.impact])}>
                            {IMPACT_LABEL[e.impact]}
                          </span>
                          <span className="w-12 shrink-0 font-mono text-[9px] font-semibold text-cyan">{e.country}</span>
                          <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ink">{e.title}</span>
                          <span className="tnum shrink-0 font-mono text-[9px] text-ink-3">
                            {e.actual ? (
                              <span className={e.impact === 'High' ? 'text-amber' : 'text-ink-2'}>AKTUAL {e.actual}</span>
                            ) : e.forecast ? (
                              <>FORECAST {e.forecast} · SEBELUMNYA {e.previous || '—'}</>
                            ) : (
                              (e.previous ? `SEBELUMNYA ${e.previous}` : '—')
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="border-t border-edge bg-panel-2 px-3 py-1.5 font-mono text-[9px] leading-relaxed text-ink-3">
                  MEMBACA DAMPAK: <span className="text-down">TINGGI</span> = secara historis menggerakkan dolar/emas
                  signifikan dalam hitungan menit (CPI, NFP, FOMC, GDP, PCE) → volatilitas crypto juga naik.{' '}
                  <span className="text-amber">SEDANG</span> = efek moderat/jangka pendek. RENDAH = umumnya hanya
                  noise. Sumber data: ForexFactory (impact asli sumber), waktu dikonversi ke WIB.
                </p>
              </div>
            )}
          </div>
        </PageSection>

        {/* 4 · BERITA */}
        <PageSection
          id="news"
          title="4 · BERITA FOREX & MAKRO"
          tone="green"
          right={<span className="font-mono text-[9px] text-ink-4">INVESTING.COM FOREX · ECONOMIC INDICATORS · YAHOO EMAS · MARKETWATCH</span>}
        >
          <div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel-2 px-3 py-1.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-4">
                TAG DETERMINISTIK DARI KATA KUNCI: GOLD / CRYPTO / USD / MACRO / UMUM
              </span>
              <span className="ml-auto flex items-center gap-3">
                <StatusPill status={t.news.status} />
                <UpdatedAt at={t.news.at} status={t.news.status} />
              </span>
            </div>
            {newsItems.length === 0 ? (
              <p className="px-3 py-4 font-mono text-[10px] tracking-[0.08em] text-ink-4">
                {t.news.status === 'connecting' ? 'MENGHITUNG…' : 'BERITA TIDAK TERSEDIA — SEMUA FEED RSS GAGAL / RATE-LIMIT'}
              </p>
            ) : (
              <div className="divide-y divide-edge">
                {newsItems.map((n) => (
                  <a
                    key={n.id}
                    href={n.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-1.5 transition-colors hover:bg-panel-2"
                  >
                    <span className={cn('w-16 shrink-0 border px-1 py-px text-center font-mono text-[8px] font-bold tracking-[0.1em]', TAG_CLASS[n.tag])}>
                      {n.tag}
                    </span>
                    <span className="w-40 shrink-0 truncate font-mono text-[8px] tracking-[0.08em] text-ink-4">
                      {n.source.toUpperCase()}
                    </span>
                    <span suppressHydrationWarning className="w-16 shrink-0 font-mono text-[8px] text-ink-4">
                      {fmtRelTime(n.publishedAt)}
                    </span>
                    <span className="min-w-0 flex-1 font-mono text-[10px] text-ink">{n.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </PageSection>
      </main>

      <StatusBar demo={demo} sourceOk={sourceOk} sourceTotal={3} fetchedAt={fetchedAt} />
    </div>
  );
}
