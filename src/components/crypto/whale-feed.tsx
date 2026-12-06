'use client';

// SEKSI 6 — WHALE & WALLET TRACKING (on-chain publik):
//   BTC: mempool blockstream.info (belum konfirmasi) — nilai tx saja,
//        tanpa alamat → deteksi exchange TIDAK TERSEDIA utk BTC (jujur).
//   ETH: Blockscout v2 + public tags → alamat asal/tujuan & label exchange.
//   Badge WAJIB perilaku: SUSPICIOUS (skor≥60), SELL/BUY RISK (in/out
//   exchange), LARGE TRANSFER (≥$5jt), TRANSFER (≥$1jt radar).
//   Skor = anomali z-score ×40 + burst ×25 + konsentrasi HHI ×20 + exchange ×30.

import { cn } from '@/lib/utils';
import { fmtNum, fmtUsd } from '@/lib/format';
import { fmtClockWib, fmtRelTime } from '@/lib/format';
import { StatusPill, UpdatedAt, UnavailableNote } from '@/components/terminal/status';
import type { useCryptoPage } from '@/hooks/use-crypto-page';
import type { WhaleKind } from '@/lib/whale';

type CryptoPage = ReturnType<typeof useCryptoPage>;

const KIND_LABEL: Record<WhaleKind, string> = {
  SUSPICIOUS: 'SUSPICIOUS ACTIVITY',
  SELL_RISK: 'WHALE SELL RISK',
  BUY_RISK: 'WHALE BUY RISK',
  LARGE_TRANSFER: 'LARGE TRANSFER',
  TRANSFER: 'TRANSFER BESAR',
};

function KindBadge({ kind }: { kind: WhaleKind }) {
  const cls =
    kind === 'SUSPICIOUS'
      ? 'border-down/70 text-down bg-down/10'
      : kind === 'SELL_RISK'
        ? 'border-down/40 text-down'
        : kind === 'BUY_RISK'
          ? 'border-up/40 text-up'
          : kind === 'LARGE_TRANSFER'
            ? 'border-amber/60 text-amber'
            : 'border-edge-2 text-ink-3';
  return <span className={cn('border px-1 py-px font-mono text-[8px] font-semibold tracking-[0.08em]', cls)}>{KIND_LABEL[kind]}</span>;
}

function shortHash(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-6)}` : id;
}

export function WhaleFeed({ t }: { t: CryptoPage }) {
  const w = t.whale.data;

  return (
    <div>
      {/* ringkasan */}
      <div className="grid grid-cols-2 divide-edge border-b border-edge bg-panel-2 md:grid-cols-5 md:divide-x">
        <Cell label="BTC (MEMPOOL)" value={w && w.stats.btcCount > 0 ? `${w.stats.btcCount} TX · ${fmtUsd(w.stats.btcUsd, 1)}` : w ? 'TIDAK ADA TX ≥ $1 JT' : '—'} />
        <Cell label="ETH (BLOCKSCOUT)" value={w && w.stats.ethCount > 0 ? `${w.stats.ethCount} TX · ${fmtUsd(w.stats.ethUsd, 1)}` : w ? 'TIDAK ADA TX ≥ $1 JT' : '—'} />
        <Cell label="JENDELA" value={w ? `${w.windowMin} MENIT TERAKHIR` : '—'} />
        <Cell
          label="KONSENTRASI (HHI TOP-10)"
          value={w ? fmtNum(w.stats.hhi, 3) : '—'}
          tone={w && w.stats.hhi >= 0.25 ? 'text-amber' : 'text-ink'}
        />
        <Cell
          label="GEOLOMBANG (BURST)"
          value={w ? (w.stats.burst ? 'TERDETEKSI — ≥3 TX BESAR/5 MNT' : 'TIDAK TERDETEKSI') : '—'}
          tone={w && w.stats.burst ? 'text-amber' : 'text-ink'}
          right={<span className="flex items-center gap-2"><StatusPill status={t.whale.status} /><UpdatedAt at={t.whale.at} status={t.whale.status} /></span>}
        />
      </div>

      {/* tabel */}
      {t.whale.status === 'error' ? (
        <div className="px-3 py-4">
          <UnavailableNote>
            SUMBER ON-CHAIN GAGAL ({t.whale.error ?? 'TIDAK DIKETAHUI'}) — TIDAK ADA DAFTAR PALSU DITAMPILKAN. Coba refresh; bila
            jaringan memblokir blockstream/Blockscout, modul ini tetap menampilkan status kesalahan.
          </UnavailableNote>
        </div>
      ) : w && w.txs.length > 0 ? (
        <div className="max-h-[420px] overflow-auto custom-scroll">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10 bg-panel-2">
              <tr className="font-mono text-[8px] tracking-[0.12em] text-ink-4">
                <th className="px-3 py-1.5 text-left">WAKTU</th>
                <th className="px-2 py-1.5 text-left">RANTAI</th>
                <th className="px-2 py-1.5 text-right">NILAI</th>
                <th className="px-2 py-1.5 text-left">TX</th>
                <th className="hidden px-2 py-1.5 text-left sm:table-cell">ALAMAT / EXCHANGE</th>
                <th className="px-2 py-1.5 text-left">JENIS</th>
                <th className="px-2 py-1.5 text-right">SKOR &amp; POLA</th>
              </tr>
            </thead>
            <tbody>
              {w.txs.map((x) => {
                const href = x.chain === 'BTC' ? `https://mempool.space/tx/${x.id}` : `https://etherscan.io/tx/${x.id}`;
                return (
                  <tr key={x.id} className={cn('border-b border-edge/50 text-[10px] leading-5 hover:bg-panel-2', x.kind === 'SUSPICIOUS' && 'bg-down/5')}>
                    <td className="tnum px-3 text-ink-4">
                      {fmtClockWib(x.ts)}
                      <span className="ml-1 text-ink-4">{fmtRelTime(x.ts)}</span>
                    </td>
                    <td className="px-2 font-mono font-semibold text-ink-2">{x.chain}</td>
                    <td className={cn('tnum px-2 text-right font-semibold', x.usd >= 5e6 ? 'text-amber' : 'text-ink')}>{fmtUsd(x.usd, 2)}</td>
                    <td className="px-2">
                      <a href={href} target="_blank" rel="noopener noreferrer" className="tnum text-cyan hover:underline">
                        {shortHash(x.id)}
                      </a>
                      {x.z !== null && Math.abs(x.z) > 1.5 && <span className="ml-1 font-mono text-[8px] text-amber">z{x.z > 0 ? '+' : ''}{fmtNum(x.z, 1)}</span>}
                    </td>
                    <td className="hidden px-2 sm:table-cell">
                      {x.fromExchange ? (
                        <span className="font-mono text-[9px] text-down">DARI: {x.fromExchange}</span>
                      ) : x.toExchange ? (
                        <span className="font-mono text-[9px] text-down">KE: {x.toExchange}</span>
                      ) : x.to ? (
                        <span className="tnum font-mono text-[9px] text-ink-4">{x.to.slice(0, 10)}… (tanpa label publik)</span>
                      ) : (
                        <span className="font-mono text-[9px] text-ink-4">— (endpoint BTC tanpa alamat)</span>
                      )}
                    </td>
                    <td className="px-2"><KindBadge kind={x.kind} /></td>
                    <td className="tnum px-2 text-right">
                      <span className={cn('font-semibold', x.score >= 60 ? 'text-down' : x.score >= 30 ? 'text-amber' : 'text-ink-3')}>{x.score}</span>
                      {x.flags.length > 0 && <span className="ml-1 font-mono text-[8px] text-ink-4">{x.flags.join(' · ')}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-3 py-4">
          <UnavailableNote>
            {t.whale.status === 'connecting'
              ? 'MENGHUBUNGKAN KE MEMPOOL BTC & BLOCKSCOUT ETH…'
              : 'TIDAK ADA TRANSFER ≥ $1 JT DI JENDELA 60 MENIT — ini kondisi nyata "tidak ada whale", bukan kegagalan sumber.'}
          </UnavailableNote>
        </div>
      )}

      <div className="space-y-1 border-t border-edge px-3 py-2">
        <UnavailableNote>
          DETEKSI EXCHANGE UNTUK BTC TIDAK TERSEDIA via API publik gratis (endpoint mempool tidak menyertakan alamat) — baris BTC hanya
          dinilai pola nilai/z-score/burst, badge SELL/BUY RISK hanya untuk ETH yang alamatnya ber-tag publik di Blockscout.
        </UnavailableNote>
        <UnavailableNote>
          IDENTITAS WALLET HISTORIS &amp; RIWAYAT WALLET membutuhkan layanan tagging berbayar (Whale Alert/Arkham — API key). Status
          transparan: TIDAK DIHITUNG, bukan dihilangkan diam-diam. Skor = 40·|tanh(z)| + 25·burst + 20·HHI + 30·exchange; ≥60 = SUSPICIOUS.
        </UnavailableNote>
      </div>
    </div>
  );
}

function Cell({ label, value, tone = 'text-ink', right }: { label: string; value: string; tone?: string; right?: React.ReactNode }) {
  return (
    <div className="min-w-0 px-3 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[9px] tracking-[0.1em] text-ink-3">{label}</span>
        {right}
      </div>
      <div className={cn('tnum truncate text-[12px] font-semibold', tone)}>{value}</div>
    </div>
  );
}
