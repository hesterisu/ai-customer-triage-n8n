# Sistem Triase Keluhan Pelanggan Otomatis (AI Customer Support Triage)

![n8n](https://img.shields.io/badge/Orchestration-n8n-FF6D5A?style=for-the-badge&logo=n8n&logoColor=white)
![Google Gemini](https://img.shields.io/badge/AI_Engine-Google_Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Database-Google_Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white)
![Status](https://img.shields.io/badge/Status-v1_Prototipe-yellow?style=for-the-badge)

Solusi otomasi proses bisnis (*Business Process Automation*) yang mengintegrasikan **n8n**, **Google Gemini AI**, dan **Google Sheets** untuk mengklasifikasikan pesan masuk pelanggan secara otomatis, menyusun draf balasan awal, serta memisahkan jalur eskalasi antara komplain berprioritas tinggi dan pertanyaan umum.

> **📌 Ada Versi 2.** Dokumen ini menjelaskan **v1 (prototipe)**. Setelah review kritis, alur diperkuat di folder [`v2/`](v2/README.md): validasi output AI, penanganan error, pencegahan draf yang mengarang fakta, dan notifikasi Telegram. Daftar temuan dan perbaikannya ada di [tabel perbaikan v2](v2/README.md#1-mengapa-ada-versi-2).

---

## 1. Latar Belakang & Analisis Masalah Bisnis

Pada operasional layanan pelanggan (*Customer Support*) skala berkembang, seluruh pesan yang masuk melalui formulir web umumnya ditumpuk dalam satu antrean tunggal (*First-In, First-Out*). Pola kerja ini menimbulkan tiga masalah operasional utama:
* **Keterlambatan Penanganan Krisis:** Keluhan darurat (seperti barang rusak atau kendala pembayaran) berisiko tertimbun oleh pertanyaan umum, sehingga melanggar *Service Level Agreement* (SLA) dan meningkatkan risiko kehilangan pelanggan (*churn*).
* **Inkonsistensi Kategorisasi:** Penilaian tingkat urgensi secara manual bergantung pada subjektivitas masing-masing staf.
* **Waktu Respons Awal yang Lambat:** Staf harus membaca konteks pesan dan mengetik balasan dasar dari nol untuk setiap tiket yang masuk.

### Dampak Implementasi Sistem
* **Kecepatan Triase (estimasi):** Diperkirakan memangkas waktu penyortiran dan penentuan prioritas tiket dari rata-rata **2–3 menit menjadi < 10 detik** per pesan. Angka ini estimasi dan belum diukur secara sistematis.
* **Pemisahan Otomatis:** Komplain kritis langsung terisolasi di tab khusus untuk ditindaklanjuti tim senior. Pada v1 belum ada notifikasi, sehingga tim perlu memeriksa tab tersebut secara berkala; notifikasi Telegram ditambahkan di [v2](v2/README.md).

---

## 2. Perbandingan Proses Bisnis (As-Is vs. To-Be)

| Aspek Operasional | Proses Manual (*As-Is*) | Proses Otomatis (*To-Be*) |
| :--- | :--- | :--- |
| **Penyortiran Pesan** | Dibaca dan dipilah satu per satu oleh admin | Dianalisis otomatis oleh AI saat formulir dikirim |
| **Penentuan Urgensi** | Subjektif berdasarkan penilaian staf | Terstandarisasi berdasarkan aturan klasifikasi AI |
| **Penyusunan Balasan** | Diketik manual dari awal | Draf balasan sopan otomatis dibuatkan oleh AI |
| **Pencatatan Laporan** | Tercampur dalam satu lembar kerja | Terpisah otomatis ke tab **Komplain Darurat** & **Pesan Biasa** |

---

## 3. Arsitektur Sistem & Logika Percabangan

Sistem menggunakan **Node IF** di n8n sebagai gerbang logika bisnis (*business rule gateway*) untuk mengarahkan data berdasarkan hasil evaluasi sentimen dan urgensi dari LLM.

```mermaid
flowchart TD
    A[Input: n8n Form Trigger<br/>Nama & Pesan Pelanggan] --> B[Information Extractor<br/>Google Gemini Chat Model]
    B --> C{Node IF:<br/>tingkat_darurat == TINGGI?}
    C -- True (Prioritas Tinggi) --> D[Google Sheets<br/>Tab: Komplain Darurat]
    C -- False (Prioritas Normal) --> E[Google Sheets<br/>Tab: Pesan Biasa]
```

---

## 4. Spesifikasi Ekstraksi AI & Aturan Bisnis

Model **Google Gemini** dikonfigurasi dengan *Structured Output* untuk menghasilkan tiga atribut terstruktur dari teks bebas pelanggan:

| Nama Atribut | Tipe Data | Aturan Bisnis & Instruksi Ekstraksi |
| :--- | :--- | :--- |
| `kategori` | `String` | Mengelompokkan topik pesan ke dalam 3 kategori baku: `Barang Rusak`, `Pengiriman`, atau `Pertanyaan Umum`. |
| `tingkat_darurat` | `String` | Bernilai `TINGGI` jika pelanggan menunjukkan kemarahan, kerugian finansial, atau kerusakan produk; bernilai `RENDAH` untuk pertanyaan/masukan umum. |
| `solusi_ai` | `String` | Menghasilkan 1 kalimat draf balasan empatik dan sopan yang siap dikirimkan staf sebagai respons awal. |

---

## 5. Struktur Penyimpanan Data (Google Sheets)

File spreadsheet **Sistem Triase Keluhan AI** dirancang dengan dua lembar kerja (*sheets*) terpisah untuk memudahkan pembagian tugas tim operasional:

1. **Tab `Komplain Darurat`:** Menampung tiket berstatus `TINGGI` yang membutuhkan penanganan segera.
2. **Tab `Pesan Biasa`:** Menampung tiket berstatus `RENDAH` untuk dijawab secara berkala.

Kedua tab menggunakan struktur skema kolom yang seragam:
* `Nama Pelanggan` (Sumber: Form Trigger)
* `Isi Pesan` (Sumber: Form Trigger)
* `Kategori` (Sumber: Gemini AI)
* `Solusi Draft AI` (Sumber: Gemini AI)

---

## 6. Bukti Implementasi & Hasil Pengujian

### Rangkaian Workflow & Percabangan di n8n
![Kanvas Workflow n8n](workflow-triase.png)

### Hasil Pemisahan Data Otomatis di Google Sheets
![Hasil Google Sheets](hasil-triase.png)

---

## 7. Panduan Replikasi Proyek

Untuk menjalankan atau memodifikasi workflow ini di lingkungan n8n Anda sendiri:

1. **Siapkan Spreadsheet:** Buat file Google Sheets baru dengan dua tab bernama `Komplain Darurat` dan `Pesan Biasa`, masing-masing memiliki header kolom: `Nama Pelanggan`, `Isi Pesan`, `Kategori`, dan `Solusi Draft AI`.
2. **Impor Workflow:** Unduh file `triase-keluhan.json` dari repositori ini, buka kanvas n8n, klik menu titik tiga (`...`) di pojok kanan atas, lalu pilih **Import from File**.
3. **Konfigurasi Kredensial:**
   * Masukkan **API Key Google Gemini** (dari Google AI Studio) pada node *Google Gemini Chat Model*.
   * Hubungkan akun Google Anda pada kedua node *Google Sheets* dan arahkan ke dokumen serta nama tab yang sesuai.
4. **Uji Coba:** Klik **Test workflow** dan kirimkan simulasi pesan melalui formulir untuk memverifikasi jalannya percabangan.

---

## 8. Rencana Pengembangan Selanjutnya (*Future Improvements*)

* **Notifikasi Real-Time:** ✅ Sudah diimplementasikan di [v2](v2/README.md) lewat **Telegram** pada cabang `True`. Opsi **Slack** masih terbuka.
* **Integrasi Omnichannel:** Mengganti pemicu formulir web dengan **Webhook WhatsApp Business API** atau **Email Trigger**.
* **Migrasi Basis Data:** Meningkatkan penyimpanan dari Google Sheets ke **PostgreSQL** untuk mendukung volume tiket skala enterprise dan pembuatan dashboard analitik di Looker Studio/Power BI.
