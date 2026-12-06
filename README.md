# Skandinavia Project

Terminal data pasar bergaya Bloomberg: crypto, forex, saham, dan kalender ekonomi.
Dibangun dengan Next.js 16 + Tailwind 4. Semua angka dari data publik nyata — tanpa data palsu.

## Halaman

| Route | Isi |
| --- | --- |
| `/` | Dashboard terminal multi-panel (chart, skor, likuidasi WS, watchlist) |
| `/crypto` | Pasar kripto: instrumen, long/short, order book, peta likuidasi, whale, berita |
| `/forex` | Forex & XAUUSD: harga, berita, kalender ekonomi berdampak |
| `/stocks` | Indeks global & IHSG, saham US/IDX, analisis, berita |
| `/scanner` | Scanner skor multi-simbol |
| `/news` | News wire dengan filter kategori |

## Menjalankan

```bash
bun install
bun run dev      # http://localhost:3000
bun run build    # produksi
```

Tanpa environment variable — semua endpoint publik.

## Sumber data

Binance Futures (kandil, OI, funding, likuidasi WS) · CoinGecko · alternative.me (Fear & Greed) · Bybit & OKX · Blockstream/Blockscout (whale on-chain) · Yahoo Finance (saham) · RSS berita.

## Catatan

- Nilai yang tidak tersedia ditampilkan `—`, tidak pernah 0 palsu.
- Riwayat likuidasi tidak ada di REST publik Binance → agregat dihitung sejak halaman dibuka.
- `?demo=1` di URL mana pun → data simulasi dengan badge DEMO.

_Bukan nasihat keuangan._
