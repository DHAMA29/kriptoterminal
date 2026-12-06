// ============================================================
// PELACAKAN WHALE — DATA ON-CHAIN PUBLIK (TANPA API KEY)
// ------------------------------------------------------------
// Sumber nyata yang tersedia gratis:
//   • BTC : mempool terkini blockstream.info (Esplora) — nilai tx (sats).
//           Hanya transaksi BELUM KONFIRMASI (mempool); endpoint daftar
//           tidak menyertakan alamat → identifikasi exchange TIDAK
//           MUNGKIN utk BTC (ditandai transparan di UI).
//   • ETH : Blockscout v2 (eth.blockscout.com) — tx terbaru berisi alamat
//           from/to; label exchange diambil dari PUBLIC TAGS Blockscout
//           per alamat (cache 30 menit, hanya tx terbesar).
//
// Penandaan WAJIB berbasis pola perilaku (bukan nominal saja). Skor
// deterministik 0..100:
//   skor = min(40, |tanh(z(nilai vs distribusi jendela))|×40)   [anomali]
//        + 25  bila gelombang: ≥3 tx besar dalam jendela 5 menit  [burst]
//        + 20  bila HHI nilai top-10 ≥ 0,25                       [konsentrasi]
//        + 30  bila alamat asal/tujuan adalah exchange ber-tag publik
//   skor ≥ 60                → SUSPICIOUS ACTIVITY
//   tujuan = exchange (ETH)  → WHALE SELL RISK  (inflow ke exchange)
//   asal   = exchange (ETH)  → WHALE BUY RISK   (outflow dari exchange)
//   nilai ≥ $5 jt            → LARGE TRANSFER
//   nilai ≥ $1 jt (radar)    → TRANSFER BESAR
//
// Anti-bias: semua ambang TETAP, publik, identik utk semua tx/waktu.
// Batas jujur: identitas pemilik wallet historis & riwayat wallet
// memerlukan layanan tagging berbayar (key) → tidak diakui di sini.
// ============================================================

import type { Candle } from './binance';
import { mean, squash, stdev, zScore } from './algorithm';

export const WHALE_TUSD = 1; // radar: ≥ $1 jt
export const LARGE_TUSD = 5; // LARGE TRANSFER: ≥ $5 jt
export const SUSPICIOUS_T = 60; // ambang skor aktivitas mencurigakan
export const BURST_MIN_COUNT = 3; // tx besar dalam 5 menit = gelombang
export const HHI_T = 0.25; // ambang konsentrasi (Herfindahl top-10)
export const EXCHANGE_TAG_RE =
  /(binance|bybit|okx|upbit|coinbase|kraken|bitfinex|kucoin|gate\.io|bitget|gemini|bithumb|crypto\.com|robinhood|coincheck|bitflyer|deribit|huobi|htx)/i;

export type WhaleKind = 'TRANSFER' | 'LARGE_TRANSFER' | 'SELL_RISK' | 'BUY_RISK' | 'SUSPICIOUS';

export interface WhaleTx {
  id: string; // txid / hash
  chain: 'BTC' | 'ETH';
  usd: number; // nilai tx (USD)
  ts: number; // unix ms
  from: string | null; // alamat asal (ETH)
  to: string | null; // alamat tujuan (ETH)
  fromExchange: string | null; // label exchange asal (ETH, public tag)
  toExchange: string | null; // label exchange tujuan (ETH, public tag)
  score: number; // 0..100
  flags: string[];
  kind: WhaleKind;
  z: number | null;
}

export interface WhaleFeed {
  txs: WhaleTx[]; // terbaru dulu, hanya ≥ radar
  stats: {
    btcCount: number;
    ethCount: number;
    btcUsd: number;
    ethUsd: number;
    burst: boolean;
    hhi: number; // 0..1
  };
  windowMin: number;
  btcOk: boolean; // sumber BTC sukses?
  ethOk: boolean; // sumber ETH sukses?
}

async function getJson<T>(url: string, timeoutMs = 10000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- label exchange ETH (Blockscout public tags, cache 30 mnt) ----------

const tagCache = new Map<string, { label: string | null; at: number }>();
const TAG_TTL = 30 * 60_000;

async function ethAddressTag(addr: string): Promise<string | null> {
  const c = tagCache.get(addr);
  if (c && Date.now() - c.at < TAG_TTL) return c.label;
  let label: string | null = null;
  try {
    const d = await getJson<{
      name?: string | null;
      public_tags?: { display_name?: string }[];
      tags?: { display_name?: string }[];
    }>(`https://eth.blockscout.com/api/v2/addresses/${addr}`, 8000);
    const names = [
      ...(d.public_tags ?? []).map((t) => t.display_name ?? ''),
      ...(d.tags ?? []).map((t) => t.display_name ?? ''),
    ].filter(Boolean);
    if (d.name && EXCHANGE_TAG_RE.test(d.name)) label = d.name;
    else label = names.find((n) => EXCHANGE_TAG_RE.test(n)) ?? null;
  } catch {
    label = null; // lookup gagal → tanpa label (bukan tebakan)
  }
  tagCache.set(addr, { label, at: Date.now() });
  return label;
}

// ---------- BTC: mempool terkini ----------

interface BtcMempoolTx {
  txid: string;
  vsize: number;
  value: number; // sats
}

async function fetchBtcWhales(btcPrice: number | null): Promise<WhaleTx[]> {
  if (btcPrice === null || btcPrice <= 0) return [];
  const rows = await getJson<BtcMempoolTx[]>('https://blockstream.info/api/mempool/recent', 10000);
  if (!Array.isArray(rows)) throw new Error('FORMAT MEMPOOL TIDAK VALID');
  const radar = (WHALE_TUSD * 1e6 * 1e8) / btcPrice; // sats
  const out: WhaleTx[] = [];
  for (const r of rows) {
    const usd = (r.value / 1e8) * btcPrice;
    if (!(usd >= WHALE_TUSD * 1e6)) continue;
    out.push({
      id: r.txid,
      chain: 'BTC',
      usd,
      ts: Date.now(), // daftar mempool tanpa timestamp → pakai waktu terima
      from: null,
      to: null,
      fromExchange: null,
      toExchange: null,
      score: 0,
      flags: [],
      kind: 'TRANSFER',
      z: null,
    });
    if (out.length >= 40) break;
  }
  return out;
}

// ---------- ETH: tx terbaru ----------

interface BlockscoutTx {
  hash: string;
  value: string; // wei
  timestamp: string; // ISO
  from: { hash: string };
  to: { hash: string } | null;
}

async function fetchEthWhales(ethPrice: number | null): Promise<WhaleTx[]> {
  if (ethPrice === null || ethPrice <= 0) return [];
  const d = await getJson<{ items: BlockscoutTx[] }>(
    'https://eth.blockscout.com/api/v2/transactions',
    10000,
  );
  if (!d.items) throw new Error('FORMAT BLOCKSCOUT TIDAK VALID');
  const radarWei = (WHALE_TUSD * 1e6 * 1e18) / ethPrice;
  const raw = d.items
    .map((t) => ({
      hash: t.hash,
      wei: Number(t.value),
      ts: Date.parse(t.timestamp),
      from: t.from?.hash ?? null,
      to: t.to?.hash ?? null,
    }))
    .filter((t) => t.wei >= radarWei && Number.isFinite(t.ts))
    .sort((a, b) => b.wei - a.wei)
    .slice(0, 24);

  // label exchange hanya utk kandidat terbesar (hemat request)
  const need = raw.slice(0, 8);
  const tags = await Promise.all(
    need.map((t) =>
      Promise.all([
        t.from ? ethAddressTag(t.from) : Promise.resolve(null),
        t.to ? ethAddressTag(t.to) : Promise.resolve(null),
      ]),
    ),
  );

  return raw.map((t, i) => {
    const [fromTag, toTag] = tags[i] ?? [null, null];
    return {
      id: t.hash,
      chain: 'ETH' as const,
      usd: (t.wei / 1e18) * ethPrice,
      ts: t.ts,
      from: t.from,
      to: t.to,
      fromExchange: fromTag,
      toExchange: toTag,
      score: 0,
      flags: [],
      kind: 'TRANSFER' as const,
      z: null,
    };
  });
}

// ---------- agregasi + skor perilaku deterministik ----------

export async function buildWhaleFeed(
  btcPrice: number | null,
  ethPrice: number | null,
  windowMin = 60,
): Promise<WhaleFeed> {
  const [btc, eth] = await Promise.allSettled([fetchBtcWhales(btcPrice), fetchEthWhales(ethPrice)]);
  const btcOk = btc.status === 'fulfilled';
  const ethOk = eth.status === 'fulfilled';
  const all = [
    ...(btcOk ? btc.value : []),
    ...(ethOk ? eth.value : []),
  ].sort((a, b) => b.ts - a.ts);

  const cutoff = Date.now() - windowMin * 60_000;
  const win = all.filter((t) => t.ts >= cutoff);

  // 1) anomali nilai: z-score vs distribusi jendela (tanpa tx itu sendiri)
  for (const t of win) {
    const others = win.filter((u) => u !== t).map((u) => u.usd);
    const z = zScore(t.usd, others, 5);
    t.z = z;
    t.flags = [];
    if (z !== null && z > 1.5) t.flags.push('ANOMALI');
  }

  // 2) gelombang (burst): ≥3 tx besar dalam jendela 5 menit
  let burst = false;
  for (const t of win) {
    const n = win.filter((u) => Math.abs(u.ts - t.ts) <= 5 * 60_000).length;
    if (n >= BURST_MIN_COUNT) {
      burst = true;
      if (!t.flags.includes('BURST')) t.flags.push('BURST');
    }
  }

  // 3) konsentrasi: HHI nilai top-10
  const top10 = win.map((t) => t.usd).sort((a, b) => b - a).slice(0, 10);
  const sum10 = top10.reduce((a, v) => a + v, 0);
  const hhi = sum10 > 0 ? top10.reduce((a, v) => a + (v / sum10) ** 2, 0) : 0;
  if (hhi >= HHI_T) {
    for (const t of win.slice(0, 10)) if (!t.flags.includes('KONSENTRASI')) t.flags.push('KONSENTRASI');
  }

  // 4) skor & klasifikasi akhir
  for (const t of win) {
    let score = 0;
    if (t.z !== null) score += Math.min(40, Math.abs(squash(t.z) ?? 0) * 40);
    if (t.flags.includes('BURST')) score += 25;
    if (t.flags.includes('KONSENTRASI')) score += 20;
    if (t.fromExchange || t.toExchange) score += 30;
    t.score = Math.min(100, Math.round(score));

    if (t.score >= SUSPICIOUS_T) {
      t.kind = 'SUSPICIOUS';
    } else if (t.toExchange) {
      t.kind = 'SELL_RISK'; // masuk exchange → potensi tekanan jual
    } else if (t.fromExchange) {
      t.kind = 'BUY_RISK'; // keluar exchange → potensi akumulasi
    } else if (t.usd >= LARGE_TUSD * 1e6) {
      t.kind = 'LARGE_TRANSFER';
    } else {
      t.kind = 'TRANSFER';
    }
  }

  return {
    txs: win.slice(0, 40),
    stats: {
      btcCount: win.filter((t) => t.chain === 'BTC').length,
      ethCount: win.filter((t) => t.chain === 'ETH').length,
      btcUsd: win.filter((t) => t.chain === 'BTC').reduce((a, t) => a + t.usd, 0),
      ethUsd: win.filter((t) => t.chain === 'ETH').reduce((a, t) => a + t.usd, 0),
      burst,
      hhi,
    },
    windowMin,
    btcOk,
    ethOk,
  };
}

/** Statistik volume kandil (utk konsistensi tampilan metodologi). */
export function whaleSeriesStats(candles: Candle[]): { meanVol: number; sdVol: number } {
  const v = candles.map((c) => c.volume);
  return { meanVol: mean(v), sdVol: stdev(v) };
}
