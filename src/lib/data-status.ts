// ============================================================
// UTILITAS STATUS DATA (MURNI — TANPA REACT)
// ------------------------------------------------------------
// Dipakai bersama oleh kode CLIENT dan SERVER (API routes). Tidak boleh
// mengimpor react di file ini (server bundle menolak). Hook di conn.ts.
//   live         : poll/fetch sukses — boleh ditampilkan sebagai terkini
//   stale        : poll terakhir GAGAL, data sukses terakhir MASIH
//                  ditampilkan tapi WAJIB disertai umur data (tidak boleh
//                  mengaku realtime). Ekuivalen "DISCONNECTED" utk REST.
//   connecting   : fetch pertama sedang berjalan (belum ada data sama sekali)
//   error        : belum pernah sukses dan fetch gagal → API ERROR
//   empty        : sumber merespons 200 tapi isinya kosong → DATA UNAVAILABLE
// Aturan anti "nol palsu": nilai tidak finite dianggap TIDAK ADA → null;
// UI wajib menampilkan '—', bukan 0.
// ============================================================

export type DataStatus = 'live' | 'stale' | 'connecting' | 'error' | 'empty';

export interface Src<T> {
  data: T | null;
  at: number; // unix ms dari fetch sukses terakhir (0 = belum pernah)
  status: DataStatus;
  error: string | null;
  refresh: () => void;
}

/** true hanya untuk angka finite — pelindung anti "nol palsu". */
export function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Angka → angka finite atau null (untuk .map/.filter sebelum render). */
export function safeNum(v: unknown): number | null {
  return isNum(v) ? v : null;
}

/** Umur data dalam detik (null = belum pernah sukses). */
export function dataAgeSec(at: number, now: number): number | null {
  if (!at) return null;
  return Math.max(0, Math.floor((now - at) / 1000));
}
