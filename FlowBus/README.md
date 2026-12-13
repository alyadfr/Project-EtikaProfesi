# FlowBus

FlowBus adalah game simulasi naik bus listrik di Medan. Pemain naik K6, transit di Lapangan Merdeka, lalu naik K5 lewat Pintu 3 menuju Tembung.

## Menjalankan proyek

Gunakan Node.js 22.12 atau lebih baru. Dari folder proyek, jalankan perintah berikut.

```sh
npm ci
npm run dev
```

Buka alamat lokal yang ditampilkan di terminal. Jalankan `npm run build` untuk membuat folder `dist` yang bisa dipublikasikan.

## Cara bermain

1. Pilih karakter dan konfirmasi.
2. Tunggu K6 berhenti. Gunakan tombol panah untuk berjalan ke pintu depan, lalu naik.
3. Tekan bel ketika mendekati Lapangan Merdeka. Tunggu pintu terbuka dan turun.
4. Ikuti informasi transit. Bergabung ke antrean K5 dan tunggu giliran untuk naik lewat Pintu 3.
5. Tekan bel saat mendekati Tembung. Turun dan lihat penilaian.

Tombol **Jeda** atau Escape menghentikan permainan. Sesi bisa dilanjutkan dari beranda jika tersimpan di browser. Pemain mendapat modal skor 100. Tiap jenis pelanggaran (memaksa naik, naik sebelum giliran, menyerobot antrean, bel terlalu cepat) mengurangi 20 poin, dihitung sekali per jenis. Skor di bawah 60 langsung masuk halaman kalah. Di halte dan antrean, karakter bisa digerakkan ke empat arah.

## Struktur proyek

| Lokasi | Isi |
| --- | --- |
| `src/App.jsx` | Halaman utama dan tombol permainan |
| `src/components` | Tampilan adegan dan dialog |
| `src/game/state.js` | Alur, waktu animasi, aturan, dan skor |
| `src/game/instructions.js` | Petunjuk dan tombol sesuai tahap |
| `src/game/useGame.js` | Penghubung tampilan dengan keadaan permainan |
| `src/game/sessions.js` | Simpan dan lanjut sesi lewat IndexedDB |
| `src/assets` dan `public` | Ilustrasi, peta, dan sprite |

Ilustrasi mengacu pada desain FlowBus. Bus dan kabin disiapkan sebagai gambar terpisah untuk animasi. Sprite asli tersimpan di `public/sprites-flowbus.png`.
