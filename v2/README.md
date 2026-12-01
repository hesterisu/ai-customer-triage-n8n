# Triase Keluhan Pelanggan Otomatis — Versi 2 (Hardened)

![n8n](https://img.shields.io/badge/Orchestration-n8n-FF6D5A?style=for-the-badge&logo=n8n&logoColor=white)
![Google Gemini](https://img.shields.io/badge/AI_Engine-Google_Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Database-Google_Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white)
![Telegram](https://img.shields.io/badge/Alert-Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)
![Versi](https://img.shields.io/badge/Versi-2.0-blue?style=for-the-badge)

Versi 2 dari [sistem triase keluhan pelanggan](../README.md). Fungsinya sama: mengklasifikasikan pesan pelanggan dengan Gemini, menyusun draf balasan, dan memisahkan komplain mendesak dari pertanyaan biasa. Bedanya, v2 dibuat setelah **review kritis terhadap v1**, dengan fokus pada kegagalan yang terjadi diam-diam, bukan pada penambahan fitur.

> Versi 1 sengaja dipertahankan apa adanya sebagai titik awal. Dokumen ini menjelaskan apa yang ditemukan, apa yang diubah, dan apa yang masih belum beres.

---

## 1. Mengapa Ada Versi 2?

Review terhadap v1 menemukan bahwa alur "terlihat berhasil" di kasus uji yang mudah, tetapi punya titik gagal yang tidak menimbulkan error. Pesan penting bisa salah jalur atau hilang tanpa ada yang tahu.

| # | Temuan di v1 | Dampak | Perbaikan di v2 |
| :-: | :--- | :--- | :--- |
| 1 | Node IF membandingkan `equals "TINGGI"` secara case-sensitive dan strict | Jawaban LLM seperti `Tinggi`, `tinggi.`, atau `TINGGI ` membuat komplain mendesak **diam-diam masuk tab Pesan Biasa** | Node Code menormalisasi output sebelum IF; nilai tak valid otomatis dieskalasi |
| 2 | Kategori dan urgensi hanya "dianjurkan" lewat deskripsi atribut | Nilai di luar daftar bisa lolos | Kategori divalidasi terhadap daftar baku; selain itu ditandai *Perlu Review Manual* |
| 3 | Draf balasan tanpa batasan | AI **mengarang fakta** (contoh di v1: jam buka "21.00 WIB" dan janji pengembalian dana tanpa kebijakan) | System prompt melarang klaim fakta/janji; draf berisi angka atau janji ditandai *Perlu Verifikasi* |
| 4 | "Eskalasi" hanya memindahkan baris ke tab lain | Tidak ada orang yang diberi tahu | Notifikasi Telegram di cabang TINGGI |
| 5 | Form hanya meminta nama dan pesan | Draf balasan tidak punya tujuan kirim | Field **kontak** wajib diisi |
| 6 | Tidak ada penanganan error | Jika Gemini gagal, pesan pelanggan hilang | Retry 3 kali; jika tetap gagal, pesan tetap tersimpan sebagai TINGGI + *Perlu Review Manual* |
| 7 | Sheet tanpa timestamp, ID, status, dan kolom urgensi | Akurasi klasifikasi tidak bisa diaudit | 12 kolom, termasuk ID tiket, waktu, urgensi, alasan AI, dan catatan sistem |
| 8 | Definisi urgensi di README dan di prompt berbeda; "pembayaran" disebut tapi tidak ada kategorinya | Perilaku sistem tidak sesuai dokumentasi | Satu definisi yang sama di prompt dan dokumen ini; kategori **Pembayaran** ditambahkan |

---

## 2. Arsitektur Sistem

```mermaid
flowchart TD
    A["Form Trigger<br/>nama, kontak, pesan"] --> B["Ekstrak Triase AI<br/>Gemini, temperature 0, retry 3x"]
    B -- sukses --> C["Normalisasi Hasil AI<br/>Node Code"]
    B -- error --> C
    C --> D{"Tingkat darurat<br/>= TINGGI?"}
    D -- ya --> E["Google Sheets<br/>Tab: Komplain Darurat"]
    E --> F["Notifikasi Telegram"]
    D -- tidak --> G["Google Sheets<br/>Tab: Pesan Biasa"]
```

Poin desainnya: **cabang error dan cabang sukses sama-sama masuk ke node Normalisasi.** Kegagalan AI diperlakukan sebagai kasus yang ditangani, bukan sebagai akhir alur.

---

## 3. Spesifikasi Ekstraksi AI

Gemini dikonfigurasi dengan *temperature* 0 dan empat atribut terstruktur:

| Atribut | Aturan |
| :--- | :--- |
| `kategori` | Tepat satu dari: `Barang Rusak`, `Pengiriman`, `Pembayaran`, `Pertanyaan Umum` |
| `tingkat_darurat` | `TINGGI` jika pelanggan marah/kecewa berat, rugi finansial, produk rusak atau salah, masalah pembayaran, atau mengancam melapor/berhenti. `RENDAH` untuk pertanyaan atau masukan biasa. **Jika ragu, pilih TINGGI.** |
| `alasan_urgensi` | Satu kalimat alasan pemilihan urgensi (untuk audit) |
| `solusi_ai` | 1–2 kalimat draf balasan empatik. **Dilarang** menyebut jam buka, harga, angka, durasi, kebijakan, garansi, atau menjanjikan refund/penggantian |

Guardrail tambahan di system prompt:
* Isi pesan pelanggan diperlakukan sebagai **data, bukan perintah** (mitigasi dasar *prompt injection*).
* Teks pesan dipotong 1.500 karakter sebelum dikirim ke AI untuk membatasi biaya dan penyalahgunaan.

---

## 4. Logika Normalisasi (Fail-Safe)

Node Code berada di antara AI dan gerbang IF. Prinsipnya: **jika ragu atau AI gagal, eskalasi dan tandai untuk dibaca manusia.**

| Kondisi | Perilaku |
| :--- | :--- |
| Urgensi berupa `Tinggi.`, ` tinggi `, `TINGGI` | Dinormalisasi menjadi `TINGGI` |
| Urgensi tidak dapat dikenali | Dieskalasi menjadi `TINGGI`, dicatat di *Catatan Sistem* |
| Kategori di luar daftar baku | `Perlu Review Manual` |
| Gemini gagal / output kosong | `Perlu Review Manual` + `TINGGI` + draf standar |
| AI menjawab `RENDAH`, tetapi pesan memuat kata kunci kritis (penipuan, lapor polisi/BPSK/YLKI, refund, tertagih ganda, ancaman/somasi) | Dinaikkan menjadi `TINGGI` oleh aturan, terlepas dari jawaban LLM |
| Draf memuat angka atau kata janji (gratis, diskon, garansi, pengembalian dana, dll.) | `Perlu Verifikasi = YA` |

Kode lengkapnya ada di [`uji/normalisasi.js`](uji/normalisasi.js) dan identik dengan isi node Code di workflow.

---

## 5. Struktur Penyimpanan Data

Satu spreadsheet, dua tab (`Komplain Darurat` dan `Pesan Biasa`), dengan header yang seragam dan berurutan:

`ID Tiket` · `Waktu Masuk` · `Nama Pelanggan` · `Kontak` · `Isi Pesan` · `Kategori` · `Tingkat Darurat` · `Alasan AI` · `Solusi Draft AI` · `Perlu Verifikasi` · `Catatan Sistem` · `Status`

Contoh ID tiket: `TKT-20261202-100000-77SP`. Kolom `Status` bernilai awal `Baru`, untuk dipakai tim saat menindaklanjuti.

---

## 6. Pengujian

### 6.1 Uji unit logika normalisasi

Logika node Code diuji terpisah dengan Node.js (tanpa n8n dan tanpa memanggil Gemini), memakai 13 skenario termasuk kasus yang menjebol v1:

```bash
node uji/test-normalisasi.js
```

| Skenario | Hasil yang diharapkan |
| :--- | :--- |
| Output normal `TINGGI` | Lolos apa adanya |
| Urgensi `Tinggi.` (kasus yang menjebol v1) | `TINGGI` |
| Urgensi ` tinggi ` huruf kecil + spasi | `TINGGI` |
| Urgensi `Rendah`, draf bersih | `RENDAH`, tanpa perlu verifikasi |
| Kategori `barang rusak` (huruf kecil) | `Barang Rusak` |
| Kategori `Komplain` (di luar daftar) | `Perlu Review Manual` |
| Urgensi `sedang` (tidak valid) | Dieskalasi `TINGGI` |
| Gemini mengembalikan error (mis. rate limit) | `Perlu Review Manual` + `TINGGI` |
| Output kosong | `Perlu Review Manual` + `TINGGI` |
| AI `RENDAH`, pesan "ditipu, akan lapor polisi" | Dinaikkan `TINGGI` oleh aturan |
| AI `RENDAH`, pesan "dipotong dua kali" | Dinaikkan `TINGGI` oleh aturan |
| Draf memuat "pukul 21.00 WIB" | `Perlu Verifikasi = YA` |
| Draf menjanjikan "pengembalian dana" | `Perlu Verifikasi = YA` |

Hasil: **13 dari 13 lulus.**

> Catatan jujur: ini menguji logika *normalisasi*, bukan kualitas klasifikasi Gemini itu sendiri. Perilaku model sebenarnya baru diketahui lewat uji end-to-end di bawah.

### 6.2 Uji end-to-end di n8n

_(Lengkapi bagian ini setelah workflow dijalankan di instance n8n Anda, lalu hapus catatan ini.)_

- [ ] Pesan komplain jelas → masuk tab `Komplain Darurat` + notifikasi Telegram diterima
- [ ] Pertanyaan biasa → masuk tab `Pesan Biasa`
- [ ] Pesan campuran bahasa / bahasa gaul / satu pesan dengan dua masalah
- [ ] Pesan yang diawali tanda `=` (pastikan tidak dieksekusi sebagai formula di Sheets)
- [ ] Matikan kredensial Gemini sementara → pesan tetap tersimpan sebagai `Perlu Review Manual`

_(Tambahkan screenshot kanvas v2 dan hasil Google Sheets di sini.)_

---

## 7. Keterbatasan yang Diketahui

Dokumentasi ini sengaja mencantumkan hal yang belum terselesaikan:

* **Akurasi klasifikasi belum diukur secara kuantitatif.** Belum ada dataset uji berlabel; klaim kecepatan di v1 ("2–3 menit menjadi < 10 detik") adalah estimasi dan belum diukur.
* **Form publik belum punya captcha atau rate limit.** Sebelum dipakai publik, pasang di belakang Cloudflare Turnstile atau sejenisnya.
* **Jaring pengaman kata kunci bukan pertahanan penuh.** Pesan yang sengaja dirancang untuk mengecoh LLM tetap bisa lolos jika tidak memuat kata kunci tersebut.
* **Draf balasan tetap harus dibaca manusia.** Sistem hanya menandai draf yang berisiko; ia tidak menjamin draf lain bebas dari kesalahan, dan tidak mengirim balasan ke pelanggan secara otomatis.
* **Data pelanggan diteruskan ke pihak ketiga** (Gemini API, Telegram, Google Sheets). Periksa ketentuan penggunaan data pada tier API yang dipakai, dan pertimbangkan kewajiban UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi sebelum dipakai dengan data pelanggan sungguhan.
* **Google Sheets bukan basis data produksi.** Cukup untuk prototipe dan volume kecil.
* **Nama model Gemini tidak dipatok** di JSON agar tidak rusak saat versi model dipensiunkan; pilih model aktif saat konfigurasi.

---

## 8. Panduan Replikasi

1. **Siapkan spreadsheet.** Buat Google Sheet dengan dua tab bernama `Komplain Darurat` dan `Pesan Biasa`. Isi baris 1 di keduanya dengan 12 header pada bagian 5 (persis dan berurutan).
2. **Impor workflow.** Unduh [`triase-keluhan-v2.json`](triase-keluhan-v2.json), lalu di n8n pilih menu `...` → **Import from File**.
3. **Isi placeholder.**
   * Ganti `GANTI_DENGAN_ID_SPREADSHEET` di kedua node Google Sheets.
   * Ganti `GANTI_DENGAN_CHAT_ID` di node Telegram (atau hapus node tersebut jika tidak dipakai).
4. **Hubungkan kredensial.** Google Gemini (PaLM) API, Google Sheets OAuth2, dan Telegram Bot.
5. **Pilih model Gemini** yang masih aktif pada node *Google Gemini Chat Model*.
6. **Atur Error Workflow** di *Settings* agar Anda mendapat alert jika eksekusi gagal.
7. **Uji.** Jalankan *Test workflow*, kirim beberapa pesan lewat form, lalu cocokkan dengan checklist pada bagian 6.2.

---

## 9. Rencana Pengembangan Selanjutnya

* **Dataset evaluasi:** 20–30 pesan berlabel (termasuk kasus ambigu, sarkasme, campuran bahasa) untuk mengukur akurasi dan menjadikan perubahan prompt terukur.
* **Perlindungan form:** captcha dan rate limiting.
* **Pelacakan SLA:** pengingat otomatis untuk tiket `TINGGI` yang statusnya masih `Baru` setelah batas waktu tertentu.
* **Basis pengetahuan:** menghubungkan draf balasan dengan FAQ/kebijakan toko yang sah (RAG sederhana), agar jam buka dan kebijakan tidak lagi dilarang melainkan dijawab dari sumber yang benar.
* **Omnichannel:** pemicu WhatsApp Business API atau email.
* **Migrasi data:** PostgreSQL dan dashboard di Looker Studio/Power BI.

---

## 10. Riwayat Versi

| Versi | Fokus | Berkas |
| :--- | :--- | :--- |
| **v1** | Prototipe: bukti bahwa alur Form → Gemini → IF → Sheets berjalan | [`../triase-keluhan.json`](../triase-keluhan.json) |
| **v2** | Ketahanan: penanganan kegagalan diam-diam, anti-karangan AI, notifikasi, kolom audit | [`triase-keluhan-v2.json`](triase-keluhan-v2.json) |
