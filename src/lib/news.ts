// Tipe & client fetcher untuk agregasi berita (dilayani oleh /api/news).
// Pengelompokan kategori + skor dampak dihitung di server (rule-based, deterministik).

export type NewsCategory = 'MAKRO' | 'GEOPOLITIK' | 'REGULASI' | 'KRIPTO';
export type NewsImpact = 'TINGGI' | 'SEDANG' | 'RENDAH';

export interface NewsItem {
  id: string;
  title: string; // judul asli (umumnya Inggris)
  titleId: string | null; // terjemahan Indonesia (server, via LLM; null bila gagal)
  url: string;
  source: string;
  category: NewsCategory;
  impact: NewsImpact;
  publishedAt: number; // unix ms
  excerpt: string;
}

export interface NewsSourceStatus {
  name: string;
  ok: boolean;
  count: number;
}

export interface NewsPayload {
  items: NewsItem[];
  sources: NewsSourceStatus[];
  updatedAt: number;
  translated: number; // jumlah judul yang berhasil diterjemahkan
}

export const NEWS_CATEGORIES: NewsCategory[] = ['MAKRO', 'GEOPOLITIK', 'REGULASI', 'KRIPTO'];

export async function fetchNews(demo: boolean, signal?: AbortSignal): Promise<NewsPayload> {
  const res = await fetch(`/api/news${demo ? '?demo=1' : ''}`, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as NewsPayload;
}
