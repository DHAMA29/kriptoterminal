import Link from 'next/link';

// MODUL ROADMAP — placeholder terminal untuk modul yang belum diaktifkan
// (Markets/Crypto/Portfolio/Research/Backtest/Analytics/Settings).
// Semua render statis; tidak ada data palsu.

const META: Record<string, { title: string; desc: string }> = {
  markets: {
    title: 'MARKETS',
    desc: 'Papan pasar lengkap: semua pasangan futures, heatmap performa, volume ranking, dan pembanding lintas bursa.',
  },
  crypto: {
    title: 'CRYPTO',
    desc: 'Kartu instrumen per aset: profil coin, metrik on-chain, jadwal unlock token, dan aliran dana ETF spot.',
  },
  portfolio: {
    title: 'PORTFOLIO',
    desc: 'Pelacak posisi & PnL pribadi. Dibuat read-only via CSV export exchange — tanpa koneksi API key.',
  },
  research: {
    title: 'RESEARCH',
    desc: 'Laporan riset kuantitatif: korelasi makro (DXY, DXY vs BTC), perbandingan siklus, dan dataset historis terunduh.',
  },
  backtest: {
    title: 'BACKTEST',
    desc: 'Uji strategi berbasis sinyal terminal terhadap data kandil historis, dengan metrik win-rate & drawdown.',
  },
  analytics: {
    title: 'ANALYTICS',
    desc: 'Statistik lanjutan: volatilitas terrealisasi vs implisit, term structure funding, dan distribusi return per jam.',
  },
  settings: {
    title: 'SETTINGS',
    desc: 'Preferensi terminal: simbol default, tema kepadatan data, interval polling, dan pengaturan alert visual.',
  },
};

export function generateStaticParams() {
  return Object.keys(META).map((slug) => ({ slug }));
}

export default async function ModulPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = META[slug] ?? { title: slug.toUpperCase(), desc: 'Modul dalam roadmap.' };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex h-9 items-stretch border-b border-edge bg-panel-2">
        <Link
          href="/"
          className="flex items-center border-r border-edge px-3 font-mono text-[13px] font-bold tracking-tight text-amber"
        >
          KRIPTO<span className="text-ink">TERMINAL</span>
        </Link>
        <span className="flex items-center px-3 font-mono text-[10px] tracking-[0.14em] text-ink-3">
          {meta.title}
        </span>
      </div>

      <main className="flex flex-1 items-center justify-center px-6">
        <div className="w-full max-w-xl border border-edge bg-panel">
          <header className="border-b border-edge bg-panel-2 px-3 py-2">
            <h1 className="sec-head sec-head-purple">{meta.title} — TAHAP BERIKUTNYA</h1>
          </header>
          <div className="px-4 py-4">
            <p className="text-[12px] leading-relaxed text-ink-2">{meta.desc}</p>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-3">
              Modul ini sengaja belum diaktifkan agar fokus tetap pada data yang sudah berjalan:
              dashboard multi-panel, scanner derivatif, dan news wire. Rencana pengembangan berikutnya
              diambil langsung dari prioritas pemakaian — bukan fitur kosong.
            </p>
            <div className="mt-4 flex gap-2">
              <Link
                href="/"
                className="border border-amber bg-amber px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-background hover:bg-amber/90"
              >
                ← KEMBALI KE DASH
              </Link>
              <Link
                href="/scanner"
                className="border border-edge px-3 py-1.5 font-mono text-[10px] tracking-[0.1em] text-ink-2 hover:border-amber hover:text-amber"
              >
                BUKA SCANNER
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-edge px-3 py-1.5 font-mono text-[9px] tracking-[0.06em] text-ink-4">
        SKANDINAVIA PROJECT · MODUL ROADMAP · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
