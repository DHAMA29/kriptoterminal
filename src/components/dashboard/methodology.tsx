'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { WEIGHTS, FACTOR_LABELS, type FactorId } from '@/lib/algorithm';
import type { Timeframe } from '@/lib/binance';
import { TF_LABEL } from '@/lib/format';

const TFS: Timeframe[] = ['15m', '1h', '4h', '1d'];

const FACTOR_SOURCES: Record<FactorId, string> = {
  momentum: 'Kandil Binance Futures (interval = timeframe aktif). Mengikuti arah.',
  taker: 'Binance futures/data/takerlongshortRatio. Mengikuti arah.',
  book: 'Binance fapi/v1/depth (±0,5% dari mid). Mengikuti arah.',
  funding: 'Binance premiumIndex + fundingRate 90×8 jam. Kontrarian (crowding).',
  oi: 'Binance futures/data/openInterestHist + kandil. Matriks kuadran klasik.',
  topLS: 'Binance futures/data/topLongShortPositionRatio. Kontrarian (crowding).',
  globalLS: 'Binance futures/data/globalLongShortAccountRatio. Kontrarian (crowding).',
  liq: 'Stream WebSocket Binance @forceOrder. Mengikuti arah tekanan.',
};

export function Methodology() {
  return (
    <Accordion
      type="multiple"
      defaultValue={[]}
      className="rounded border border-edge bg-panel px-4"
    >
      <AccordionItem value="prinsip" className="border-edge/60">
        <AccordionTrigger className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink hover:no-underline">
          Prinsip anti-bias
        </AccordionTrigger>
        <AccordionContent className="space-y-2 text-[12px] leading-relaxed text-ink-2">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b className="text-ink">Deterministik:</b> input yang sama selalu menghasilkan skor
              yang sama — tidak ada model gelap, tidak ada opini, tidak ada interpretasi berita.
            </li>
            <li>
              <b className="text-ink">Normalisasi statistik:</b> setiap faktor diposisikan
              terhadap riwayatnya sendiri (z-score) lalu dipadatkan lewat tanh ke rentang −1…+1, agar
              tidak ada faktor yang mendominasi hanya karena skalanya besar.
            </li>
            <li>
              <b className="text-ink">Tidak mengarang data:</b> faktor yang datanya belum cukup
              dikecualikan dan bobot dinormalisasi ulang — bukan dianggap netral.
            </li>
            <li>
              <b className="text-ink">Semua asumsi terbuka:</b> arah tiap faktor (mengikuti arah
              vs kontrarian) dan bobotnya tertulis di bawah; ubah angka angka bila perlu, rumus tetap
              sama.
            </li>
          </ul>
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="rumus" className="border-edge/60">
        <AccordionTrigger className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink hover:no-underline">
          Rumus skor &amp; kontribusi persen
        </AccordionTrigger>
        <AccordionContent className="space-y-3 text-[12px] leading-relaxed text-ink-2">
          <div className="space-y-2 font-mono text-[11px]">
            <p>
              z = (x − μ) / σ &nbsp;&nbsp;<span className="text-ink-4">{'// posisi nilai vs riwayat'}</span>
            </p>
            <p>
              s = tanh(z) &nbsp;&nbsp;<span className="text-ink-4">{'// padatkan ke −1…+1'}</span>
            </p>
            <p>
              Skor = Σ (w<sub>i</sub> × s<sub>i</sub>) × 100 &nbsp;&nbsp;
              <span className="text-ink-4">{'// −100 … +100'}</span>
            </p>
            <p>
              Kontribusi<sub>i</sub> = |w<sub>i</sub>×s<sub>i</sub>| / Σ|w<sub>j</sub>×s<sub>j</sub>| × 100%{' '}
              &nbsp;&nbsp;<span className="text-ink-4">{'// faktor penyumbang terbesar ditandai badge'}</span>
            </p>
          </div>
          <p>
            Label: ≥ +60 <i>Bullish Kuat</i>, +25…+60 <i>Bullish</i>, −25…+25 <i>Netral</i>, −60…−25{' '}
            <i>Bearish</i>, ≤ −60 <i>Bearish Kuat</i>.
          </p>
          <p>
            Interpretasi wajib diingat: <b className="text-ink">kontribusi besar ≠ penyebab</b>.
            Ini ukuran bobot statistik faktor terhadap skor saat ini, bukan bukti kausalitas.
          </p>
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="bobot" className="border-edge/60">
        <AccordionTrigger className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink hover:no-underline">
          Bobot per timeframe
        </AccordionTrigger>
        <AccordionContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-[11px]">
              <thead>
                <tr className="border-b border-edge text-[9px] uppercase tracking-[0.08em] text-ink-4">
                  <th className="py-1.5 pr-2 font-semibold">faktor</th>
                  {TFS.map((tf) => (
                    <th key={tf} className="py-1.5 pr-2 text-right font-semibold">
                      {tf}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {(Object.keys(FACTOR_LABELS) as FactorId[]).map((id) => (
                  <tr key={id} className="border-b border-edge/50 last:border-0">
                    <td className="py-1.5 pr-2 font-sans text-ink-2">{FACTOR_LABELS[id]}</td>
                    {TFS.map((tf) => (
                      <td key={tf} className="py-1.5 pr-2 text-right text-ink">
                        {WEIGHTS[tf][id] === 0 ? '—' : `${(WEIGHTS[tf][id] * 100).toFixed(0)}%`}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-2">
            Logikanya: order book &amp; aliran taker mendominasi di 15m (noise instan), funding &amp;
            struktur posisi (OI, top trader) makin dominan di 1 hari.
          </p>
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="faktor" className="border-edge/60">
        <AccordionTrigger className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink hover:no-underline">
          Kamus faktor &amp; sumber data
        </AccordionTrigger>
        <AccordionContent className="space-y-2 text-[12px] leading-relaxed text-ink-2">
          {(Object.keys(FACTOR_LABELS) as FactorId[]).map((id) => (
            <p key={id}>
              <b className="text-ink">{FACTOR_LABELS[id]}</b> — {FACTOR_SOURCES[id]}
            </p>
          ))}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="batasan" className="border-b-0 border-edge/60">
        <AccordionTrigger className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink hover:no-underline">
          Batasan &amp; disclaimer
        </AccordionTrigger>
        <AccordionContent className="space-y-1.5 text-[12px] leading-relaxed text-ink-2">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Riwayat liquidasi Binance tidak tersedia lewat REST publik, jadi agregasi liquidasi hanya
              mencakup sejak halaman dibuka (ditampilkan apa adanya, tanpa diisi data lain).
            </li>
            <li>
              Faktor kontrarian bekerja untuk <i>risiko squeeze</i> — bukan prediksi arah pasti; dalam
              tren kuat, crowding bisa bertahan lama.
            </li>
            <li>
              Data {TF_LABEL['15m']}-{TF_LABEL['1d']} tidak untuk eksekusi HFT; selalu konfirmasi dengan
              harga &amp; manajemen risiko sendiri.
            </li>
            <li>
              <b className="text-amber">Bukan nasihat keuangan.</b> Trading futures berleverage
              berisiko kehilangan modal. Gunakan sebagai satu masukan, bukan keputusan.
            </li>
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
