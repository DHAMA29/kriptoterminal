// ============================================================
// DATA PASAR TAMBAHAN — CoinGecko (mcap per koin) & agregat Binance
// ------------------------------------------------------------
// CoinGecko gratis & tanpa key (CORS terbuka) — dipakai untuk:
//   • market cap koin pada tabel instrumen (pemetaan simbol→id TETAP)
//   • dominansi BTC/ETH & total mcap (sudah ada di binance.ts)
// Agregat OI Binance dihitung dari endpoint per-simbol untuk N aset
// teratas by volume — diungkap eksplisit sebagai cakupan, BUKAN
// "total pasar seluruhnya".
// ============================================================

import { getOpenInterestBase } from './binance';
import { isNum } from './data-status';

export interface CoinMcap {
  symbol: string; // basis atas (BTC, ETH, ...)
  name: string;
  marketCap: number | null;
  rank: number | null;
  price: number | null;
}

/** Pemetaan simbol basis Binance → id CoinGecko (tetap & terdokumentasi). */
export const BASE_TO_CG: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  DOGE: 'dogecoin',
  ADA: 'cardano',
  AVAX: 'avalanche-2',
  TRX: 'tron',
  LINK: 'chainlink',
  DOT: 'polkadot',
  TON: 'the-open-network',
  LTC: 'litecoin',
  BCH: 'bitcoin-cash',
  NEAR: 'near',
  APT: 'aptos',
  ARB: 'arbitrum',
  OP: 'optimism',
  SUI: 'sui',
  PEPE: 'pepe',
  SHIB: 'shiba-inu',
  FIL: 'filecoin',
  ATOM: 'cosmos',
  ETC: 'ethereum-classic',
  UNI: 'uniswap',
  AAVE: 'aave',
  INJ: 'injective-protocol',
  SEI: 'sei-network',
  TIA: 'celestia',
  WLD: 'worldcoin-wld',
  ORDI: 'ordinals',
  JUP: 'jupiter-exchange-solana',
  PYTH: 'pyth-network',
  FET: 'artificial-superintelligence-alliance',
  ALGO: 'algorand',
  HBAR: 'hedera-hashgraph',
  ICP: 'internet-computer',
  STX: 'blockstack',
  FTM: 'fantom',
  LDO: 'lido-dao',
};

/** Market cap koin (satu request CoinGecko utk semua id terpetakan). */
export async function getCoinMcaps(): Promise<Map<string, CoinMcap>> {
  const ids = [...new Set(Object.values(BASE_TO_CG))].join(',');
  const d = await fetch(
    `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&per_page=250&page=1`,
    { cache: 'no-store', signal: AbortSignal.timeout(10000) },
  );
  if (!d.ok) throw new Error(`HTTP ${d.status}`);
  const rows = (await d.json()) as {
    id: string;
    symbol: string;
    name: string;
    market_cap: number | null;
    market_cap_rank: number | null;
    current_price: number | null;
  }[];
  const map = new Map<string, CoinMcap>();
  for (const r of rows) {
    const base = (r.symbol ?? '').toUpperCase();
    // entri pertama (mcap tertinggi) menang — deterministik, tanpa pilihan manual
    if (!map.has(base)) {
      map.set(base, {
        symbol: base,
        name: r.name ?? base,
        marketCap: isNum(r.market_cap) ? r.market_cap : null,
        rank: isNum(r.market_cap_rank) ? r.market_cap_rank : null,
        price: isNum(r.current_price) ? r.current_price : null,
      });
    }
  }
  return map;
}

export interface OiAgg {
  usd: number; // jumlah notional simbol yang dihitung
  covered: number; // berapa simbol sukses
  requested: number;
  perSymbol: Map<string, { base: number; usd: number }>;
}

/**
 * OI notional Binance untuk daftar simbol tertentu (acak hanya simbol nyata).
 * Simbol gagal → tidak masuk jumlah; `covered` diungkap agar UI bisa
 * menampilkan cakupan jujur ("6/6") alih-alih mengaku total pasar.
 */
export async function sumOpenInterest(
  symbols: string[],
  priceOf: (symbol: string) => number | null,
): Promise<OiAgg> {
  const perSymbol = new Map<string, { base: number; usd: number }>();
  const results = await Promise.allSettled(symbols.map((s) => getOpenInterestBase(s)));
  let covered = 0;
  let usd = 0;
  results.forEach((r, i) => {
    const sym = symbols[i];
    if (r.status !== 'fulfilled' || !isNum(r.value) || r.value <= 0) return;
    const px = priceOf(sym);
    if (px === null || px <= 0) return;
    perSymbol.set(sym, { base: r.value, usd: r.value * px });
    usd += r.value * px;
    covered += 1;
  });
  return { usd, covered, requested: symbols.length, perSymbol };
}
