'use client';

// Orkestrator data pasar: polling tiap 30 detik ke Binance (sisi browser),
// konversi ke faktor, lalu skor komposit. Data liquidasi disuntikkan terpisah
// agar skor ikut segar tiap detik tanpa menaikkan beban request REST.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type LiqWindowAgg,
} from '@/lib/algorithm';
import type {
  Candle,
  DepthSummary,
  FundingPoint,
  OiPoint,
  PremiumIndex,
  RatioPoint,
  Ticker24,
  Timeframe,
} from '@/lib/binance';
import {
  getDepthSummary,
  getFundingHistory,
  getKlines,
  getOiHistory,
  getPremiumIndex,
  getTakerRatio,
  getTicker24,
  getTopLs,
  getGlobalLs,
  oiLookback,
} from '@/lib/binance';
import {
  demoCandles,
  demoDepth,
  demoFunding,
  demoOi,
  demoPremium,
  demoRatios,
  demoTicker,
} from '@/lib/demo';

export const REFRESH_S = 30;

export interface MarketSnapshot {
  symbol: string;
  tf: Timeframe;
  candles: Candle[];
  ticker: Ticker24 | null;
  premium: PremiumIndex | null;
  fundingHist: FundingPoint[];
  oiHist: OiPoint[];
  topLs: RatioPoint[];
  globalLs: RatioPoint[];
  taker: RatioPoint[];
  depth: DepthSummary | null;
  inputs: Partial<Record<FactorId, FactorInput>>;
  errors: string[];
  fetchedAt: number;
}

export function useMarketData(symbol: string, tf: Timeframe, demo: boolean, liqAgg: LiqWindowAgg | undefined) {
  const [snap, setSnap] = useState<MarketSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshIn, setRefreshIn] = useState(REFRESH_S);
  const [manualTick, setManualTick] = useState(0);
  const fetchSeq = useRef(0);
  const mountKeyRef = useRef<string | null>(null);

  const fetchAll = useCallback(async () => {
    const seq = ++fetchSeq.current;
    if (demo) {
      const candles = demoCandles(symbol, tf);
      const fundingHist = demoFunding();
      const oiHist = demoOi(symbol, tf);
      const inputs: Partial<Record<FactorId, FactorInput>> = {
        momentum: momentumFactor(candles),
        taker: takerFactor(demoRatios(1.02, 51)),
        book: bookFactor(demoDepth()),
        funding: fundingFactor(demoPremium(candles).lastFundingRate, fundingHist),
        oi: oiFactor(oiHist, candles, oiLookback(tf)),
        topLS: lsFactor('topLS', demoRatios(2.1, 61)),
        globalLS: lsFactor('globalLS', demoRatios(1.6, 71)),
      };
      setSnap({
        symbol,
        tf,
        candles,
        ticker: demoTicker(candles),
        premium: demoPremium(candles),
        fundingHist,
        oiHist,
        topLs: demoRatios(2.1, 61),
        globalLs: demoRatios(1.6, 71),
        taker: demoRatios(1.02, 51),
        depth: demoDepth(),
        inputs,
        errors: [],
        fetchedAt: Date.now(),
      });
      setLoading(false);
      return;
    }
    const errs: string[] = [];
    const grab = async <T,>(label: string, p: Promise<T>): Promise<T | null> => {
      try {
        return await p;
      } catch (e) {
        errs.push(`${label}: ${(e as Error).message.slice(0, 120)}`);
        return null;
      }
    };
    const [candles, ticker, premium, fundingHist, oiHist, topLs, globalLs, taker, depth] = await Promise.all([
      grab('Kandil', getKlines(symbol, tf, 300)),
      grab('Ticker 24 jam', getTicker24(symbol)),
      grab('Funding', getPremiumIndex(symbol)),
      grab('Riwayat funding', getFundingHistory(symbol, 90)),
      grab('Open interest', getOiHistory(symbol, tf, 100)),
      grab('Top trader L/S', getTopLs(symbol, tf, 100)),
      grab('Akun global L/S', getGlobalLs(symbol, tf, 100)),
      grab('Taker beli/jual', getTakerRatio(symbol, tf, 100)),
      grab('Order book', getDepthSummary(symbol)),
    ]);
    if (seq !== fetchSeq.current) return; // respons basi (simbol/TF sudah berganti)

    const inputs: Partial<Record<FactorId, FactorInput>> = {};
    if (candles) inputs.momentum = momentumFactor(candles);
    if (taker) inputs.taker = takerFactor(taker);
    if (depth) inputs.book = bookFactor(depth);
    if (premium && fundingHist) inputs.funding = fundingFactor(premium.lastFundingRate, fundingHist);
    if (candles && oiHist) inputs.oi = oiFactor(oiHist, candles, oiLookback(tf));
    if (topLs) inputs.topLS = lsFactor('topLS', topLs);
    if (globalLs) inputs.globalLS = lsFactor('globalLS', globalLs);

    setSnap({
      symbol,
      tf,
      candles: candles ?? [],
      ticker,
      premium,
      fundingHist: fundingHist ?? [],
      oiHist: oiHist ?? [],
      topLs: topLs ?? [],
      globalLs: globalLs ?? [],
      taker: taker ?? [],
      depth,
      inputs,
      errors: errs,
      fetchedAt: Date.now(),
    });
    setLoading(false);
  }, [symbol, tf, demo]);

  useEffect(() => {
    let alive = true;
    let countdown = REFRESH_S; // fetch pertama lewat boot, lalu tiap 30 dtk
    const iv = setInterval(async () => {
      if (!alive) return;
      countdown -= 1;
      if (countdown <= 0) {
        countdown = REFRESH_S;
        await fetchAll();
      }
      if (alive) setRefreshIn(countdown);
    }, 1000);
    // reset data hanya saat simbol/TF/mode berganti (bukan saat refresh manual)
    const mountKey = `${symbol}|${tf}|${demo}`;
    const boot = setTimeout(() => {
      if (!alive) return;
      if (mountKeyRef.current !== mountKey) {
        mountKeyRef.current = mountKey;
        setSnap(null);
        setLoading(true);
      }
      void fetchAll();
    }, 0);
    return () => {
      alive = false;
      clearInterval(iv);
      clearTimeout(boot);
    };
  }, [symbol, tf, demo, manualTick, fetchAll]);

  const refreshNow = useCallback(() => setManualTick((t) => t + 1), []);

  // Skor dihitung ulang tiap kali data REST atau agregat liquidasi berubah.
  const composite: Composite = useMemo(() => {
    const inputs = { ...(snap?.inputs ?? {}) };
    if (liqAgg) inputs.liq = liqFactor(liqAgg);
    return computeComposite(inputs, tf);
  }, [snap, liqAgg, tf]);

  return { snap, composite, loading, refreshIn, refreshNow };
}

// ---------- Fear & Greed (cache modul 10 menit) ----------
let fngCache: { at: number; value: { value: number; label: string; time: number } | null } | null = null;

export function useFng(demo: boolean) {
  const [fng, setFng] = useState(fngCache?.value ?? null);
  useEffect(() => {
    let alive = true;
    if (demo) {
      const d = { value: 23, label: 'Extreme Fear', time: Date.now() };
      setFng(d);
      return;
    }
    if (fngCache && Date.now() - fngCache.at < 10 * 60_000) {
      setFng(fngCache.value);
      return;
    }
    import('@/lib/binance').then(({ getFng }) =>
      getFng().then((d) => {
        if (!alive) return;
        fngCache = { at: Date.now(), value: d };
        setFng(d);
      }),
    );
    return () => {
      alive = false;
    };
  }, [demo]);
  return fng;
}
