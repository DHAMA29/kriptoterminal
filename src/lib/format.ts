// Util format angka bahasa Indonesia (desimal koma, ribuan titik).

export function fmtNum(v: number, d = 2): string {
  return v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function fmtPrice(v: number): string {
  if (v >= 100) return fmtNum(v, 2);
  if (v >= 1) return fmtNum(v, 3);
  return fmtNum(v, 5);
}

export function fmtPct(v: number, d = 2): string {
  return `${v > 0 ? '+' : ''}${fmtNum(v, d)}%`;
}

/** USD ringkas: T = triliun, M = miliar, jt = juta, rb = ribu. */
export function fmtUsd(v: number, d = 2): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `$${fmtNum(v / 1e12, d)} T`;
  if (a >= 1e9) return `$${fmtNum(v / 1e9, d)} M`;
  if (a >= 1e6) return `$${fmtNum(v / 1e6, Math.max(d - 1, 0))} jt`;
  if (a >= 1e3) return `$${fmtNum(v / 1e3, Math.max(d - 1, 0))} rb`;
  return `$${fmtNum(v, d)}`;
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('id-ID', { hour12: false });
}

/** Jam WIB eksplisit (Asia/Jakarta) — konsisten di semua perangkat. */
export function fmtClockWib(ts: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}

/** Waktu relatif bahasa Indonesia: "baru saja", "5 mnt lalu", "2 j lalu", "3 hr lalu". */
export function fmtRelTime(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return 'baru saja';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} j lalu`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} hr lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleString('id-ID', { hour12: false, dateStyle: 'short', timeStyle: 'short' });
}

/** durasi ms → "2 j 14 m", "5 mnt", "30 dtk" */
export function fmtDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} dtk`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 24) return rm > 0 ? `${h} j ${rm} m` : `${h} j`;
  const d = Math.floor(h / 24);
  return `${d} hr ${h % 24} j`;
}

export const TF_LABEL: Record<string, string> = {
  '15m': '15 menit',
  '1h': '1 jam',
  '4h': '4 jam',
  '1d': '1 hari',
};

/** Zona Fear & Greed dalam bahasa Indonesia (konsisten terminal). */
export function fngZoneId(v: number): string {
  if (v < 25) return 'EXTREME TAKUT';
  if (v < 45) return 'TAKUT';
  if (v < 55) return 'NETRAL';
  if (v < 75) return 'SERAKAH';
  return 'EXTREME SERAKAH';
}

/** Warna zona F&G — hijau serakah, merah takut, amber netral. */
export function fngColor(v: number): string {
  if (v < 25) return '#f6465d';
  if (v < 45) return '#ff8a3d';
  if (v < 55) return '#ffb000';
  if (v < 75) return '#7fd6a4';
  return '#2ebd85';
}

/** Batasi nilai ke rentang [min, max]. */
export function clampNum(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Kuantitas ringkas untuk order book/trades. */
export function fmtQty(v: number): string {
  if (v >= 1000) return fmtNum(v, 0);
  if (v >= 100) return fmtNum(v, 1);
  if (v >= 1) return fmtNum(v, 3);
  return fmtNum(v, 4);
}

/** Label harga singkat: strip simbol pair (BTCUSDT → BTC). */
export function baseAsset(symbol: string): string {
  return symbol.replace(/USDT$/, '').replace(/USD$/, '');
}

/** Pasangan stablecoin — bukan instrumen spekulatif, sembunyikan dari watchlist/tape. */
export function isStablePair(symbol: string): boolean {
  return /^(USDC|FDUSD|TUSD|USD1|BUSD|DAI|USDP|USDD|EURI|AEUR)USDT$/.test(symbol);
}
