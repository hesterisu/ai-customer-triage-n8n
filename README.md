# Sistem Triase Keluhan Pelanggan Otomatis (AI & n8n)

Proyek ini mengotomasi penyortiran pesan masuk pelanggan menggunakan **n8n** dan **Google Gemini AI**. Sistem mendeteksi tingkat urgensi pesan dan memisahkan jalur penyimpanan antara komplain darurat dan pertanyaan umum secara otomatis.

## Arsitektur & Logika Percabangan Sistem
```mermaid
flowchart TD
    A[Form Keluhan Pelanggan] --> B[AI Analisis Sentimen & Kategori]
    B --> C{Tingkat Darurat = TINGGI?}
    C -- Ya / True --> D[Tab: Komplain Darurat]
    C -- Tidak / False --> E[Tab: Pesan Biasa]
