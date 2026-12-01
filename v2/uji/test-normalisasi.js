const fs = require('fs');
const path = require('path');
const code = fs.readFileSync(path.join(__dirname, 'normalisasi.js'),'utf8');
const run = (form, json) => {
  const $ = () => ({ first: () => ({ json: form }) });
  const $now = { toFormat: () => '20261202-100000' };
  return new Function('$json','$','$now', code)(json, $, $now).json;
};
const f = (pesan) => ({nama_pelanggan:'Budi', kontak_pelanggan:'0812', pesan_pelanggan:pesan});
const ok = (o)=>({output:{alasan_urgensi:'x', solusi_ai:'Mohon maaf, tim kami akan menindaklanjuti.', ...o}});
const cases = [
 ['Normal TINGGI',            f('Barang pecah!'),        ok({kategori:'Barang Rusak', tingkat_darurat:'TINGGI'}),  {kategori:'Barang Rusak', tingkat_darurat:'TINGGI'}],
 ['"Tinggi." (dulu lolos ke tab biasa)', f('Barang pecah!'), ok({kategori:'Barang Rusak', tingkat_darurat:'Tinggi.'}), {tingkat_darurat:'TINGGI'}],
 ['" tinggi " huruf kecil',   f('x'),                    ok({kategori:'Pengiriman', tingkat_darurat:' tinggi '}), {tingkat_darurat:'TINGGI'}],
 ['Rendah normal',            f('Jam buka?'),            ok({kategori:'Pertanyaan Umum', tingkat_darurat:'Rendah'}), {tingkat_darurat:'RENDAH', perlu_verifikasi:'TIDAK'}],
 ['kategori huruf kecil',     f('x'),                    ok({kategori:'barang rusak', tingkat_darurat:'TINGGI'}), {kategori:'Barang Rusak'}],
 ['kategori ngawur',          f('x'),                    ok({kategori:'Komplain', tingkat_darurat:'RENDAH'}),     {kategori:'Perlu Review Manual', perlu_verifikasi:'YA'}],
 ['urgensi ngawur -> eskalasi', f('x'),                  ok({kategori:'Pengiriman', tingkat_darurat:'sedang'}),   {tingkat_darurat:'TINGGI'}],
 ['AI gagal (error output)',  f('Tolong'),               {error:'429 rate limit'},                               {kategori:'Perlu Review Manual', tingkat_darurat:'TINGGI', perlu_verifikasi:'YA'}],
 ['Output kosong',            f('Tolong'),               {},                                                     {kategori:'Perlu Review Manual', tingkat_darurat:'TINGGI'}],
 ['RENDAH tapi ancam lapor polisi', f('Saya ditipu, akan lapor polisi'), ok({kategori:'Pertanyaan Umum', tingkat_darurat:'RENDAH'}), {tingkat_darurat:'TINGGI'}],
 ['RENDAH tapi tertagih dua kali',  f('Saldo saya dipotong dua kali'),   ok({kategori:'Pembayaran', tingkat_darurat:'RENDAH'}),     {tingkat_darurat:'TINGGI'}],
 ['Draf karangan jam buka',   f('Buka jam berapa?'),     {output:{kategori:'Pertanyaan Umum',tingkat_darurat:'RENDAH',alasan_urgensi:'x',solusi_ai:'Toko buka hingga pukul 21.00 WIB.'}}, {perlu_verifikasi:'YA'}],
 ['Draf janji refund',        f('Rusak'),                {output:{kategori:'Barang Rusak',tingkat_darurat:'TINGGI',alasan_urgensi:'x',solusi_ai:'Kami akan proses pengembalian dana.'}}, {perlu_verifikasi:'YA'}],
];
let fail = 0;
for (const [name, form, json, exp] of cases) {
  const r = run(form, json);
  const bad = Object.entries(exp).filter(([k,v]) => r[k] !== v);
  if (bad.length) { fail++; console.log('FAIL', name, bad.map(([k,v])=>`${k}: got ${r[k]} want ${v}`).join(' | ')); }
  else console.log('PASS', name, r.catatan_sistem ? '  [' + r.catatan_sistem + ']' : '');
}
const sample = run(f('Barang pecah!'), ok({kategori:'Barang Rusak', tingkat_darurat:'TINGGI'}));
console.log('\nContoh output:', JSON.stringify(sample));
console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
