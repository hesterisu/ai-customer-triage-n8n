// Normalisasi & validasi output AI sebelum masuk gerbang prioritas.
// Prinsip: kalau ragu atau AI gagal -> eskalasi (TINGGI) + tandai untuk review manusia.
const form = $('Form Keluhan Pelanggan').first().json;
const out = $json.output || null;
const aiGagal = !!$json.error || !out;
const ai = out || {};
const catatan = [];

const KATEGORI = ['Barang Rusak', 'Pengiriman', 'Pembayaran', 'Pertanyaan Umum'];
const bersih = s => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').trim();
const pesan = String(form.pesan_pelanggan || '').trim();

// 1) Kategori: harus persis salah satu nilai baku
let kategori = KATEGORI.find(k => bersih(k) === bersih(ai.kategori));
if (!kategori) {
  kategori = 'Perlu Review Manual';
  catatan.push(aiGagal ? 'AI gagal/tidak merespons' : 'kategori di luar daftar baku');
}

// 2) Tingkat darurat: toleran terhadap "Tinggi", "tinggi.", " TINGGI " dsb.
const u = String(ai.tingkat_darurat || '').toUpperCase();
let darurat = u.includes('TINGGI') ? 'TINGGI' : (u.includes('RENDAH') ? 'RENDAH' : null);
if (!darurat) {
  darurat = 'TINGGI'; // fail-safe: lebih baik over-eskalasi daripada komplain tertimbun
  if (!aiGagal) catatan.push('tingkat_darurat tidak valid, dieskalasi otomatis');
}

// 3) Jaring pengaman berbasis aturan (tidak bergantung pada LLM)
const KRITIS = [
  /penipu|ditipu|\btipu/i,
  /lapor(kan)?\s*(ke\s*)?(polisi|ylki|bpsk|ojk|kominfo)/i,
  /refund|uang\s*(saya\s*)?kembali/i,
  /(dipotong|terpotong|tertagih|ditagih)\s*(dua|2|ganda)/i,
  /ancam|somasi|pengacara/i
];
if (darurat === 'RENDAH' && KRITIS.some(r => r.test(pesan))) {
  darurat = 'TINGGI';
  catatan.push('dinaikkan oleh aturan kata kunci');
}

// 4) Periksa draf balasan: angka/janji = potensi karangan AI, wajib dicek manusia
let draf = String(ai.solusi_ai || '').replace(/\s+/g, ' ').trim();
if (!draf) {
  draf = 'Mohon maaf atas ketidaknyamanannya. Tim kami akan segera menindaklanjuti pesan Anda.';
  catatan.push('draf AI kosong, memakai draf standar');
}
const beresiko = /\d/.test(draf) || /(rp\b|rupiah|gratis|diskon|garansi|pengembalian dana|penggantian|ganti rugi|refund)/i.test(draf);
if (beresiko) catatan.push('draf memuat angka/janji, verifikasi sebelum dikirim');

const tiketId = 'TKT-' + $now.toFormat('yyyyMMdd-HHmmss') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

return {
  json: {
    tiket_id: tiketId,
    waktu: $now.toFormat('yyyy-MM-dd HH:mm:ss'),
    nama_pelanggan: String(form.nama_pelanggan || '').trim(),
    kontak_pelanggan: String(form.kontak_pelanggan || '').trim(),
    pesan_pelanggan: pesan,
    kategori,
    tingkat_darurat: darurat,
    alasan_ai: String(ai.alasan_urgensi || '').replace(/\s+/g, ' ').trim(),
    solusi_ai: draf,
    perlu_verifikasi: (beresiko || kategori === 'Perlu Review Manual') ? 'YA' : 'TIDAK',
    catatan_sistem: catatan.join('; '),
    status: 'Baru'
  }
};
