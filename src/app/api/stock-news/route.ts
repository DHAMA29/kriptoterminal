// /api/stock-news — RSS saham (server-side): Yahoo Finance headline per
// ticker utama + MarketWatch + CNBC. Kategori rule-based deterministik:
// EARNINGS / REGULASI / INSIDER / M&A / KORPORAT. Cache 5 menit + stale-serve.

import { NextResponse } from 'next/server';
import { demoStockNews } from '@/lib/demo';
import type { StockNewsItem, StockNewsCat, StockNewsPayload } from '@/lib/stocks';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60_000;
const MAX_ITEMS = 40;

const FEEDS: { name: string; url: string; tickers: string[] }[] = [
  ...['AAPL', 'MSFT', 'NVDA', 'TSLA', 'GOOGL', 'AMZN', 'META', 'BRK-B', 'BBCA.JK', 'BBRI.JK'].map(
    (s) => ({
      name: `Yahoo ${s.replace('.JK', '')}`,
      url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(s)}&region=US&lang=en-US`,
      tickers: [s],
    }),
  ),
  {
    name: 'MarketWatch',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
    tickers: [],
  },
  {
    name: 'CNBC Bisnis',
    url: 'https://www.cnbc.com/id/10001147/device/rss/rss.html',
    tickers: [],
  },
];

// ---------- parsing RSS minimalis (pola sama dengan /api/news) ----------

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function tagContent(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
  return m ? m[1] : '';
}

function clean(s: string): string {
  return decodeEntities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

interface RawItem {
  title: string;
  link: string;
  pub: number;
  desc: string;
  source: string;
  tickers: string[];
}

function parseFeed(xml: string, source: string, tickers: string[]): RawItem[] {
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((b) => {
      const title = clean(tagContent(b, 'title'));
      const link = clean(tagContent(b, 'link')) || clean(tagContent(b, 'guid'));
      const pub = Date.parse(clean(tagContent(b, 'pubDate')) || clean(tagContent(b, 'dc:date')));
      const desc = clean(tagContent(b, 'description'));
      // ticker disebut langsung di judul? (utk feed umum MarketWatch/CNBC)
      const mention = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOGL', 'META'].filter((s) =>
        title.toUpperCase().includes(s),
      );
      return {
        title,
        link,
        pub: Number.isFinite(pub) ? pub : Date.now(),
        desc,
        source,
        tickers: mention.length > 0 ? mention : tickers,
      };
    })
    .filter((it) => it.title && it.link);
}

// ---------- klasifikasi rule-based ----------

function esc(w: string): string {
  return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function hasWord(t: string, w: string): boolean {
  return new RegExp(`(^|[^a-z])${esc(w)}(s|es|ed|ing)?([^a-z]|$)`, 'i').test(t);
}
function hasAny(t: string, words: string[]): boolean {
  return words.some((w) => hasWord(t, w));
}

const EARN = ['earnings', 'revenue', 'profit', 'quarterly results', 'q1', 'q2', 'q3', 'q4', 'guidance', 'eps', 'dividend', 'buyback', 'guidance'];
const REG = ['sec', 'regulator', 'lawsuit', 'antitrust', 'fine', 'probe', 'investigation', 'court', 'ban', 'compliance', 'doj'];
const INSIDER = ['insider', '13f', 'filing', 'stake', 'bought shares', 'sold shares', 'hedge fund', 'activist', 'proxy'];
const MA = ['acquisition', 'acquire', 'merger', 'buyout', 'takeover', 'deal', 'ipo', 'spinoff'];

function classify(title: string, desc: string): StockNewsCat {
  const t = `${title} ${desc.slice(0, 160)}`.toLowerCase();
  if (hasAny(t, EARN)) return 'EARNINGS';
  if (hasAny(t, MA)) return 'M&A';
  if (hasAny(t, INSIDER)) return 'INSIDER';
  if (hasAny(t, REG)) return 'REGULASI';
  return 'KORPORAT';
}

let cache: { at: number; payload: StockNewsPayload } | null = null;

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) return NextResponse.json(demoStockNews());

  const results = await Promise.allSettled(
    FEEDS.map(async (f) => {
      const res = await fetch(f.url, {
        signal: AbortSignal.timeout(9000),
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkandinaviaProject/1.0; +rss)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseFeed(await res.text(), f.name, f.tickers);
    }),
  );

  const sources = results.map((r, i) => ({
    name: FEEDS[i].name,
    ok: r.status === 'fulfilled',
    count: r.status === 'fulfilled' ? r.value.length : 0,
  }));

  const raw = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (raw.length === 0) {
    if (cache) return NextResponse.json({ ...cache.payload, stale: true });
    return NextResponse.json(
      { items: [], sources, updatedAt: Date.now(), stale: true } satisfies StockNewsPayload,
      { status: 502 },
    );
  }

  raw.sort((a, b) => b.pub - a.pub);
  const seen = new Set<string>();
  const items: StockNewsItem[] = [];
  for (const r of raw) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `${r.source}-${key}-${r.pub}`,
      title: r.title,
      url: r.link,
      source: r.source,
      category: classify(r.title, r.desc),
      publishedAt: r.pub,
      tickers: r.tickers,
      excerpt: r.desc.length > 160 ? `${r.desc.slice(0, 160).trimEnd()}…` : r.desc,
    });
    if (items.length >= MAX_ITEMS) break;
  }

  const payload: StockNewsPayload = { items, sources, updatedAt: Date.now(), stale: false };
  cache = { at: Date.now(), payload };
  return NextResponse.json(payload);
}
