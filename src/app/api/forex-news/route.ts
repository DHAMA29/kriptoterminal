// /api/forex-news — RSS forex & makro (server-side): Investing.com Forex
// News + Economic Indicators, Yahoo headline emas (GC=F), MarketWatch
// top stories. Tag rule-based deterministik: GOLD / CRYPTO / USD / MACRO /
// UMUM. Cache 5 menit + stale-serve (pola sama dengan /api/stock-news).

import { NextResponse } from 'next/server';
import { demoForexNews } from '@/lib/demo';
import type { FxNewsItem, FxNewsTag, FxNewsPayload } from '@/lib/forex';

export const dynamic = 'force-dynamic';

const MAX_ITEMS = 40;

const FEEDS: { name: string; url: string }[] = [
  {
    name: 'Investing Forex',
    url: 'https://www.investing.com/rss/news_1.rss',
  },
  {
    name: 'Investing Economic Indicators',
    url: 'https://www.investing.com/rss/news_95.rss',
  },
  {
    name: 'Yahoo Emas (GC=F)',
    url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=GC%3DF&region=US&lang=en-US',
  },
  {
    name: 'MarketWatch',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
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
}

function parseFeed(xml: string, source: string): RawItem[] {
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((b) => {
      const title = clean(tagContent(b, 'title'));
      const link = clean(tagContent(b, 'link')) || clean(tagContent(b, 'guid'));
      const pub = Date.parse(clean(tagContent(b, 'pubDate')) || clean(tagContent(b, 'dc:date')));
      const desc = clean(tagContent(b, 'description'));
      return {
        title,
        link,
        pub: Number.isFinite(pub) ? pub : Date.now(),
        desc,
        source,
      };
    })
    .filter((it) => it.title && it.link);
}

// ---------- klasifikasi rule-based (deterministik) ----------

function classify(title: string, desc: string): FxNewsTag {
  const t = `${title} ${desc.slice(0, 160)}`.toLowerCase();
  if (/\bgold\b|\bxau\b|bullion|emas/.test(t)) return 'GOLD';
  if (/bitcoin|btc|\beth\b|ethereum|crypto|binance|stablecoin/.test(t)) return 'CRYPTO';
  if (
    /\bdollar\b|dolar|\bfed\b|fomc|powell|treasury|inflation|inflasi|\bcpi\b|\bpce\b|payroll|nonfarm|jobs report|\bgdp\b|retail sales|rate cut|rate hike|fed funds|interest rate/.test(
      t,
    )
  )
    return 'USD';
  if (/\becb\b|\bboj\b|\bboe\b|\brba\b|\brbnz\b|\bsnb\b|central bank|bank sentral|yield|bond|obligasi|recession|resesi|tariff|tarif|stimulus|quake|oil|crude|opec/.test(t))
    return 'MACRO';
  return 'UMUM';
}

let cache: { at: number; payload: FxNewsPayload } | null = null;

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  if (url.searchParams.has('demo')) return NextResponse.json(demoForexNews());

  const results = await Promise.allSettled(
    FEEDS.map(async (f) => {
      const res = await fetch(f.url, {
        signal: AbortSignal.timeout(9000),
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkandinaviaProject/1.0; +rss)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseFeed(await res.text(), f.name);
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
      { items: [], sources, updatedAt: Date.now(), stale: true } satisfies FxNewsPayload,
      { status: 502 },
    );
  }

  raw.sort((a, b) => b.pub - a.pub);
  const seen = new Set<string>();
  const items: FxNewsItem[] = [];
  for (const r of raw) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `${r.source}-${key}-${r.pub}`,
      title: r.title,
      url: r.link,
      source: r.source,
      publishedAt: r.pub,
      tag: classify(r.title, r.desc),
      excerpt: r.desc.length > 160 ? `${r.desc.slice(0, 160).trimEnd()}…` : r.desc,
    });
    if (items.length >= MAX_ITEMS) break;
  }

  const payload: FxNewsPayload = { items, sources, updatedAt: Date.now(), stale: false };
  cache = { at: Date.now(), payload };
  return NextResponse.json(payload);
}
