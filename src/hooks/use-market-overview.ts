'use client';

// Indeks pasar halaman utama: harga BTC/ETH, market cap global (CoinGecko),
// funding rata-rata + OI 10 besar (Binance Futures), dan top movers.
// Polling 60 detik sisi browser (endpoint publik, tanpa API key).

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getGlobalMcap,
  getOpenInterestBase,
  getPremiumIndexAll,
  getTickersAll,
  type GlobalMcap,
  type TickerAll,
} from '@/lib/binance';
import { demoOverview } from '@/lib/demo';

export const OVERVIEW_REFRESH_S = 60;

const STABLE_SYMBOLS = new Set([
  'USDCUSDT', 'FDUSDUSDT', 'TUSDUSDT', 'USD1USDT', 'BUSDUSDT',
  'DAIUSDT', 'USDPUSDT', 'USDDUSDT', 'EURIUSDT', 'AEURUSDT',
]);

export interface MoverRow {
  symbol: string;
  lastPrice: number;
  changePct: number;
  quoteVolume: number;
  funding: number | null; // fraksi per 8 jam
  oiUsd: number | null; // notional USD
}

export interface MarketOverview {
  btc: TickerAll | null;
  eth: TickerAll | null;
  global: GlobalMcap | null;
  fundingAvg: number | null;
  oiSum: { value: number; count: number } | null;
  movers: MoverRow[];
  errors: string[];
  fetchedAt: number;
}

export function useMarketOverview(demo: boolean) {
  const [data, setData] = useState<MarketOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshIn, setRefreshIn] = useState(OVERVIEW_REFRESH_S);
  const [manualTick, setManualTick] = useState(0);
  const seqRef = useRef(0);

  const fetchAll = useCallback(async () => {
    const seq = ++seqRef.current;
    if (demo) {
      const d = demoOverview();
      setData({
        btc: { symbol: 'BTCUSDT', ...d.btc },
        eth: { symbol: 'ETHUSDT', ...d.eth },
        global: d.global,
        fundingAvg: d.fundingAvg,
        oiSum: d.oiSum,
        movers: d.movers,
        errors: [],
        fetchedAt: Date.now(),
      });
      setLoading(false);
      return;
    }

    const [tickersRes, premiumRes, globalRes] = await Promise.allSettled([
      getTickersAll(),
      getPremiumIndexAll(),
      getGlobalMcap(),
    ]);
    if (seq !== seqRef.current) return; // respons basi

    const tickers = tickersRes.status === 'fulfilled' ? tickersRes.value : null;
    const premium = premiumRes.status === 'fulfilled' ? premiumRes.value : null;
    const global = globalRes.status === 'fulfilled' ? globalRes.value : null;
    const errs: string[] = [];
    if (tickersRes.status === 'rejected') errs.push('Ticker Binance');
    if (premiumRes.status === 'rejected') errs.push('Funding Binance');
    if (globalRes.status === 'rejected') errs.push('Market cap global');

    const sorted = (tickers ?? [])
      .slice()
      .sort((a, b) => b.quoteVolume - a.quoteVolume)
      // stablecoin pair bukan "pasangan teraktif" yang bermakna bagi pemula
      .filter((t) => !STABLE_SYMBOLS.has(t.symbol));
    const top = sorted.slice(0, 10);
    const oiRes = await Promise.allSettled(top.map((t) => getOpenInterestBase(t.symbol)));
    if (seq !== seqRef.current) return;

    const movers: MoverRow[] = top.map((t, i) => {
      const r = oiRes[i];
      const oiBase = r.status === 'fulfilled' ? r.value : null;
      return {
        symbol: t.symbol,
        lastPrice: t.lastPrice,
        changePct: t.changePct,
        quoteVolume: t.quoteVolume,
        funding: premium && Number.isFinite(premium[t.symbol]) ? premium[t.symbol] : null,
        oiUsd: oiBase !== null ? oiBase * t.lastPrice : null,
      };
    });

    let oiSum: MarketOverview['oiSum'] = null;
    {
      let value = 0;
      let count = 0;
      oiRes.forEach((r, i) => {
        if (r.status === 'fulfilled') {
          value += r.value * top[i].lastPrice;
          count += 1;
        }
      });
      if (count > 0) oiSum = { value, count };
    }

    const fundingVals = movers.map((m) => m.funding).filter((v): v is number => v !== null);
    const fundingAvg =
      fundingVals.length > 0 ? fundingVals.reduce((a, v) => a + v, 0) / fundingVals.length : null;

    const btc = tickers?.find((t) => t.symbol === 'BTCUSDT') ?? null;
    const eth = tickers?.find((t) => t.symbol === 'ETHUSDT') ?? null;
    if (tickers && (!btc || !eth)) errs.push('BTC/ETH ticker');

    setData({ btc, eth, global, fundingAvg, oiSum, movers, errors: errs, fetchedAt: Date.now() });
    setLoading(false);
  }, [demo]);

  useEffect(() => {
    let alive = true;
    let countdown = OVERVIEW_REFRESH_S;
    const iv = setInterval(async () => {
      if (!alive) return;
      countdown -= 1;
      if (countdown <= 0) {
        countdown = OVERVIEW_REFRESH_S;
        await fetchAll();
      }
      if (alive) setRefreshIn(countdown);
    }, 1000);
    const boot = setTimeout(() => {
      void fetchAll();
    }, 0);
    return () => {
      alive = false;
      clearInterval(iv);
      clearTimeout(boot);
    };
  }, [demo, manualTick, fetchAll]);

  const refreshNow = useCallback(() => setManualTick((t) => t + 1), []);

  return { data, loading, refreshIn, refreshNow };
}
