// ============================================================
// INTI ALGORITMA — Skor komposit derivatif (deterministik)
// ------------------------------------------------------------
// Prinsip anti-bias:
//   1. Rumus TETAP (tidak ada curve-fitting / machine learning tersembunyi).
//   2. Jendela data TETAP dan diungkapkan di bagian Metodologi.
//   3. Semua faktor dinormalisasi ke rentang -1..+1 memakai z-score
//      yang "dipadatkan" lewat tanh (mencegah satu faktor mendominasi).
//   4. Faktor yang datanya belum cukup DIKECUALIKAN dan bobot
//      dinormalisasi ulang — bukan diasumsikan netral (menghindari bias).
//   5. Input yang sama + waktu yang sama => output yang sama (deterministik).
// ============================================================

import type { Candle, DepthSummary, FundingPoint, OiPoint, RatioPoint, Timeframe } from './binance';

export type FactorId =
  | 'momentum'
  | 'taker'
  | 'book'
  | 'funding'
  | 'oi'
  | 'topLS'
  | 'globalLS'
  | 'liq';

export const FACTOR_IDS: FactorId[] = [
  'momentum',
  'taker',
  'book',
  'funding',
  'oi',
  'topLS',
  'globalLS',
  'liq',
];

export const FACTOR_LABELS: Record<FactorId, string> = {
  momentum: 'Momentum Harga',
  taker: 'Aliran Taker (Beli/Jual)',
  book: 'Ketimpangan Order Book',
  funding: 'Funding Rate (Crowding)',
  oi: 'Matriks OI × Harga',
  topLS: 'Rasio Top Trader L/S',
  globalLS: 'Rasio Akun Global L/S',
  liq: 'Tekanan Liquidasi',
};

// Bobot per timeframe — jumlah masing-masing = 1.00.
// Logika: order book & aliran taker dominan di TF pendek (15m),
// funding & posisi agregat makin penting di TF panjang (1d).
export const WEIGHTS: Record<Timeframe, Record<FactorId, number>> = {
  '15m': { momentum: 0.16, taker: 0.16, book: 0.18, funding: 0.06, oi: 0.16, topLS: 0.08, globalLS: 0.06, liq: 0.14 },
  '1h': { momentum: 0.18, taker: 0.18, book: 0.12, funding: 0.1, oi: 0.18, topLS: 0.1, globalLS: 0.06, liq: 0.08 },
  '4h': { momentum: 0.2, taker: 0.14, book: 0.06, funding: 0.16, oi: 0.2, topLS: 0.12, globalLS: 0.08, liq: 0.04 },
  '1d': { momentum: 0.22, taker: 0.12, book: 0, funding: 0.2, oi: 0.22, topLS: 0.14, globalLS: 0.08, liq: 0.02 },
};

export const MIN_HISTORY = 30; // minimal sampel riwayat sebelum faktor dianggap valid

// ---------- util statistik dasar ----------

export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

export function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let acc = 0;
  for (const x of xs) acc += (x - m) * (x - m);
  return Math.sqrt(acc / xs.length);
}

/** z-score = (x - mean) / sigma. null jika sampel kurang / sigma nol. */
export function zScore(value: number, hist: number[], minSamples = MIN_HISTORY): number | null {
  if (hist.length < minSamples) return null;
  const sd = stdev(hist);
  if (sd < 1e-12) return null;
  return (value - mean(hist)) / sd;
}

/** Padatkan z (-inf..inf) ke (-1..+1) dengan tanh — pembatas tanpa bias. */
export function squash(z: number | null): number | null {
  return z === null ? null : Math.tanh(z);
}

export interface FactorInput {
  id: FactorId;
  score: number; // -1..+1 (positif = menekan harga naik, negatif = menekan turun)
  available: boolean;
  raw: string; // nilai mentah terformat untuk UI
  meaning: string; // penjelasan arah dalam bahasa Indonesia
}

export interface FactorResult extends FactorInput {
  label: string;
  weight: number; // bobot dasar per timeframe (sebelum normalisasi ulang)
  effectiveWeight: number; // bobot setelah normalisasi ulang
  contributionPct: number; // % kontribusi terhadap |skor| gabungan
  top: boolean;
}

export interface Composite {
  score: number; // -100..+100
  label: string;
  factors: FactorResult[]; // tersedia dulu, lalu kontribusi terbesar
  activeCount: number;
  totalFactors: number;
}

export function scoreLabel(s: number): string {
  if (s >= 60) return 'Bullish Kuat';
  if (s >= 25) return 'Bullish';
  if (s > -25) return 'Netral';
  if (s > -60) return 'Bearish';
  return 'Bearish Kuat';
}

function unavailable(id: FactorId, reason: string): FactorInput {
  return { id, score: 0, available: false, raw: '—', meaning: reason };
}

/**
 * Gabungkan faktor:  Skor = Σ (wᵢ · sᵢ) × 100
 * Kontribusiᵢ = |wᵢ·sᵢ| / Σ|wⱼ·sⱼ| × 100%
 * Faktor tidak tersedia dibuang dari jumlah, bobot sisanya dinormalisasi ulang.
 */
export function computeComposite(
  inputs: Partial<Record<FactorId, FactorInput>>,
  tf: Timeframe,
): Composite {
  const w = WEIGHTS[tf];
  const active = FACTOR_IDS.filter((id) => inputs[id]?.available && w[id] > 0);
  const wsum = active.reduce((acc, id) => acc + w[id], 0) || 1;
  const eff = (id: FactorId) => w[id] / wsum;

  const composite = active.reduce((acc, id) => acc + eff(id) * (inputs[id] as FactorInput).score, 0) * 100;

  const rawAbs = active.map((id) => Math.abs(eff(id) * (inputs[id] as FactorInput).score));
  const totalAbs = rawAbs.reduce((a, b) => a + b, 0);

  let topId: FactorId | undefined;
  if (totalAbs > 0) {
    let best = -1;
    for (let i = 0; i < active.length; i++) {
      if (rawAbs[i] > best) {
        best = rawAbs[i];
        topId = active[i];
      }
    }
  }

  const factors: FactorResult[] = FACTOR_IDS.map((id) => {
    const inp = inputs[id];
    const isOff = w[id] === 0;
    const available = !!inp?.available && !isOff;
    const score = available ? (inp as FactorInput).score : 0;
    const effW = available ? eff(id) : 0;
    const contribution = available && totalAbs > 0 ? (Math.abs(effW * score) / totalAbs) * 100 : 0;
    const reason = isOff
      ? 'Tidak dipakai di timeframe ini (bobot 0 — tidak relevan untuk durasi trading ini)'
      : (inp?.meaning ?? 'Data belum cukup — faktor ini dikecualikan agar skor tetap objektif');
    return {
      id,
      label: FACTOR_LABELS[id],
      score: available ? score : 0,
      available,
      raw: available ? (inp as FactorInput).raw : isOff ? '—' : (inp?.raw ?? '—'),
      meaning: available ? (inp as FactorInput).meaning : reason,
      weight: w[id],
      effectiveWeight: effW,
      contributionPct: contribution,
      top: id === topId,
    };
  });

  factors.sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    if (Math.abs(b.contributionPct - a.contributionPct) > 0.01) return b.contributionPct - a.contributionPct;
    return FACTOR_IDS.indexOf(a.id) - FACTOR_IDS.indexOf(b.id);
  });

  return {
    score: composite,
    label: scoreLabel(composite),
    factors,
    activeCount: active.length,
    totalFactors: FACTOR_IDS.length,
  };
}

// ============================================================
// Kalkulasi per faktor (semua murni dari data, tanpa subjektivitas)
// ============================================================

const pctFmt = (v: number, d = 2) =>
  `${v > 0 ? '+' : ''}${(v * 100).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;

/**
 * MOMENTUM HARGA — mengikuti arah (trend-following).
 * s = tanh( z( return kandil terakhir selesai vs distribusi return TF ini ) )
 */
export function momentumFactor(candles: Candle[]): FactorInput {
  const done = candles.slice(0, -1); // kandil terakhir masih berjalan → buang
  if (done.length < MIN_HISTORY + 3) return unavailable('momentum', 'Riwayat kandil belum cukup');
  const rets: number[] = [];
  for (let i = 1; i < done.length; i++) rets.push((done[i].close - done[i - 1].close) / done[i - 1].close);
  const last = rets[rets.length - 1];
  const s = squash(zScore(last, rets.slice(0, -1)));
  if (s === null) return unavailable('momentum', 'Sebaran return tidak cukup bervariasi');
  return {
    id: 'momentum',
    score: s,
    available: true,
    raw: pctFmt(last),
    meaning:
      s > 0.15
        ? 'Kenaikan TF ini jauh di atas biasa — momentum naik kuat'
        : s < -0.15
          ? 'Penurunan TF ini jauh di bawah biasa — momentum turun kuat'
          : 'Pergerakan TF ini dekat rata-rata — momentum lemah',
  };
}

/**
 * ALIRAN TAKER — mengikuti arah (agresivitas pasar).
 * rasio beli/jual > 1 → buyer agresif. s = tanh(z(rasio)).
 */
export function takerFactor(hist: RatioPoint[]): FactorInput {
  const ratios = hist.map((p) => p.ratio);
  if (ratios.length === 0) return unavailable('taker', 'Data taker belum masuk');
  const cur = ratios[ratios.length - 1];
  const s = squash(zScore(cur, ratios.slice(0, -1)));
  if (s === null) return unavailable('taker', 'Riwayat rasio taker belum cukup');
  return {
    id: 'taker',
    score: s,
    available: true,
    raw: `${cur.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`,
    meaning:
      cur > 1.05
        ? 'Volume agresif beli melebihi jual — aliran uang masuk mendesak naik'
        : cur < 0.95
          ? 'Volume agresif jual melebihi beli — aliran uang keluar mendesak turun'
          : 'Volume beli & jual seimbang — aliran netral',
  };
}

/**
 * KETIMPANGAN ORDER BOOK — mengikuti arah (tekanan instan ±0.5%).
 * s = (bid − ask) / (bid + ask), sudah terikat -1..+1 secara alami.
 */
export function bookFactor(d: DepthSummary | null): FactorInput {
  if (!d) return unavailable('book', 'Order book tidak terbaca');
  return {
    id: 'book',
    score: Math.max(-1, Math.min(1, d.imbalance)),
    available: true,
    raw: `Bid $${(d.bidUsd / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })}rb vs Ask $${(d.askUsd / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })}rb (±0,5%)`,
    meaning:
      d.imbalance > 0.15
        ? 'Bid dominan di dekat harga — dukungan beli instan kuat'
        : d.imbalance < -0.15
          ? 'Ask dominan di dekat harga — tekanan jual instan kuat'
          : 'Bid & ask hampir seimbang',
  };
}

/**
 * FUNDING RATE — kontrarian (crowding).
 * Funding di atas rata-rata historis → long terlalu ramai → risiko squeeze TURUN.
 * s = −tanh( z(funding vs riwayat 90×8 jam) ).
 */
export function fundingFactor(cur: number, hist: FundingPoint[]): FactorInput {
  const rates = hist.map((h) => h.rate);
  const s = squash(zScore(cur, rates));
  if (s === null) return unavailable('funding', 'Riwayat funding belum cukup');
  const score = -s; // kontrarian
  return {
    id: 'funding',
    score,
    available: true,
    raw: `${pctFmt(cur, 4)} per 8 jam`,
    meaning:
      s > 0.3
        ? 'Funding di atas rata-rata historis — posisi long padat, rawan long-squeeze turun'
        : s < -0.3
          ? 'Funding di bawah rata-rata historis — posisi short padat, rawan short-squeeze naik'
          : 'Funding dekat rata-rata — posisi tidak berlebihan di satu sisi',
  };
}

/**
 * RASIO LONG/SHORT (kontrarian crowding).
 * Rasio di atas rata-rata → satu sisi terlalu ramai → arah skor dibalik.
 */
export function lsFactor(id: 'topLS' | 'globalLS', hist: RatioPoint[]): FactorInput {
  const ratios = hist.map((p) => p.ratio);
  if (ratios.length === 0) return unavailable(id, 'Data rasio belum masuk');
  const cur = ratios[ratios.length - 1];
  const s = squash(zScore(cur, ratios.slice(0, -1)));
  if (s === null) return unavailable(id, 'Riwayat rasio belum cukup');
  return {
    id,
    score: -s, // kontrarian
    available: true,
    raw: `${cur.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`,
    meaning:
      s > 0.3
        ? 'Rasio condong long jauh di atas normal — crowding long, risiko koreksi turun'
        : s < -0.3
          ? 'Rasio condong short jauh di bawah normal — crowding short, risiko squeeze naik'
          : 'Rasio dekat rata-rata — posisi agregat seimbang',
  };
}

/**
 * MATRIKS OI × HARGA (klasik derivatif, arah dari kuadran):
 *   Harga↑ OI↑ → tren naik sehat            → +strength
 *   Harga↓ OI↓ → turun karena posisi ditutup (melemah) → +0.35·strength
 *   Harga↓ OI↑ → short baru masuk agresif   → −strength
 *   Harga↑ OI↓ → naik karena short covering (rapuh)   → −0.35·strength
 * strength = |tanh(z(ΔOI vs riwayat ΔOI))| — besaran objektif.
 */
export function oiFactor(oi: OiPoint[], candles: Candle[], lookback: number): FactorInput {
  if (oi.length < lookback + MIN_HISTORY + 1 || candles.length < lookback + MIN_HISTORY + 1) {
    return unavailable('oi', `Riwayat OI belum cukup (perlu ${lookback + MIN_HISTORY + 1} titik)`);
  }
  const dOi =
    (oi[oi.length - 1].value - oi[oi.length - 1 - lookback].value) /
    oi[oi.length - 1 - lookback].value;
  const done = candles.slice(0, -1);
  const dP =
    (done[done.length - 1].close - done[done.length - 1 - lookback].close) /
    done[done.length - 1 - lookback].close;

  const hist: number[] = [];
  for (let i = lookback; i < oi.length; i++) {
    hist.push((oi[i].value - oi[i - lookback].value) / oi[i - lookback].value);
  }
  const z = zScore(dOi, hist.slice(0, -1));
  const strength = Math.abs(squash(z) ?? 0);

  const sameDir = dP * dOi > 0;
  let score: number;
  if (sameDir) score = dP > 0 ? strength : 0.35 * strength;
  else score = dOi > 0 ? -strength : -0.35 * strength;

  const quad =
    dP > 0 && dOi > 0
      ? 'Harga naik & OI naik — posisi baru menguatkan tren naik'
      : dP > 0 && dOi <= 0
        ? 'Harga naik tapi OI turun — reli hanya dari short covering, rapuh'
        : dP <= 0 && dOi > 0
          ? 'Harga turun & OI naik — short baru masuk, tekanan turun serius'
          : 'Harga turun & OI turun — long menutup posisi, tekanan turun melemah';

  return {
    id: 'oi',
    score,
    available: true,
    raw: `OI ${pctFmt(dOi)} • Harga ${pctFmt(dP)} (${lookback} periode)`,
    meaning: quad,
  };
}

export interface LiqWindowAgg {
  longUsd: number; // USD posisi long yang dilikuidasi
  shortUsd: number;
  count: number;
  windowMs: number;
  coveredMs: number; // berapa lama data benar-benar terkumpul untuk window ini
}

/**
 * TEKANAN LIQUIDASI — dari stream real-time.
 * s = (liqShort − liqLong) / total.
 * Liquidasi long dominan → forced selling → tekanan turun (negatif).
 * Liquidasi short dominan → short squeeze → dorongan naik (positif).
 */
export function liqFactor(agg: LiqWindowAgg | undefined): FactorInput {
  if (!agg) return unavailable('liq', 'Agregasi liquidasi belum siap');
  const covered = agg.coveredMs >= agg.windowMs * 0.9;
  if (!covered) {
    return unavailable('liq', `Jendela data liquidasi baru terkumpul ${(agg.coveredMs / 60000).toFixed(0)} menit`);
  }
  const sum = agg.longUsd + agg.shortUsd;
  const score = sum > 0 ? (agg.shortUsd - agg.longUsd) / sum : 0;
  return {
    id: 'liq',
    score: Math.max(-1, Math.min(1, score)),
    available: true,
    raw: sum > 0 ? `Long $${(agg.longUsd / 1e3).toFixed(0)}rb vs Short $${(agg.shortUsd / 1e3).toFixed(0)}rb` : 'Tidak ada liquidasi di jendela ini',
    meaning:
      score < -0.2
        ? 'Liquidasi long mendominasi — forced selling mempercepat penurunan'
        : score > 0.2
          ? 'Liquidasi short mendominasi — short squeeze mempercepat kenaikan'
          : 'Liquidasi dua arah relatif seimbang / minim',
  };
}
