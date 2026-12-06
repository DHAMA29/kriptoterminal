// ============================================================
// PETA LIKUIDASI — ESTIMASI MATEMATIS (BUKAN DATA POSISI AKTUAL)
// ------------------------------------------------------------
// Binance/Coinglass tidak menyediakan peta likuidasi via API publik gratis
// (Coinglass perlu API key). Yang bisa dihitung secara jujur adalah ESTIMASI
// dari data nyata + model deterministik yang DIUNGKAPKAN PENUH:
//
//   1. Distribusi posisi dibangun dari VOLUME PERKANDIL nyata (volume profile):
//      kandil dengan volume besar = lebih banyak posisi dibuka di harga itu.
//      Harga masuk (entry) ≈ typical price = (H+L+C)/3.
//   2. Tier leverage TETAP dan terdokumentasi (tidak di-curve-fit):
//      10× → 40%, 25× → 30%, 50× → 20%, 100× → 10% dari notional.
//      (Distribusi leverage agregat riil tidak tersedia gratis — angka ini
//      adalah asumsi tetap yang sama untuk semua simbol & waktu, sehingga
//      TIDAK memihak arah mana pun dan konsisten bisa direplikasi.)
//   3. Harga likuidasi long ≈ entry × (1 − (1−MMR)/L), short ≈ entry ×
//      (1 + (1−MMR)/L), MMR (maintenance margin) = 0,5% tetap.
//   4. Notional per bucket harga diagregasi log-berjangka 0,5% (bucket
//      berukuran % sama, tidak bias ke harga besar/kecil).
//   5. sharePct = kontribusi bucket terhadap total notional berisiko.
//      Bucket dengan PERSENTASE TERBESAR ditandai eksplisit.
//
// Anti-bias: tidak ada parameter yang dicocokkan ke hasil; semua konstanta
// tetap, publik, dan identik untuk semua simbol/waktu. Data kurang → null
// (bukan angka karangan).
// ============================================================

import type { Candle } from './binance';

/** Tier leverage tetap: [leverage, porsi notional]. Jumlah porsi = 1. */
export const LEVERAGE_TIERS: [number, number][] = [
  [10, 0.4],
  [25, 0.3],
  [50, 0.2],
  [100, 0.1],
];

export const MMR = 0.005; // maintenance margin 0,5% (tetap)
export const BUCKET_PCT = 0.005; // lebar bucket 0,5% (log)

export interface HeatBucket {
  price: number; // pusat bucket
  longUsd: number; // estimasi notional long yang cair di level ini
  shortUsd: number; // estimasi notional short yang cair di level ini
  totalUsd: number;
  sharePct: number; // % dari total notional berisiko
  distPct: number; // jarak dari harga sekarang (%)
  largest: boolean; // bucket dengan persentase terbesar
}

export interface HeatmapResult {
  buckets: HeatBucket[]; // urut harga naik
  largest: HeatBucket | null;
  maxSharePct: number;
  longTotalUsd: number;
  shortTotalUsd: number;
  totalUsd: number;
  bars: number; // jumlah kandil (posisi) yang dipakai
  volUsd: number; // total notional perdagangan jendela (Σ vol × close)
  oiUsd: number | null; // OI aktif simbol (basis skala USD); null = tak tersedia
  scaled: boolean; // true bila USD dipakai dari OI; false = hanya porsi (%)
  nearestLong: HeatBucket | null; // zona long terdekat DI BAWAH harga
  nearestShort: HeatBucket | null; // zona short terdekat DI ATAS harga
}

function bucketIndex(price: number): number {
  return Math.round(Math.log(price) / Math.log(1 + BUCKET_PCT));
}

function bucketCenter(idx: number): number {
  return Math.exp(idx * Math.log(1 + BUCKET_PCT));
}

/**
 * Estimasi peta likuidasi dari kandil nyata + OI aktif.
 * @param candles kandil berurutan (lama → baru); hanya `windowBars` terakhir dipakai
 * @param price harga sekarang (mark/last) — wajib finite & > 0
 * @param windowBars jendela waktu (filter 1J/4J/12J/24J/48J) — dipilih pengguna
 * @param oiUsd OI notional aktif simbol (dari Binance) — basis skala USD;
 *              null → hasil tetap PORSI (share %), USD tidak diklaim
 */
export function estimateLiqHeatmap(
  candles: Candle[],
  price: number | null,
  windowBars: number,
  oiUsd: number | null,
): HeatmapResult | null {
  if (price === null || price <= 0 || !Number.isFinite(price)) return null;
  const win = candles.slice(-Math.max(1, Math.min(windowBars, candles.length)));
  if (win.length < 3) return null;

  let volTotal = 0;
  for (const c of win) volTotal += c.volume;
  if (!(volTotal > 0)) return null;

  // skala notional: setiap sisi (long/short) diasumsikan OI/2 — konstanta
  // tetap terdokumentasi; tanpa OI, notional tetap porsi (1.0 = 100%).
  const scaled = oiUsd !== null && oiUsd > 0 && Number.isFinite(oiUsd);
  const sideBase = scaled ? (oiUsd as number) / 2 : 1;

  let volUsdTraded = 0;
  for (const c of win) volUsdTraded += c.volume * c.close;

  const acc = new Map<number, { long: number; short: number }>();
  let longTotal = 0;
  let shortTotal = 0;

  for (const c of win) {
    const w = c.volume / volTotal; // porsi posisi dari kandil ini (total = 1)
    if (!(w > 0)) continue;
    const entry = (c.high + c.low + c.close) / 3;
    if (!(entry > 0)) continue;
    for (const [L, share] of LEVERAGE_TIERS) {
      const notional = w * share * sideBase;
      const drop = (1 - MMR) / L;
      const liqLong = entry * (1 - drop);
      const liqShort = entry * (1 + drop);
      if (!(liqLong > 0) || !(liqShort > 0)) continue;
      const iL = bucketIndex(liqLong);
      const iS = bucketIndex(liqShort);
      const a = acc.get(iL) ?? { long: 0, short: 0 };
      a.long += notional;
      acc.set(iL, a);
      const b = acc.get(iS) ?? { long: 0, short: 0 };
      b.short += notional;
      acc.set(iS, b);
      longTotal += notional;
      shortTotal += notional;
    }
  }

  if (acc.size === 0) return null;
  const grand = longTotal + shortTotal;
  if (!(grand > 0)) return null;

  // cari bucket dgn total terbesar dulu (dua pass agar `largest` eksak)
  let maxIdx = -1;
  let maxTotal = 0;
  for (const [idx, v] of acc) {
    const t = v.long + v.short;
    if (t > maxTotal) {
      maxTotal = t;
      maxIdx = idx;
    }
  }

  let nearestLong: HeatBucket | null = null;
  let nearestShort: HeatBucket | null = null;

  const buckets: HeatBucket[] = [...acc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([idx, v]) => {
      const priceB = bucketCenter(idx);
      const total = v.long + v.short;
      const bk: HeatBucket = {
        price: priceB,
        longUsd: v.long,
        shortUsd: v.short,
        totalUsd: total,
        sharePct: (total / grand) * 100,
        distPct: (priceB / price - 1) * 100,
        largest: idx === maxIdx,
      };
      if (priceB < price && (nearestLong === null || priceB > nearestLong.price)) nearestLong = bk;
      if (priceB > price && (nearestShort === null || priceB < nearestShort.price)) nearestShort = bk;
      return bk;
    });

  return {
    buckets,
    largest: buckets.find((b) => b.largest) ?? null,
    maxSharePct: grand > 0 ? (maxTotal / grand) * 100 : 0,
    longTotalUsd: longTotal,
    shortTotalUsd: shortTotal,
    totalUsd: grand,
    bars: win.length,
    volUsd: volUsdTraded,
    oiUsd: scaled ? (oiUsd as number) : null,
    scaled,
    nearestLong,
    nearestShort,
  };
}

/** Jendela waktu (kandil 15m) untuk filter heatmap. */
export const HEAT_WINDOWS: { key: string; label: string; bars: number }[] = [
  { key: '1h', label: '1 JAM', bars: 4 },
  { key: '4h', label: '4 JAM', bars: 16 },
  { key: '12h', label: '12 JAM', bars: 48 },
  { key: '24h', label: '24 JAM', bars: 96 },
  { key: '48h', label: '48 JAM', bars: 192 },
];
