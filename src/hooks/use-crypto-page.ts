'use client';

// ============================================================
// ORKESTRATOR HALAMAN CRYPTO — semua sumber lewat mesin status §4
// ------------------------------------------------------------
//   ticker semua simbol      30 dtk   (Binance, fallback spot)
//   funding semua simbol     60 dtk   (Binance premiumIndex ALL)
//   OI 6 aset utama         120 dtk   (Binance per simbol — cakupan diungkap)
//   mcap koin (CoinGecko)   300 dtk
//   global mcap             120 dtk   (CoinGecko global)
//   Fear & Greed            600 dtk   (alternative.me)
//   ticker simbol aktif      10 dtk
//   order book + trades       5 dtk
//   kandil 15m (heatmap)     60 dtk
//   L/S top/global/taker     60 dtk   (per TF terpilih)
//   Bybit ticker + L/S       60 dtk   (lintas exchange, label sumber sendiri)
//   OKX ticker               60 dtk
//   whale on-chain           60 dtk   (BTC mempool + ETH blockscout)
//   likuidasi                WebSocket forceOrder (hook lama)
//   berita                   5 mnt    (/api/news)
// Nol palsu dilarang: semua nilai lewat isNum/safeNum & komponen Val.
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getFng,
  getGlobalMcap,
  getKlines,
  getPremiumIndexAll,
  getRecentTrades,
  getTicker24,
  getTickersAll,
  getDepthFull,
  getGlobalLs,
  getTopLs,
  getTakerRatio,
  type Candle,
  type DepthFull,
  type Fng,
  type GlobalMcap,
  type RatioPoint,
  type Ticker24,
  type TickerAll,
  type Timeframe,
  type Trade,
} from '@/lib/binance';
import { getCoinMcaps, sumOpenInterest, type OiAgg } from '@/lib/markets';
import { fetchBybitLs, fetchBybitTicker, fetchOkxTicker, type XcLs, type XcTicker } from '@/lib/cross-exchange';
import { buildWhaleFeed, type WhaleFeed } from '@/lib/whale';
import { isNum, useSource, type Src } from '@/lib/conn';
import { useLiquidations, type LiqEvent, type LiqWindow, type WsStatus } from '@/hooks/use-liquidations';
import { useNews, type NewsPayload } from '@/hooks/use-news';
import { fetchMacro, type MacroPayload } from '@/lib/forex';
import { demoCandles, demoDepthFull, demoOverview, demoRatios, demoTicker, demoTrades, demoWhaleFeed } from '@/lib/demo';
import { isStablePair } from '@/lib/format';

/** 6 aset utama untuk agregat OI (cakupan diungkap di UI). */
export const OI_CORE = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'];

/** Agregat OI demo (deterministik) — bentuk identik sumOpenInterest. */
function demoOiAgg(): OiAgg {
  const per = new Map<string, { base: number; usd: number }>();
  let usd = 0;
  let covered = 0;
  for (const m of demoOverview().movers) {
    if (!OI_CORE.includes(m.symbol) || !(m.lastPrice > 0)) continue;
    per.set(m.symbol, { base: m.oiUsd / m.lastPrice, usd: m.oiUsd });
    usd += m.oiUsd;
    covered += 1;
  }
  return { usd, covered, requested: OI_CORE.length, perSymbol: per };
}

export type LsTf = '15m' | '1h' | '4h' | '1d';
export const LS_TFS: LsTf[] = ['15m', '1h', '4h', '1d'];

export function useCryptoPage(demo: boolean) {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [lsTf, setLsTf] = useState<LsTf>('1h');
  const demoRef = useRef(demo);
  useEffect(() => {
    demoRef.current = demo;
  }, [demo]);

  // ---------- sumber pasar ----------
  const tickers = useSource<TickerAll[]>(
    async () => {
      if (demoRef.current) {
        return demoOverview().movers.map((m) => ({
          symbol: m.symbol,
          lastPrice: m.lastPrice,
          changePct: m.changePct,
          quoteVolume: m.quoteVolume,
          high: m.lastPrice * 1.01,
          low: m.lastPrice * 0.99,
        }));
      }
      return getTickersAll();
    },
    30_000,
    `tickers|${demo}`,
  );
  const premiumAll = useSource<Record<string, number>>(
    async () => {
      if (demoRef.current) {
        const rec: Record<string, number> = {};
        for (const m of demoOverview().movers) rec[m.symbol] = m.funding;
        return rec;
      }
      return getPremiumIndexAll();
    },
    60_000,
    `premium|${demo}`,
  );
  const global = useSource<GlobalMcap>(
    async () => (demoRef.current ? demoOverview().global : getGlobalMcap()),
    120_000,
    `global|${demo}`,
  );
  const fng = useSource<Fng | null>(
    async () =>
      demoRef.current ? { value: 23, label: 'Extreme Fear', time: Date.now() } : getFng(),
    600_000,
    `fng|${demo}`,
    { isEmpty: (d) => d === null },
  );
  const mcaps = useSource<Map<string, import('@/lib/markets').CoinMcap>>(
    async () => {
      if (demoRef.current) {
        const demoCaps: Record<string, number> = {
          BTC: 1.87e12,
          ETH: 412e9,
          SOL: 101e9,
          BNB: 102e9,
          XRP: 129e9,
          DOGE: 31e9,
        };
        const m = new Map<string, import('@/lib/markets').CoinMcap>();
        let rank = 1;
        for (const [k, v] of Object.entries(demoCaps)) {
          m.set(k, { symbol: k, name: k, marketCap: v, rank, price: null });
          rank += 1;
        }
        return m;
      }
      return getCoinMcaps();
    },
    300_000,
    `mcaps|${demo}`,
  );

  const tickersRef = useRef<TickerAll[] | null>(null);
  useEffect(() => {
    tickersRef.current = tickers.data;
  }, [tickers.data]);

  const oiAgg = useSource<OiAgg>(
    async () => {
      if (demoRef.current) return demoOiAgg();
      const px = (sym: string): number | null => {
        const t = tickersRef.current?.find((x) => x.symbol === sym);
        return t && isNum(t.lastPrice) && t.lastPrice > 0 ? t.lastPrice : null;
      };
      return sumOpenInterest(OI_CORE, px);
    },
    120_000,
    // tunggu ticker siap: key berganti saat harga tersedia → fetch segar
    tickers.data && tickers.data.length > 0 ? `oi-ready|${demo}` : `oi-wait|${demo}`,
    { isEmpty: (d) => d.covered === 0 },
  );

  // ---------- simbol aktif ----------
  const ticker1 = useSource<Ticker24>(
    async () => {
      if (demoRef.current) return demoTicker(demoCandles(symbol, '15m', 300));
      return getTicker24(symbol);
    },
    10_000,
    `t1|${symbol}|${demo}`,
  );
  const depth = useSource<DepthFull>(
    async () => {
      if (demoRef.current) return demoDepthFull(symbol);
      return getDepthFull(symbol, 50);
    },
    5_000,
    `depth|${symbol}|${demo}`,
  );
  const trades = useSource<Trade[]>(
    async () => {
      if (demoRef.current) return demoTrades(symbol);
      return getRecentTrades(symbol, 40);
    },
    5_000,
    `trades|${symbol}|${demo}`,
  );
  const candles15 = useSource<Candle[]>(
    async () => {
      if (demoRef.current) return demoCandles(symbol, '15m', 200);
      return getKlines(symbol, '15m', 200);
    },
    60_000,
    `c15|${symbol}|${demo}`,
  );

  // ---------- long vs short ----------
  const lsTop = useSource<RatioPoint[]>(
    async () => (demoRef.current ? demoRatiosWrap() : getTopLs(symbol, lsTf as Timeframe, 100)),
    60_000,
    `ls-top|${symbol}|${lsTf}|${demo}`,
  );
  const lsGlobal = useSource<RatioPoint[]>(
    async () => (demoRef.current ? demoRatiosWrap(1.6) : getGlobalLs(symbol, lsTf as Timeframe, 100)),
    60_000,
    `ls-global|${symbol}|${lsTf}|${demo}`,
  );
  const lsTaker = useSource<RatioPoint[]>(
    async () => (demoRef.current ? demoRatiosWrap(1.02) : getTakerRatio(symbol, lsTf as Timeframe, 100)),
    60_000,
    `ls-taker|${symbol}|${lsTf}|${demo}`,
  );

  // ---------- lintas exchange ----------
  const bybit = useSource<XcTicker>(
    async () => (demoRef.current ? demoXc('BYBIT') : fetchBybitTicker(symbol)),
    60_000,
    `xc-bybit|${symbol}|${demo}`,
  );
  const okx = useSource<XcTicker>(
    async () => (demoRef.current ? demoXc('OKX') : fetchOkxTicker(symbol)),
    60_000,
    `xc-okx|${symbol}|${demo}`,
  );
  const bybitLs = useSource<XcLs>(
    async () => {
      if (demoRef.current) return { source: 'BYBIT' as const, symbol, buyPct: 58.3, sellPct: 41.7, ratio: 1.398, ts: Date.now() };
      return fetchBybitLs(symbol, lsTf === '15m' ? '15min' : lsTf);
    },
    60_000,
    `xc-ls|${symbol}|${lsTf}|${demo}`,
  );

  // ---------- whale ----------
  const hasPrices = (tickers.data ?? []).some((x) => x.symbol === 'BTCUSDT');
  const whale = useSource<WhaleFeed>(
    async () => {
      if (demoRef.current) return demoWhaleFeed();
      const tk = tickersRef.current ?? [];
      const btc = tk.find((t) => t.symbol === 'BTCUSDT')?.lastPrice ?? null;
      const eth = tk.find((t) => t.symbol === 'ETHUSDT')?.lastPrice ?? null;
      return buildWhaleFeed(isNum(btc) ? btc : null, isNum(eth) ? eth : null, 60);
    },
    60_000,
    `whale|${hasPrices ? 'ready' : 'wait'}|${demo}`,
    { isEmpty: (d) => d.txs.length === 0 },
  );

  // ---------- likuidasi & berita ----------
  const liq = useLiquidations('ALL', demo);
  const news = useNews(demo);
  const macro = useSource<MacroPayload>(
    () => fetchMacro(demo),
    300_000,
    `macro|${demo}`,
    { isEmpty: (d) => d.rows.length === 0 },
  );

  // ---------- derivasi ----------

  /** Baris instrumen: ticker + funding + OI (utama) + mcap (CoinGecko).
   *  Stablecoin disembunyikan — bukan instrumen spekulatif. */
  const instruments = useMemo(() => {
    const tk = tickers.data ?? [];
    const oi = oiAgg.data?.perSymbol;
    const cap = mcaps.data;
    const fund = premiumAll.data;
    return tk
      .filter((t) => !isStablePair(t.symbol))
      .filter((t) => isNum(t.lastPrice) && t.lastPrice > 0)
      .map((t) => {
        const base = t.symbol.replace(/USDT$/, '');
        return {
          symbol: t.symbol,
          base,
          price: t.lastPrice,
          changePct: t.changePct,
          volumeUsd: t.quoteVolume,
          high: t.high,
          low: t.low,
          funding: fund && isNum(fund[t.symbol]) ? (fund[t.symbol] as number) : null,
          oiUsd: oi?.get(t.symbol)?.usd ?? null,
          mcapUsd: cap?.get(base)?.marketCap ?? null,
          capRank: cap?.get(base)?.rank ?? null,
        };
      });
  }, [tickers.data, premiumAll.data, oiAgg.data, mcaps.data]);

  const markPrice = ticker1.data && isNum(ticker1.data.lastPrice) && ticker1.data.lastPrice > 0 ? ticker1.data.lastPrice : null;

  /** Persentase long/short dari rasio R: long% = R/(1+R)×100. */
  const lsPct = (r: number | null): { longPct: number | null; shortPct: number | null } => {
    if (r === null || !(r > 0) || !isNum(r)) return { longPct: null, shortPct: null };
    const longPct = (r / (1 + r)) * 100;
    return { longPct, shortPct: 100 - longPct };
  };

  const lastRatio = (s: RatioPoint[]): number | null => {
    const last = s[s.length - 1];
    return last && isNum(last.ratio) && last.ratio > 0 ? last.ratio : null;
  };

  const btcPrice = instruments.find((i) => i.symbol === 'BTCUSDT')?.price ?? null;
  const ethPrice = instruments.find((i) => i.symbol === 'ETHUSDT')?.price ?? null;

  // F&G bisa null (sumber mati) — tidak pernah diganti angka
  const sentimentLabel: string | null = useMemo(() => {
    if (!fng.data) return null;
    const v = fng.data.value;
    if (!isNum(v)) return null;
    if (v < 25) return 'EXTREME TAKUT';
    if (v < 45) return 'TAKUT';
    if (v < 55) return 'NETRAL';
    if (v < 75) return 'SERAKAH';
    return 'EXTREME SERAKAH';
  }, [fng.data]);

  return {
    demo,
    symbol,
    setSymbol,
    lsTf,
    setLsTf,
    tickers,
    premiumAll,
    global,
    fng,
    mcaps,
    oiAgg,
    ticker1,
    depth,
    trades,
    candles15,
    lsTop,
    lsGlobal,
    lsTaker,
    bybit,
    okx,
    bybitLs,
    whale,
    liq: liq as { windows: LiqWindow[]; feed: LiqEvent[]; status: WsStatus; openedAt: number; events: LiqEvent[] },
    news,
    macro,
    instruments,
    markPrice,
    btcPrice,
    ethPrice,
    lsPct,
    lastRatio,
    sentimentLabel,
  };
}

// wrapper demo L/S (seed berbeda per TF agar variasi)
function demoRatiosWrap(base = 2.1): RatioPoint[] {
  return demoRatios(base, Math.round(base * 100), 100);
}

function demoXc(source: 'BYBIT' | 'OKX'): XcTicker {
  return {
    source,
    symbol: 'BTCUSDT',
    lastPrice: source === 'BYBIT' ? 97431.5 : 97462.2,
    fundingRate: source === 'BYBIT' ? 0.000098 : 0.000105,
    oiUsd: source === 'BYBIT' ? 9.1e9 : 5.4e9,
    volumeUsd: source === 'BYBIT' ? 12.4e9 : null,
    ts: Date.now(),
  };
}
