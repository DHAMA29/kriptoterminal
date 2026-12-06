// /api/news — agregasi RSS berita (server-side, bebas masalah CORS browser).
// Kategori & dampak ditentukan rule-based deterministik (kata kunci), judul diterjemahkan
// ke Bahasa Indonesia via LLM agar mudah dipahami pemula. Cache memori 5 menit.

import { NextResponse } from 'next/server';
import { demoNewsItems } from '@/lib/demo';
import type { NewsCategory, NewsImpact, NewsItem, NewsPayload, NewsSourceStatus } from '@/lib/news';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60_000;
const MAX_ITEMS = 45;

const FEEDS: { name: string; url: string }[] = [
  { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { name: 'Decrypt', url: 'https://decrypt.co/feed' },
  { name: 'NewsBTC', url: 'https://www.newsbtc.com/feed/' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { name: 'BBC Bisnis', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { name: 'BBC Dunia', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { name: 'CNBC Dunia', url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html' },
  { name: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
];

/** Sumber kripto-native: default kategorinya KRIPTO; sumber umum default MAKRO. */
const CRYPTO_SOURCES = new Set(['Cointelegraph', 'Decrypt', 'NewsBTC', 'CoinDesk']);

// ---------- parsing RSS minimalis (tanpa dependensi) ----------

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
  // urutan penting: buka CDATA dulu (agar isi tidak ikut terhapus),
  // baru buang tag HTML, terakhir decode entitas.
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
      const pubStr = clean(tagContent(b, 'pubDate')) || clean(tagContent(b, 'dc:date'));
      const desc = clean(tagContent(b, 'description')) || clean(tagContent(b, 'content:encoded'));
      const pub = Date.parse(pubStr);
      return { title, link, pub: Number.isFinite(pub) ? pub : Date.now(), desc, source };
    })
    .filter((it) => it.title && it.link);
}

// ---------- klasifikasi rule-based ----------

function esc(w: string): string {
  return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** cocokkan kata utuh (boleh berakhiran s/es/ed/ing) atau frasa. */
function hasWord(t: string, w: string): boolean {
  return new RegExp(`(^|[^a-z])${esc(w)}(s|es|ed|ing)?([^a-z]|$)`, 'i').test(t);
}

function hasAny(t: string, words: string[]): boolean {
  return words.some((w) => hasWord(t, w));
}

const GEO_WORDS = [
  'war', 'gaza', 'israel', 'hamas', 'hezbollah', 'iran', 'iraq', 'syria', 'ukraine', 'russia',
  'putin', 'missile', 'drone', 'ceasefire', 'sanction', 'nuclear', 'taiwan', 'military',
  'attack', 'invasion', 'conflict', 'geopolitic', 'houthi', 'nato', 'airstrike', 'strike',
];

const REG_WORDS = [
  'sec', 'cftc', 'regulat', 'lawsuit', 'court', 'judge', 'sue', 'settlement', 'ban',
  'senate', 'congress', 'legislation', 'enforcement', 'compliance', 'license',
  'parliament', 'ofac', 'money laundering', 'mica',
];

const MACRO_WORDS = [
  'fed', 'federal reserve', 'powell', 'fomc', 'interest rate', 'rate cut', 'rate hike',
  'inflation', 'cpi', 'ppi', 'pce', 'jobs', 'unemployment', 'gdp', 'treasury', 'yield',
  'dollar', 'tariff', 'trade war', 'recession', 'stimulus', 'ecb', 'boj', 'central bank',
  'debt', 'election', 'shutdown', 'china', 'economy', 'economic', 'opec', 'oil',
];

const HIGH_WORDS = [
  'fomc', 'rate cut', 'rate hike', 'interest rate', 'cpi', 'inflation', 'etf', 'liquidat',
  'crash', 'plunge', 'emergency', 'default', 'shutdown', 'halving', 'war', 'missile',
  'strike', 'attack', 'invasion', 'sanction', 'tariff', 'nuclear', 'hack', 'exploit',
  'breach', 'powell', 'fed', 'approval', 'approves',
];

const MED_WORDS = [
  'whale', 'stablecoin', 'tether', 'dominance', 'ecb', 'boj', 'central bank', 'stimulus',
  'tariff', 'sanction', 'ceasefire', 'regulat', 'lawsuit', 'election', 'opec', 'oil', 'gold',
];

function classify(
  title: string,
  desc: string,
  source: string,
): { category: NewsCategory; impact: NewsImpact } {
  const t = `${title} ${desc.slice(0, 200)}`.toLowerCase();
  let category: NewsCategory;
  if (hasAny(t, GEO_WORDS)) category = 'GEOPOLITIK';
  else if (hasAny(t, REG_WORDS)) category = 'REGULASI';
  else if (hasAny(t, MACRO_WORDS)) category = 'MAKRO';
  else category = CRYPTO_SOURCES.has(source) ? 'KRIPTO' : 'MAKRO';

  let impact: NewsImpact;
  if (hasAny(t, HIGH_WORDS)) impact = 'TINGGI';
  else if (category !== 'KRIPTO' || hasAny(t, MED_WORDS)) impact = 'SEDANG';
  else impact = 'RENDAH';
  return { category, impact };
}

// ---------- terjemahan judul (LLM, backend only) ----------

const transCache = new Map<string, string>(); // id berita → judul Indonesia

async function translateTitles(items: NewsItem[]): Promise<void> {
  const pending = items.filter((it) => !transCache.has(it.id)).slice(0, 40);
  if (pending.length === 0) return;

  const sys =
    'Kamu penerjemah berita keuangan profesional. Terjemahkan setiap judul berita ke Bahasa Indonesia yang ringkas dan natural untuk pembaca awam. Pertahankan istilah umum (BTC, ETF, SEC, Fed, CPI, dsb) dan angka. Balas HANYA dengan JSON array berupa [{"i":<nomor>,"t":"<terjemahan>"}] tanpa teks lain.';
  const list = pending.map((it, i) => `${i + 1}. ${it.title}`).join('\n');

  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 45000));
  const run = async (): Promise<void> => {
    const mod = (await import('z-ai-web-dev-sdk')) as unknown as {
      default: {
        create: () => Promise<{
          chat: {
            completions: {
              create: (args: Record<string, unknown>) => Promise<{
                choices?: { message?: { content?: string } }[];
              }>;
            };
          };
        }>;
      };
    };
    const zai = await mod.default.create();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: sys },
        { role: 'user', content: list },
      ],
      thinking: { type: 'disabled' },
    });
    const text = completion.choices?.[0]?.message?.content ?? '';
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start === -1 || end <= start) throw new Error('format jawaban tidak valid');
    const arr = JSON.parse(text.slice(start, end + 1)) as { i: number; t: string }[];
    for (const row of arr) {
      const idx = row.i - 1;
      if (idx >= 0 && idx < pending.length && row.t) {
        transCache.set(pending[idx].id, row.t);
      }
    }
  };
  await Promise.race([run(), timeout]).catch(() => {
    // gagal terjemahan → biarkan judul asli (transparan, tidak menghalangi berita)
  });
}

// ---------- cache & handler ----------

let cache: { at: number; payload: NewsPayload } | null = null;

function demoPayload(): NewsPayload {
  const items = demoNewsItems() as NewsItem[];
  return {
    items,
    sources: FEEDS.map((f) => ({ name: f.name, ok: true, count: 0 })),
    updatedAt: Date.now(),
    translated: items.filter((i) => i.titleId).length,
  };
}

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const demo = url.searchParams.has('demo');
  const force = url.searchParams.has('force');
  if (demo) return NextResponse.json(demoPayload());

  if (!force && cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json(cache.payload);
  }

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

  const sources: NewsSourceStatus[] = results.map((r, i) => ({
    name: FEEDS[i].name,
    ok: r.status === 'fulfilled',
    count: r.status === 'fulfilled' ? r.value.length : 0,
  }));

  const raw = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (raw.length === 0) {
    if (cache) return NextResponse.json(cache.payload);
    return NextResponse.json(
      { items: [], sources, updatedAt: Date.now(), translated: 0 },
      { status: 502 },
    );
  }

  raw.sort((a, b) => b.pub - a.pub);

  // dedupe: (1) judul identik, (2) cerita sama dari sumber berbeda (similarity token
  // Jaccard ≥ 0.55 dalam rentang 12 jam) agar pemula tidak membaca berita ganda.
  const normTokens = (t: string): Set<string> => new Set(t.toLowerCase().match(/[a-z]{3,}/g) ?? []);
  const seen = new Set<string>();
  const kept: RawItem[] = [];
  const keptTokens: Set<string>[] = [];
  for (const r of raw) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (seen.has(key)) continue;
    const toks = normTokens(r.title);
    const dupStory = kept.some((k, i) => {
      if (Math.abs(k.pub - r.pub) > 12 * 3_600_000) return false;
      let inter = 0;
      for (const t of toks) if (keptTokens[i].has(t)) inter += 1;
      if (inter === 0) return false;
      const union = keptTokens[i].size + toks.size - inter;
      // sama cerita bila: overlap besar (Jaccard) ATAU judul pendek hampir seluruhnya
      // terkandung di judul panjang (contoh: versi ringkas dari berita yang sama)
      return inter / union >= 0.55 || inter / Math.min(keptTokens[i].size, toks.size) >= 0.7;
    });
    if (dupStory) continue;
    seen.add(key);
    kept.push(r);
    keptTokens.push(toks);
  }

  const items: NewsItem[] = [];
  for (const r of kept) {
    const { category, impact } = classify(r.title, r.desc, r.source);
    items.push({
      id: `${r.source}-${r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40)}-${r.pub}`,
      title: r.title,
      titleId: null,
      url: r.link,
      source: r.source,
      category,
      impact,
      publishedAt: r.pub,
      excerpt: r.desc.length > 180 ? `${r.desc.slice(0, 180).trimEnd()}…` : r.desc,
    });
    if (items.length >= MAX_ITEMS) break;
  }

  await translateTitles(items);
  for (const it of items) {
    it.titleId = transCache.get(it.id) ?? it.titleId ?? null;
  }

  const payload: NewsPayload = {
    items,
    sources,
    updatedAt: Date.now(),
    translated: items.filter((i) => i.titleId).length,
  };
  cache = { at: Date.now(), payload };
  return NextResponse.json(payload);
}
