'use client';

// ============================================================
// ORKESTRATOR TERMINAL — satu sumber data untuk semua panel
// ------------------------------------------------------------
// Interval polling bertingkat (semua di sisi browser, endpoint publik):
//   chart  20 dtk : kandil TF aktif (500 bar)
//   fast    5 dtk : order book 20 level + trade terakhir
//   mid    30 dtk : ticker simbol aktif + semua ticker (watchlist/tape)
//   deriv  60 dtk : premium/funding, OI, L/S ratio, taker (TF analisis)
//   slow  150 dtk : riwayat funding 90 titik
//   global 120 dtk: market cap global CoinGecko
//   fng    10 mnt : Fear & Greed (cache modul)
//   berita  5 mnt : /api/news (cache server 5 menit)
//   likuidasi     : WebSocket forceOrder ALL (real-time)
// Skor komposit dihitung ulang tiap perubahan data (memo).
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  bookFactor,
  computeComposite,
  fundingFactor,
  liqFactor,
  lsFactor,
  momentumFactor,
  oiFactor,
  takerFactor,
  type Composite,
  type FactorId,
  type FactorInput,
} from '@/lib/algorithm';
import {
  analysisTf,
  oiLookback,
  type Candle,
  type ChartTf,
  type DepthFull,
  type Fng,
  type FundingPoint,
  type GlobalMcap,
  type OiPoint,
  type PremiumIndex,
  type RatioPoint,
  type Ticker24,
  type TickerAll,
  type Timeframe,
  type Trade,
} from '@/lib/binance';
import {
  getDepthFull,
  getFng,
  getFundingHistory,
  getGlobalMcap,
  getKlines,
  getOiHistory,
  getPremiumIndex,
  getRecentTrades,
  getTicker24,
  getTickersAll,
  getTopLs,
  getGlobalLs,
  getTakerRatio,
  summarizeDepth,
} from '@/lib/binance';
import {
  demoCandles,
  demoDepthFull,
  demoFunding,
  demoOi,
  demoOverview,
  demoPremium,
  demoRatios,
  demoTicker,
  demoTrades,
} from '@/lib/demo';
import { useLiquidations, type LiqEvent, type LiqWindow, type WsStatus } from '@/hooks/use-liquidations';
import { useNews, type NewsPayload } from '@/hooks/use-news';

// ---------- polling helper kecil ----------

function usePoll(fn: () => void, ms: number, key: string | boolean) {
  const ref = useRef<(() => void) | null>(null);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const boot = setTimeout(() => ref.current?.(), 0);
    const iv = setInterval(() => ref.current?.(), ms);
    return () => {
      clearTimeout(boot);
      clearInterval(iv);
    };
  }, [ms, key]);
}

async function grab<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

export interface TerminalState {
  symbol: string;
  tf: ChartTf;
  demo: boolean;
  setSymbol: (s: string) => void;
  setTf: (t: ChartTf) => void;

  candles: Candle[];
  candlesA: Candle[]; // kandil TF analisis (untuk faktor OI)
  ticker: Ticker24 | null;
  tickersAll: TickerAll[];
  depth: DepthFull | null;
  trades: Trade[];
  premium: PremiumIndex | null;
  fundingHist: FundingPoint[];
  oiHist: OiPoint[];
  topLs: RatioPoint[];
  globalLs: RatioPoint[];
  taker: RatioPoint[];
  global: GlobalMcap | null;
  fng: Fng | null;
  news: NewsPayload | null;
  newsLoading: boolean;
  newsError: string | null;

  liq: {
    windows: LiqWindow[];
    feed: LiqEvent[];
    status: WsStatus;
    openedAt: number;
  };

  composite: Composite;
  loadingChart: boolean;
  sourceOk: number;
  sourceTotal: number;
  fetchedAt: number;
}

export function useTerminal(demo: boolean): TerminalState {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [tf, setTf] = useState<ChartTf>('15m');
  // ref agar respons fetch yang resolve setelah mode berubah tidak menimpa data demo/live
  const demoRef = useRef(demo);
  useEffect(() => {
    demoRef.current = demo;
  }, [demo]);

  const [candles, setCandles] = useState<Candle[]>([]);
  const [candlesA, setCandlesA] = useState<Candle[]>([]);
  const [ticker, setTicker] = useState<Ticker24 | null>(null);
  const [tickersAll, setTickersAll] = useState<TickerAll[]>([]);
  const [depth, setDepth] = useState<DepthFull | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [premium, setPremium] = useState<PremiumIndex | null>(null);
  const [fundingHist, setFundingHist] = useState<FundingPoint[]>([]);
  const [oiHist, setOiHist] = useState<OiPoint[]>([]);
  const [topLs, setTopLs] = useState<RatioPoint[]>([]);
  const [globalLs, setGlobalLs] = useState<RatioPoint[]>([]);
  const [taker, setTaker] = useState<RatioPoint[]>([]);
  const [global, setGlobal] = useState<GlobalMcap | null>(null);
  const [fng, setFng] = useState<Fng | null>(null);
  const [loadingChart, setLoadingChart] = useState(true);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [chartFail, setChartFail] = useState(false);
  const [derivFail, setDerivFail] = useState(false);
  const [globalFail, setGlobalFail] = useState(false);

  const atf: Timeframe = analysisTf(tf);
  const liq = useLiquidations('ALL', demo);
  const news = useNews(demo);

  // ---- chart (20 dtk) ----
  usePoll(
    async () => {
      if (demoRef.current) {
        setCandles(demoCandles(symbol, tf, 320));
        setCandlesA(demoCandles(symbol, atf, 120));
        setTicker(demoTicker(demoCandles(symbol, tf, 320)));
        setLoadingChart(false);
        setChartFail(false);
        setFetchedAt(Date.now());
        return;
      }
      const [c, ca, t] = await Promise.all([
        grab(getKlines(symbol, tf, 400)),
        grab(getKlines(symbol, atf, 60)),
        grab(getTicker24(symbol)),
      ]);
      if (demoRef.current) return; // mode berganti saat fetch berjalan → buang
      if (c && c.length) {
        setCandles(c);
        setChartFail(false);
      } else setChartFail(true);
      if (ca && ca.length) setCandlesA(ca);
      if (t) setTicker(t);
      setLoadingChart(false);
      setFetchedAt(Date.now());
    },
    20_000,
    `${symbol}|${tf}|${atf}|${demo}`,
  );

  // ---- fast: order book + trades (5 dtk) ----
  usePoll(
    async () => {
      if (demoRef.current) {
        setDepth(demoDepthFull(symbol));
        setTrades(demoTrades(symbol));
        return;
      }
      const [d, tr] = await Promise.all([grab(getDepthFull(symbol, 20)), grab(getRecentTrades(symbol, 40))]);
      if (demoRef.current) return;
      if (d) setDepth(d);
      if (tr && tr.length) setTrades(tr);
    },
    5_000,
    `${symbol}|${demo}`,
  );

  // ---- mid: semua ticker (30 dtk) ----
  usePoll(
    async () => {
      if (demoRef.current) {
        setTickersAll(
          demoOverview().movers.map((m) => ({
            symbol: m.symbol,
            lastPrice: m.lastPrice,
            changePct: m.changePct,
            quoteVolume: m.quoteVolume,
            high: m.lastPrice * 1.01,
            low: m.lastPrice * 0.99,
          })),
        );
        return;
      }
      const all = await grab(getTickersAll());
      if (demoRef.current) return;
      if (all && all.length) setTickersAll(all);
    },
    30_000,
    `${demo}`,
  );

  // ---- derivatif (60 dtk) ----
  usePoll(
    async () => {
      if (demoRef.current) {
        const cA = demoCandles(symbol, atf, 120);
        setPremium(demoPremium(cA));
        setFundingHist(demoFunding());
        setOiHist(demoOi(symbol, atf));
        setTopLs(demoRatios(2.1, 61));
        setGlobalLs(demoRatios(1.6, 71));
        setTaker(demoRatios(1.02, 51));
        setDerivFail(false);
        return;
      }
      const [p, fh, oi, tl, gl, tk] = await Promise.all([
        grab(getPremiumIndex(symbol)),
        grab(getFundingHistory(symbol, 90)),
        grab(getOiHistory(symbol, atf, 100)),
        grab(getTopLs(symbol, atf, 100)),
        grab(getGlobalLs(symbol, atf, 100)),
        grab(getTakerRatio(symbol, atf, 100)),
      ]);
      if (demoRef.current) return;
      if (p) setPremium(p);
      if (fh && fh.length) setFundingHist(fh);
      if (oi && oi.length) setOiHist(oi);
      if (tl && tl.length) setTopLs(tl);
      if (gl && gl.length) setGlobalLs(gl);
      if (tk && tk.length) setTaker(tk);
      setDerivFail(!p && !oi?.length);
    },
    60_000,
    `${symbol}|${atf}|${demo}`,
  );

  // ---- global + fng (120 dtk / 10 mnt) ----
  usePoll(
    async () => {
      if (demoRef.current) {
        setGlobal(demoOverview().global);
        setGlobalFail(false);
        return;
      }
      const g = await grab(getGlobalMcap());
      if (demoRef.current) return;
      if (g) {
        setGlobal(g);
        setGlobalFail(false);
      } else setGlobalFail(true);
    },
    120_000,
    `${demo}`,
  );
  usePoll(
    async () => {
      if (demoRef.current) {
        setFng({ value: 23, label: 'Extreme Fear', time: Date.now() });
        return;
      }
      const f = await grab(getFng());
      if (demoRef.current) return;
      if (f) setFng(f);
    },
    600_000,
    `${demo}`,
  );

  // ---- skor komposit ----
  const composite: Composite = useMemo(() => {
    const inputs: Partial<Record<FactorId, FactorInput>> = {};
    if (candles.length) inputs.momentum = momentumFactor(candles);
    if (taker.length) inputs.taker = takerFactor(taker);
    if (depth) inputs.book = bookFactor(summarizeDepth(depth));
    if (premium && fundingHist.length) inputs.funding = fundingFactor(premium.lastFundingRate, fundingHist);
    if (oiHist.length && candlesA.length) inputs.oi = oiFactor(oiHist, candlesA, oiLookback(atf));
    if (topLs.length) inputs.topLS = lsFactor('topLS', topLs);
    if (globalLs.length) inputs.globalLS = lsFactor('globalLS', globalLs);
    const liqWin = liq.windows.find((w) => w.key === (atf === '1d' ? '1d' : atf === '4h' ? '4h' : atf === '1h' ? '1h' : '15m'));
    if (liqWin) inputs.liq = liqFactor(liqWin);
    return computeComposite(inputs, atf);
  }, [candles, taker, depth, premium, fundingHist, oiHist, candlesA, topLs, globalLs, liq.windows, atf]);

  const sourceOk =
    8 -
    [
      chartFail,
      !demo && tickersAll.length === 0,
      !demo && depth === null,
      derivFail,
      !demo && oiHist.length === 0,
      !demo && topLs.length === 0,
      globalFail,
      fng === null,
    ].filter(Boolean).length;

  return {
    symbol,
    tf,
    demo,
    setSymbol,
    setTf,
    candles,
    candlesA,
    ticker,
    tickersAll,
    depth,
    trades,
    premium,
    fundingHist,
    oiHist,
    topLs,
    globalLs,
    taker,
    global,
    fng,
    news: news.data,
    newsLoading: news.loading,
    newsError: news.error,
    liq,
    composite,
    loadingChart,
    sourceOk,
    sourceTotal: 8,
    fetchedAt,
  };
}
