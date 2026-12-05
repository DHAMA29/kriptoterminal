// ============================================================
// INDIKATOR TEKNIKAL — matematika murni & deterministik
// ------------------------------------------------------------
// Semua rumus memakai definisi standar (tanpa curve-fitting):
//   EMA  : eksponensial, alpha = 2/(n+1), seed = SMA n pertama
//   RSI  : Wilder smoothing 14 periode
//   MACD : EMA12 - EMA26, signal EMA9 dari MACD
//   BB   : SMA20 ± 2 stdev
//   ATR  : Wilder 14 periode dari true range
// Label zona & probabilitas dihitung dari frekuensi historis
// pada data kandil itu sendiri (bukan angka karangan).
// ============================================================

import type { Candle } from './binance';

export interface SeriesPoint {
  time: number;
  value: number;
}

// ---------- dasar ----------

export function smaValues(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function emaValues(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < n) return out;
  const k = 2 / (n + 1);
  let seed = 0;
  for (let i = 0; i < n; i++) seed += values[i];
  let prev = seed / n;
  out[n - 1] = prev;
  for (let i = n; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// ---------- RSI (Wilder) ----------

export function rsiValues(values: number[], n = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < n + 1) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    gain = (gain * (n - 1) + g) / n;
    loss = (loss * (n - 1) + l) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

// ---------- MACD ----------

export interface MacdSeries {
  macd: (number | null)[];
  signal: (number | null)[];
  hist: (number | null)[];
}

export function macdValues(values: number[]): MacdSeries {
  const fast = emaValues(values, 12);
  const slow = emaValues(values, 26);
  const macd: (number | null)[] = values.map((_, i) =>
    fast[i] !== null && slow[i] !== null ? (fast[i] as number) - (slow[i] as number) : null,
  );
  const valid = macd.filter((v): v is number => v !== null);
  const sigValid = emaValues(valid, 9);
  const signal: (number | null)[] = new Array(values.length).fill(null);
  let j = 0;
  for (let i = 0; i < values.length; i++) {
    if (macd[i] === null) continue;
    signal[i] = sigValid[j];
    j++;
  }
  const hist = values.map((_, i) =>
    macd[i] !== null && signal[i] !== null ? (macd[i] as number) - (signal[i] as number) : null,
  );
  return { macd, signal, hist };
}

// ---------- Bollinger ----------

export interface BollingerSeries {
  mid: (number | null)[];
  upper: (number | null)[];
  lower: (number | null)[];
}

export function bollingerValues(values: number[], n = 20, k = 2): BollingerSeries {
  const mid = smaValues(values, n);
  const upper: (number | null)[] = new Array(values.length).fill(null);
  const lower: (number | null)[] = new Array(values.length).fill(null);
  for (let i = n - 1; i < values.length; i++) {
    const m = mid[i];
    if (m === null) continue;
    let acc = 0;
    for (let j = i - n + 1; j <= i; j++) acc += (values[j] - m) * (values[j] - m);
    const sd = Math.sqrt(acc / n);
    upper[i] = m + k * sd;
    lower[i] = m - k * sd;
  }
  return { mid, upper, lower };
}

// ---------- ATR (Wilder) ----------

export function atrValues(candles: Candle[], n = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < n + 1) return out;
  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const pc = candles[i - 1].close;
    tr.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  let sum = 0;
  for (let i = 1; i <= n; i++) sum += tr[i];
  let atr = sum / n;
  out[n] = atr;
  for (let i = n + 1; i < candles.length; i++) {
    atr = (atr * (n - 1) + tr[i]) / n;
    out[i] = atr;
  }
  return out;
}

// ---------- Support / Resistance ----------
// Pivot lokal (ekstremum dalam jendela ±w kandil) pada ~150 bar terakhir,
// dikelompokkan dalam pita 0,35% (level yang berdekatan = satu zona).
// Level = rata-rata klausa; diurutkan; yang terdekat di atas/bawah harga dipakai.

export interface SrLevel {
  price: number;
  touches: number;
  kind: 'support' | 'resistance';
}

export function srLevels(candles: Candle[], w = 4): SrLevel[] {
  const win = candles.slice(-150);
  if (win.length < 30) return [];
  const px = win[win.length - 1].close;
  const pivots: { price: number; isHigh: boolean }[] = [];
  for (let i = w; i < win.length - w; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - w; j <= i + w; j++) {
      if (j === i) continue;
      if (win[j].high >= win[i].high) isHigh = false;
      if (win[j].low <= win[i].low) isLow = false;
    }
    if (isHigh) pivots.push({ price: win[i].high, isHigh: true });
    if (isLow) pivots.push({ price: win[i].low, isHigh: false });
  }
  if (pivots.length === 0) return [];
  // kelompokkan harga yang berdekatan
  const sorted = pivots.slice().sort((a, b) => a.price - b.price);
  const clusters: { sum: number; n: number; isHigh: boolean }[] = [];
  const band = px * 0.0035;
  for (const p of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(last.sum / last.n - p.price) <= band) {
      last.sum += p.price;
      last.n += 1;
    } else {
      clusters.push({ sum: p.price, n: 1, isHigh: p.isHigh });
    }
  }
  const levels: SrLevel[] = clusters.map((c) => {
    const price = c.sum / c.n;
    return { price, touches: c.n, kind: price >= px ? 'resistance' : 'support' };
  });
  return levels.sort((a, b) => b.price - a.price);
}

// ---------- Ringkasan teknikal ----------

export interface TechSummary {
  rsi: number | null;
  rsiZone: string;
  macdHist: number | null;
  macdState: string;
  ema20: number | null;
  ema50: number | null;
  emaTrend: string; // 'NAIK' | 'TURUN' | 'FLAT'
  bbPercentB: number | null; // 0..1 (bisa keluar rentang)
  bbNote: string;
  atrPct: number | null; // ATR / harga × 100
  volLabel: string; // label volatilitas
}

const RSI_ZONE = (v: number): string =>
  v >= 70 ? 'OVERBOUGHT' : v >= 55 ? 'BULLISH' : v > 45 ? 'NETRAL' : v > 30 ? 'BEARISH' : 'OVERSOLD';

export function techSummary(candles: Candle[]): TechSummary | null {
  if (candles.length < 60) return null;
  const closes = candles.map((c) => c.close);
  const px = closes[closes.length - 1];
  const rsi = rsiValues(closes);
  const macd = macdValues(closes);
  const ema20 = emaValues(closes, 20);
  const ema50 = emaValues(closes, 50);
  const bb = bollingerValues(closes);
  const atr = atrValues(candles);
  const i = closes.length - 1;

  const rsiV = rsi[i];
  const macdH = macd.hist[i];
  const e20 = ema20[i];
  const e50 = ema50[i];
  const u = bb.upper[i];
  const l = bb.lower[i];
  const atrV = atr[i];

  const emaTrend = e20 === null || e50 === null ? 'FLAT' : e20 > e50 * 1.001 ? 'NAIK' : e20 < e50 * 0.999 ? 'TURUN' : 'FLAT';
  const pB = u !== null && l !== null && u - l > 0 ? (px - l) / (u - l) : null;
  const atrPct = atrV !== null ? (atrV / px) * 100 : null;

  return {
    rsi: rsiV,
    rsiZone: rsiV === null ? '—' : RSI_ZONE(rsiV),
    macdHist: macdH,
    macdState:
      macdH === null
        ? '—'
        : macdH > 0
          ? (macd.hist[i - 1] ?? 0) < 0
            ? 'CROSS NAIK'
            : 'BULLISH'
          : (macd.hist[i - 1] ?? 0) > 0
            ? 'CROSS TURUN'
            : 'BEARISH',
    ema20: e20,
    ema50: e50,
    emaTrend,
    bbPercentB: pB,
    bbNote: pB === null ? '—' : pB > 1 ? 'DI ATAS BAND' : pB < 0 ? 'DI BAWAH BAND' : `IN BAND ${Math.round(pB * 100)}%`,
    atrPct,
    volLabel:
      atrPct === null
        ? '—'
        : atrPct >= 2.5
          ? 'SANGAT TINGGI'
          : atrPct >= 1.2
            ? 'TINGGI'
            : atrPct >= 0.5
              ? 'NORMAL'
              : 'RENDAH',
  };
}

// ---------- Sinyal (marker chart) ----------
// Sinyal MURNI rule-based dari persilangan standar:
//   BUY : EMA9 cross di atas EMA21, atau MACD cross naik dengan RSI < 65
//   SELL: EMA9 cross di bawah EMA21, atau MACD cross turun dengan RSI > 35
// Dedup per kandil: satu sinyal maksimal per bar.

export interface SignalMark {
  time: number;
  type: 'buy' | 'sell';
  label: string;
}

export function detectSignals(candles: Candle[], maxBars = 60): SignalMark[] {
  if (candles.length < 40) return [];
  const closes = candles.map((c) => c.close);
  const e9 = emaValues(closes, 9);
  const e21 = emaValues(closes, 21);
  const rsi = rsiValues(closes);
  const m = macdValues(closes);
  const out: SignalMark[] = [];
  const start = Math.max(26, candles.length - maxBars);
  for (let i = start; i < candles.length; i++) {
    const e9p = e9[i - 1];
    const e9c = e9[i];
    const e21p = e21[i - 1];
    const e21c = e21[i];
    const hp = m.hist[i - 1];
    const hc = m.hist[i];
    const rv = rsi[i];
    if (e9p !== null && e9c !== null && e21p !== null && e21c !== null) {
      if (e9p <= e21p && e9c > e21c && rv !== null && rv < 68) {
        out.push({ time: candles[i].time, type: 'buy', label: 'EMA9×21↑' });
        continue;
      }
      if (e9p >= e21p && e9c < e21c && rv !== null && rv > 32) {
        out.push({ time: candles[i].time, type: 'sell', label: 'EMA9×21↓' });
        continue;
      }
    }
    if (hp !== null && hc !== null && hp <= 0 && hc > 0 && rv !== null && rv < 68) {
      out.push({ time: candles[i].time, type: 'buy', label: 'MACD↑' });
    } else if (hp !== null && hc !== null && hp >= 0 && hc < 0 && rv !== null && rv > 32) {
      out.push({ time: candles[i].time, type: 'sell', label: 'MACD↓' });
    }
  }
  return out;
}

// ---------- Probabilitas kelanjutan (statistik historis, bukan prediksi) ----------
// "Jika EMA20>EMA50 & RSI>50 (setup bull), berapa % kandil berikutnya ditutup naik?"
// Dihitung dari seluruh riwayat kandil yang tersedia (transparan & bisa direplikasi).

export interface ContinuationStat {
  bullProb: number | null;
  bearProb: number | null;
  bullSample: number;
  bearSample: number;
}

export function continuationStat(candles: Candle[]): ContinuationStat {
  if (candles.length < 80) return { bullProb: null, bearProb: null, bullSample: 0, bearSample: 0 };
  const closes = candles.map((c) => c.close);
  const e20 = emaValues(closes, 20);
  const e50 = emaValues(closes, 50);
  const rsi = rsiValues(closes);
  let bullHit = 0;
  let bullN = 0;
  let bearHit = 0;
  let bearN = 0;
  for (let i = 50; i < closes.length - 1; i++) {
    const a = e20[i];
    const b = e50[i];
    const r = rsi[i];
    if (a === null || b === null || r === null) continue;
    const up = closes[i + 1] > closes[i];
    if (a > b && r > 50) {
      bullN += 1;
      if (up) bullHit += 1;
    } else if (a < b && r < 50) {
      bearN += 1;
      if (!up) bearHit += 1;
    }
  }
  return {
    bullProb: bullN >= 20 ? (bullHit / bullN) * 100 : null,
    bearProb: bearN >= 20 ? (bearHit / bearN) * 100 : null,
    bullSample: bullN,
    bearSample: bearN,
  };
}

// ---------- Risk / Reward dari level S/R ----------

export interface RrResult {
  support: number | null;
  resistance: number | null;
  longRr: number | null; // (target − harga) / (harga − stop)
  shortRr: number | null;
  stopLong: number | null;
  targetLong: number | null;
  stopShort: number | null;
  targetShort: number | null;
}

export function riskReward(candles: Candle[]): RrResult {
  const px = candles[candles.length - 1]?.close ?? null;
  const levels = srLevels(candles);
  const res = levels.find((l) => l.price > (px ?? 0))?.price ?? null;
  const sup = [...levels].reverse().find((l) => l.price < (px ?? 0))?.price ?? null;
  const atr = atrValues(candles);
  const atrV = atr[atr.length - 1];
  const result: RrResult = {
    support: sup,
    resistance: res,
    longRr: null,
    shortRr: null,
    stopLong: null,
    targetLong: null,
    stopShort: null,
    targetShort: null,
  };
  if (px === null || sup === null || res === null || atrV === null || atrV <= 0) return result;
  const stopL = Math.min(sup, px - 1.5 * atrV);
  const stopS = Math.max(res, px + 1.5 * atrV);
  const riskL = px - stopL;
  const riskS = stopS - px;
  if (riskL > 0) {
    result.stopLong = stopL;
    result.targetLong = res;
    result.longRr = (res - px) / riskL;
  }
  if (riskS > 0) {
    result.stopShort = stopS;
    result.targetShort = sup;
    result.shortRr = (px - sup) / riskS;
  }
  return result;
}

// ---------- sparkline helper (dipakai panel derivatif) ----------

export function sparkPath(values: number[], width: number, height: number): string {
  if (values.length < 2) return '';
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const span = max - min || 1;
  const step = width / (values.length - 1);
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(height - ((v - min) / span) * height).toFixed(1)}`)
    .join(' ');
}
