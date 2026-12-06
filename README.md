# KriptoTerminal v3 — Terminal Riset Kripto & Saham Institusional

Terminal trading bergaya Bloomberg (Next.js 16 + Tailwind 4) dengan dua pusat data:

| Halaman | Isi |
| --- | --- |
| `/` | Dashboard multi-panel (chart, skor komposit derivatif, likuidasi WS, scanner, berita) |
| `/crypto` | Market Overview · Instrumen · Long vs Short · Order Book & Depth · **Peta Likuidasi (estimasi)** · **Whale on-chain** · Berita |
| `/stocks` | Indeks global (S&P 500, NASDAQ, Dow, FTSE 100, Nikkei 225, **IHSG**) · Instrumen US/IDX · Analisis Teknikal · Berita Saham |
| `/scanner`, `/news`, `/modul/*` | Scanner skor, berita, modul lain |

## Aturan data (tidak bisa dikompromikan)

1. **Nol palsu dilarang** — nilai non-finite/kosong ditampilkan `—`, bukan 0.
2. Setiap sumber bergerak di satu mesin status: `LIVE / TERAKHIR (STALE) / CONNECTING / API ERROR / DATA UNAVAILABLE`, dengan timestamp umur data di setiap seksi.
3. Data sukses terakhir dipertahankan saat poll gagal, tapi **selalu ditandai TERAKHIR + umur**; tidak pernah mengaku realtime.
4. WebSocket (`forceOrder`) auto-reconnect; hanya tampil LIVE bila benar-benar stream.
5. Sumber berbeda tidak dicampur tanpa label sumber + timestamp (Long vs Short lintas exchange).
6. Batasan yang butuh API key ditampilkan sebagai `DATA UNAVAILABLE` + penjelasan — bukan dihilangkan diam-diam.

## Sumber data (semua tanpa API key)

- **Binance Futures publik**: kandil, ticker, OI, funding, L/S, taker, order book, trades, WS likuidasi.
- **CoinGecko**: total mcap, dominansi BTC/ETH, market cap koin.
- **alternative.me**: Fear & Greed.
- **Bybit v5 & OKX v5**: ticker/funding/OI lintas exchange, rasio akun Bybit.
- **Blockstream Esplora**: mempool BTC (whale ≥ $1 jt).
- **Blockscout v2**: tx ETH + public tags (deteksi exchange).
- **Yahoo Finance v8 / Stooq** (via API server sendiri `/api/indices`, `/api/stocks`, `/api/stock-candles`, `/api/stock-news`): indeks & saham US/IDX, kandil harian, RSS berita saham.
- **RSS berita**: Cointelegraph, Decrypt, NewsBTC, BBC, CNBC, MarketWatch + terjemahan judul (LLM, server-side).

## Algoritma (deterministik & anti-bias)

- **Skor komposit 8 faktor** (`lib/algorithm.ts`): semua faktor dinormalisasi z-score → tanh (−1..+1), bobot tetap per timeframe, faktor tanpa data **dikecualikan** (bukan diasumsikan netral) dan bobot dinormalisasi ulang. Kontribusi % tiap faktor dihitung dan faktor kontribusi **terbesar** ditandai.
- **Peta likuidasi (estimasi)** (`lib/heatmap.ts`): bobot posisi = volume kandil nyata; entry ≈ typical price; tier leverage tetap 10×→40%, 25×→30%, 50×→20%, 100×→10%; harga likuidasi = entry×(1±0,995/L); bucket log 0,5%; skala USD dari OI aktif ÷2 per sisi. Klaster dengan **persentase terbesar** ditandai. Ditampilkan sebagai ESTIMASI — bukan data posisi aktual.
- **Skor whale perilaku** (`lib/whale.ts`): 40·|tanh(z nilai)| + 25 (gelombang ≥3 tx/5 mnt) + 20 (HHI top-10 ≥ 0,25) + 30 (alamat exchange ber-tag publik) → ≥60 = SUSPICIOUS; inflow//outflow exchange = WHALE SELL/BUY RISK. Nominal saja tidak pernah jadi dasar badge.

## Mode demo

`?demo=1` di URL mana pun → data simulasi deterministik berbentuk identik, dengan badge `DATA SIMULASI`.

## Menjalankan

```bash
bun install
bun run dev      # http://localhost:3000
bun run build    # produksi (standalone)
bun run start
```

Tidak perlu environment variable — semua endpoint publik.

## Batasan jujur

- Riwayat likuidasi Binance tidak tersedia via REST publik → agregat likuidasi dihitung sejak halaman dibuka.
- Distribusi leverage agregat riil tidak tersedia gratis → peta likuidasi memakai model tetap yang diungkap penuh.
- P/E, EPS, dividend yield tidak tersedia di endpoint publik Yahoo tanpa key → kolom selalu N/A.
- Identitas wallet historis & riwayat wallet memerlukan layanan tagging berbayar → tidak dihitung.
- Deteksi exchange untuk BTC tidak tersedia dari endpoint mempool (tanpa alamat) → badge beli/jual hanya untuk ETH.

_Bukan nasihat keuangan._
