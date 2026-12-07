# Lembar keputusan HRIS

Dokumen ini berisi keputusan yang **harus diambil pengguna** sebelum DDL, mesin
hitung lanjutan, dan UI dikerjakan. Agent tidak boleh mengisi sendiri angka
kebijakan.

Cara menjawab:

- Balas dengan kode, mis. `D1 = A, D5 = Jawa Barat 2026 Rp2.500.000`.
- Atau tulis langsung di kolom **Jawaban** dokumen ini.
- Jika belum tahu, jawab `tunda`; agent akan menandai dan tidak menebak.

Legenda prioritas:

| Prioritas | Arti |
|---|---|
| **P0** | Menghalangi DDL/migrasi dan keputusan arsitektur |
| **P1** | Menghalangi mesin hitung lanjutan / angka resmi |
| **P2** | Menghalangi UI, alur persetujuan, atau anggaran |

Status per 7 Des 2026: **D1–D25 sudah dijawab** (lihat tabel ringkasan §5).
D25 (sumber beban guru setelah temuan Q9) dijawab **B — input manual di HRIS**.

---

## Mengapa ditanyakan sekarang, padahal nanti diinput di aplikasi?

Ada dua hal berbeda, dan keduanya perlu jawaban berbeda:

1. **Keputusan bentuk sistem** — menentukan apa yang harus *dibangun*: tabel,
   kolom, validasi, dan rumus. Contoh: apakah sistem mengenal "shift" sama
   sekali? Kalau ya, harus ada tabel shift dan aturan minimum per shift. Ini
   tidak bisa diinput di aplikasi kalau kolomnya belum ada.
2. **Nilai parameter** — angka yang memang **diinput dan diubah di aplikasi**
   oleh TU/Kepegawaian, mis. jam shift, jumlah hari efektif, nominal UMK.
   Mesin sengaja menolak menghitung (`belum dapat dihitung`) sampai angka ini
   diisi, jadi tidak perlu dikunci sekarang.

Jadi pertanyaan di bawah bukan permintaan mengisi semua angka hari ini.
Yang diminta sekarang hanya **pilihan bentuk dan nilai awal**; semua angka tetap
bisa diedit di aplikasi dan disimpan berversi. Jawaban "Recommended" berarti
"pakai ini sebagai nilai awal/contoh, bukan kebijakan final".

Satu-satunya yang perlu diputuskan sebagai **bentuk**, bukan angka, adalah
apakah konsep tertentu ada sama sekali (mis. shift asrama). Sisanya parameter.

---

## 0. Aksi, bukan keputusan

Ini bukan pilihan kebijakan, tetapi tetap dibutuhkan:

| Kode | Aksi | Status |
|---|---|---|
| A1 | Jalankan `verifikasi-schema/VERIFIKASI-SQL.sql` Q1–Q14 di Supabase SQL Editor, satu blok per Run, lalu tempel hasilnya | **selesai & tercatat** (Q1–Q7 + Q8–Q14, 7 Des 2026) |
| A2 | Tentukan siapa yang menjalankan A1 dan kapan | pengguna sendiri, 7 Des 2026 |
| A3 | Konfirmasi bahwa `D:\hibro` dan `D:\okr_hsibs` tidak boleh diubah (sudah disepakati) | disepakati |
| A4 | Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di `.env` (saat ini kosong); jangan commit kunci | belum |
| A5 | Setelah D2=A: ekspos schema `hris` di Supabase API settings | belum |
| A6 | Konfirmasi daftar `cabang` di HIBRO = Kab. Sukabumi, Kota Bekasi, Kab. Purworejo (dasar UMK D5) | **terkonfirmasi Q8**: HSI Boarding School Purworejo (133 santri), Bekasi (58), Sukabumi (61) |
| A7 | Jalankan blok **Q15** (`VERIFIKASI-SQL.sql`): hitung `akademik_kalender.is_hari_efektif` dan jenjang pendidikan tertinggi per pegawai | **selesai & tercatat** (7 Des 2026): `is_hari_efektif` hanya 4; libur via `tipe='libur'` 24; tertinggi S1 20/SMA 10/S2 2 |

---

## 1. Fondasi (P0)

### D1. Proyek Supabase mana yang dipakai?

**Mengapa:** menentukan auth, RLS, dan apakah HRIS berbagi kuota/risiko dengan
HIBRO.

- **A. Proyek HIBRO yang sama + schema HRIS** — auth `auth.uid()` langsung
  terhubung ke `users_hibro`; RLS HRIS terpisah. Risiko: berbagi kuota dan
  kebocoran anon HIBRO (Q4/Q5) tetap ada di proyek yang sama.
- **B. Proyek Supabase baru** — isolasi penuh, tetapi perlu sinkronisasi akun
  dan master pegawai dari HIBRO.
- **C. Tunda.**

**Jawaban:** A — proyek HIBRO yang sama, dengan RLS HRIS terpisah (7 Des 2026).

### D2. Penempatan schema/tabel HRIS

**Mengapa:** semua DDL dan RPC bergantung pada ini. Prefix `hris_` wajib di
kedua opsi.

- **A. Schema `hris` terpisah** (pola OKR memakai schema `okr`) — pemisahan
  rapi; perlu mengekspos schema `hris` di PostgREST/Supabase.
- **B. `public` dengan prefix `hris_`** — paling sederhana; risiko nama
  bercampur dengan objek HIBRO meski berprefix.
- **C. Tunda.**

**Jawaban:** A — schema `hris` terpisah, prefix `hris_` tetap wajib (7 Des 2026).

### D3. Rilis pertama: upah atau manpower?

**Mengapa:** menentukan urutan DDL, seed, dan pengujian. Keduanya memakai
master pegawai yang sama.

- **A. Upah dulu** — mesin upah sudah lengkap terhadap baseline; parameter
  lebih sedikit; penetapan Direktur bisa diuji lebih awal.
- **B. Manpower dulu** — sesuai misi TU; tetapi rasio, shift, dan kapasitas
  belum ditetapkan sehingga hasil resmi belum bisa dikunci.
- **C. Keduanya paralel** — lebih cepat di atas kertas, tetapi keputusan
  parameter dan pengujian bercampur.
- **D. Tunda.**

**Jawaban:** A — upah dulu; manpower menyusul setelah parameter rasio/shift
tersedia (7 Des 2026).

### D4. Bolehkah angka contoh dipakai untuk development?

**Mengapa:** mesin dan UI butuh data untuk diuji sebelum kebijakan resmi ada.
Aturan proyek melarang angka contoh dianggap kebijakan resmi.

- **A. Boleh, sebagai seed berlabel “CONTOH”, tidak bisa dipakai untuk
  penetapan resmi.**
- **B. Hanya untuk unit test, tidak masuk database/UI.**
- **C. Tunggu angka resmi; development berhenti di mesin hitung.**
- **D. Tunda.**

**Jawaban:** A — boleh sebagai seed/uji berlabel CONTOH, tidak boleh dipakai
untuk penetapan resmi (7 Des 2026).

---

## 2. Upah (P1)

### D5. UMK acuan

**Mengapa:** dasar minimum grade I dan seluruh struktur upah.

- Wilayah/kabupaten/kota:
- Tahun UMK:
- Nominal UMK:
- Apakah UMK berlaku per cabang atau satu untuk semua cabang?

**Jawaban:** B — UMK berbeda per cabang (7 Des 2026).

Nominal di bawah diambil dari keputusan gubernur yang berlaku **1 Januari 2027**,
karena workbook manpower memakai horizon 2027. Lokasi cabang diambil dari lokasi
publik HSI Boarding School (LinkedIn) dan **wajib dikonfirmasi** apakah sama
dengan baris tabel `cabang` di HIBRO.

| Cabang (asumsi) | Provinsi | UMK 2027 | Dasar hukum |
|---|---|---|---|
| Kabupaten Sukabumi | Jawa Barat | Rp4.116.542 | Kepgub Jabar No. 561/Kep.740-Kesra/2026 (24 Nov 2026) |
| Kota Bekasi | Jawa Barat | Rp6.480.058 | Kepgub Jabar No. 561/Kep.740-Kesra/2026 (24 Nov 2026) |
| Kabupaten Purworejo | Jawa Tengah | Rp2.670.000 | Kepgub Jateng No. 100.3.3.1/452 Tahun 2026 (25 Nov 2026) |

Catatan:
- UMK 2026 (jika masih dipakai tahun berjalan) hanya pembanding, bukan acuan
  perencanaan 2027: Kota Bekasi Rp5.999.443 dan Kab. Purworejo Rp2.401.961,91.
  Nominal Kab. Sukabumi 2026 belum dikonfirmasi ke sumber resmi.
- Perlu keputusan tambahan: apakah UMK 2027 dipakai sejak Januari 2027 atau
  menunggu penetapan internal. Default usulan: pakai UMK 2027 untuk periode
  yang mulai 1 Januari 2027.

### D6. Jarak antar golongan dan lebar rentang

**Mengapa:** membentuk minimum, maksimum, dan midpoint tiap grade. Contoh
workbook: jarak 20%, lebar 40%.

- **A. Pakai 20% dan 40% (contoh).**
- **B. Angka lain:** jarak ___%, lebar ___%.
- **C. Tunda.**

**Jawaban:** A — sementara 20% dan 40% (contoh), dapat diubah sebelum
penetapan resmi (7 Des 2026).

### D7. Dasar dan pembulatan masa kerja

**Mengapa:** menentukan skala individual. HIBRO punya `tanggal_awal_masuk` dan
`tmt_pengangkatan`; keduanya bisa berbeda.

- **A. Tahun penuh, dihitung dari `tanggal_awal_masuk`.**
- **B. Tahun penuh, dihitung dari `tmt_pengangkatan`.**
- **C. Proporsional bulan (mis. 2 tahun 6 bulan = 2,5 tahun), dari tanggal
  yang dipilih.**
- **D. Tunda.**

Catatan: masa kerja negatif selalu ditolak mesin, bukan menghasilkan skala di
bawah minimum.

**Jawaban:** A — tahun penuh dihitung dari `tanggal_awal_masuk` (7 Des 2026).

### D8. Pemetaan pendidikan ke tambahan upah

**Mengapa:** HIBRO hanya menyimpan `jenjang`. Contoh workbook: SMA 0%, D3 5%,
S1 10%. Jenjang lain belum dipetakan dan mesin mengembalikan `incomplete`.

- **A. Sama dengan contoh: SMA/SMK 0%, D3 5%, S1 10%; jenjang lain belum
  dipetakan (harus dilengkapi sebelum dipakai).**
- **B. Perluas sekarang:** SMP ___%, SMA/SMK ___%, D3 ___%, D4 ___%, S1 ___%,
  S2 ___%, S3 ___%.
- **C. Tunda.**

**Jawaban:** A — SMA/SMK 0%, D3 5%, S1 10%; jenjang lain berstatus belum
dapat dihitung sampai dipetakan (7 Des 2026).

Catatan hasil verifikasi (Q6+Q15, 7 Des 2026): **jenjang TERTINGGI per
pegawai hanya SMA (10), S1 (20), S2 (2)** — SD/SMP muncul hanya sebagai
jenjang menengah, dan **40 dari 72 pegawai tidak punya baris pendidikan
sama sekali**. Kebutuhan nyata: nilai untuk **S2** dan kebijakan bagi
pegawai tanpa pendidikan tercatat (perlakuan default atau wajib dilengkapi
sebelum penetapan).

### D9. Pegawai dengan lebih dari satu jabatan

**Mengapa:** workbook hanya memakai satu jabatan per baris. Penetapan upah
tidak boleh menduplikasi pembayaran.

- **A. Satu jabatan dasar** (pilih: jabatan utama di `kepegawaian.jabatan_id`).
- **B. Jabatan dengan grade tertinggi.**
- **C. Aturan khusus (jelaskan):**
- **D. Tunda.**

**Jawaban:** A — satu jabatan dasar dari `kepegawaian.jabatan_id`; tugas
tambahan tidak menambah gaji dasar (7 Des 2026).

### D10. Gaji aktual di atas maksimum rentang

**Mengapa:** Excel memberi status `DI ATAS RENTANG` tetapi tidak menurunkan
gaji. Keputusan ini menentukan apakah ada penyesuaian.

- **A. Tidak diturunkan; hanya ditandai dan ditinjau.**
- **B. Ditahan sampai kenaikan berikutnya menutup selisih.**
- **C. Aturan lain (jelaskan):**
- **D. Tunda.**

**Jawaban:** A — tidak diturunkan; hanya ditandai `DI ATAS RENTANG` dan
ditinjau (7 Des 2026).

### D11. Siapa yang berwenang menetapkan upah?

**Mengapa:** penetapan resmi bukan hasil hitung; harus ada aktor dan mandat.

- Direktur (wajib): nama/jabatan:
- Admin upah yang ditunjuk: nama/jabatan:
- Apakah Kepsek boleh melihat nominal individu dalam scope-nya? ya/tidak
- Apakah Superadmin teknis boleh menetapkan? ya/tidak

**Jawaban:** A — Direktur menetapkan, admin upah yang ditunjuk menyiapkan
draft (7 Des 2026). Nama/jabatan admin upah belum diisi; perlu dilengkapi
sebelum alur penetapan dibuat. Catatan Q1/Q10: **role `direktur_pendidikan`
sah di schema HIBRO tetapi belum dipakai satu user pun** — akun Direktur bisa
dibuat dengan role itu di HIBRO (urusan HIBRO) atau dipetakan lewat mandat
HRIS; yang pasti kewenangan upah tidak bergantung pada nilai role.

---

## 3. Manpower (P1)

### D12. Layanan mana yang dihitung lebih dulu?

**Mengapa:** tiap layanan punya sumber data dan rasio berbeda.

- **A. Guru** — data JP/jadwal tersedia di HIBRO.
- **B. Musyrif/asrama** — perlu data shift baru.
- **C. Tenaga pendukung/TU** — aktivitas dan beban kerja perlu diisi.
- **D. Semua, bertahap (sebutkan urutan):**

**Jawaban:** A — guru dulu, karena JP/jadwal sudah ada di HIBRO (7 Des 2026).

### D13. Rasio santri per petugas

**Mengapa:** komponen kebutuhan berbasis rasio. Tanpa rasio, hasil
`belum dapat dihitung`.

Isi per layanan (contoh format):

| Layanan | Populasi yang dihitung | Santri per 1 petugas |
|---|---|---|
| Asrama | santri mukim | |
| Guru | santri per kelas/rombel | |
| Kebersihan | luas/jumlah santri | |
| Keamanan | santri/area | |
| TU | jumlah santri/pegawai | |

**Jawaban:** A — guru dulu; kebutuhan guru dihitung **hanya dari beban JP**
(`JP × durasi_menit` dibagi kapasitas), tanpa komponen rasio (7 Des 2026).
Rasio untuk asrama/TU/kebersihan/keamanan belum ditetapkan dan tetap berstatus
belum dapat dihitung.

### D14. Shift dan minimum petugas asrama

**Mengapa:** `penugasan_musyrif` tidak menyimpan shift/jam. Total jam bulanan
tidak membuktikan ada petugas pada setiap shift.

- Jumlah shift per hari: ___
- Jam tiap shift: ___
- Minimum petugas hadir bersamaan per shift: ___
- Apakah hari libur/ramadhan punya aturan berbeda? ya/tidak

**Jawaban:** **Belum dijawab.** Pertanyaan ini sebenarnya soal *bentuk*, bukan
angka: apakah sistem perlu mengenal shift asrama sejak awal, atau cukup total
jam. Angka shift/jam/minimum petugas tidak perlu dikunci sekarang karena akan
diinput di aplikasi.

**Keputusan (7 Des 2026):** **Ya — sistem mengenal konsep shift sejak awal.**
Tabel shift, penugasan shift, dan minimum petugas per shift dibangun di schema
`hris`. Angka jumlah shift, jam, dan minimum petugas tetap parameter yang
diinput di aplikasi.

### D15. Kapasitas kerja FT/PT resmi

**Mengapa:** pembagi kebutuhan. Nilai probe (8 jam FT, 4 jam PT, 21 hari,
availability 0,8, buffer 10%) hanya untuk pengujian.

- Jam kerja/hari FT: ___
- Jam kerja/hari PT: ___
- Hari efektif/bulan: ___
- Availability (%): ___
- Cadangan/buffer (%): ___
- Apakah kapasitas berbeda per unit/cabang? ya/tidak

**Jawaban:** A — sementara 8 jam/hari FT, 4 jam/hari PT, 21 hari efektif,
availability 80%, buffer 10% (7 Des 2026). Berlabel sementara, bukan kebijakan
resmi; perlu dikunci ulang sebelum hasil dipakai untuk rekrutmen.

### D16. Konversi JP guru

**Mengapa:** JP bukan jam 60 menit. HIBRO punya `akademik_setting_jp.durasi_menit`
per tahun ajaran/cabang.

- **A. Pakai `durasi_menit` HIBRO per tahun ajaran/cabang.**
- **B. Pakai durasi tetap:** ___ menit per JP.
- **C. Tunda.**

**Jawaban:** A — pakai `akademik_setting_jp.durasi_menit` per tahun ajaran/cabang
(7 Des 2026).

### D17. Kalender dan hari efektif

**Mengapa:** menentukan pertemuan efektif dan kapasitas bulanan.

- **A. Hitung dari `akademik_kalender` (libur, semester, kelas).**
- **B. Input manual per bulan seperti workbook (21/20/22/…).**
- **C. Kombinasi: kalender untuk guru, manual untuk non-guru.**
- **D. Tunda.**

**Jawaban:** C — kalender HIBRO untuk guru, input manual untuk non-guru
(7 Des 2026). Catatan Q9+Q15: kolom `is_libur` tidak dipakai, tetapi
kalender menyimpan **24 entri `tipe='libur'`** (rentang 2026-06-29 s.d.
2027-07-10, dapat scoped per kelas/rombel) → libur bisa diturunkan dari
`tipe`; `is_hari_efektif` praktis tak terpakai (4 baris). Jalur input manual
tetap default sampai aturan derivasi libur diuji terhadap data.

### D18. Dasar pengelompokan (pooling)

**Mengapa:** beban hanya boleh digabung bila pegawainya kompatibel.

- **A. Hanya FT/PT (perilaku Excel).**
- **B. FT/PT + unit/cabang.**
- **C. FT/PT + unit + kompetensi/jabatan.**
- **D. FT/PT + unit + kompetensi + ketersediaan shift.**
- **E. Tunda.**

**Jawaban:** C — FT/PT + unit/cabang + kompetensi/jabatan (7 Des 2026).

### D19. Horizon proyeksi dan lead time rekrut

**Mengapa:** menentukan kapan tambahan tenaga diperlukan dan kapan rekrut
dimulai.

- Horizon: ___ bulan (mis. 12 bulan / satu tahun ajaran).
- Lead time rekrut: ___ bulan.
- Apakah tanggal mulai rekrut = kebutuhan − lead time? ya/tidak

**Jawaban:** Horizon 12 bulan; lead time 3 bulan; tanggal mulai rekrut =
bulan kebutuhan − 3 bulan (7 Des 2026).

### D20. Sumber proyeksi populasi

**Mengapa:** HIBRO tidak punya tanggal masuk siswa dan riwayat bulanan.

- **A. Snapshot aktual HIBRO + asumsi penerimaan/kelulusan/transfer manual.**
- **B. Input manual per bulan sepenuhnya.**
- **C. Tunda; rilis pertama hanya memakai populasi aktual, tanpa proyeksi.**
- Data historis yang boleh dipakai sebagai dasar: ___

**Jawaban:** A — snapshot HIBRO + asumsi penerimaan/kelulusan/transfer manual
per bulan (7 Des 2026).

### D21. Gap terhadap tenaga eksisting

**Mengapa:** “kebutuhan total” berbeda dari “tambahan rekrut”.

- **A. Hitung dari penugasan HIBRO** (guru/musyrif) + alokasi manual HRIS.
- **B. Hitung dari input alokasi manual HRIS saja pada rilis pertama.**
- **C. Tunda; tampilkan kebutuhan total tanpa gap.**
- Apakah pegawai multi-unit dihitung sekali dengan pembagian proporsional? ya/tidak

**Jawaban awal:** A — penugasan HIBRO + alokasi manual HRIS; pegawai multi-unit
dihitung sekali dengan pembagian proporsional (7 Des 2026).

**Klarifikasi pengguna:** gunakan beban, kapasitas dan alokasi rencana yang
diisi di HRIS untuk menghitung gap. HIBRO menjadi referensi master saja.
Pembagian proporsional pegawai multi-unit tetap berlaku.

### D25. Sumber beban guru ketika `akademik_jadwal.guru_id` kosong semua

**Mengapa:** Q9 (7 Des 2026) menemukan 18.311 baris `akademik_jadwal` tanpa
satu pun `guru_id` terisi. D12/D13 memutuskan kebutuhan guru dihitung dari
beban JP, tetapi atribusi beban **per guru** tidak bisa diambil dari jadwal;
hanya beban **per rombel** yang tersedia.

- **A. Beban per rombel saja** — kebutuhan guru agregat: total jam seluruh
  rombel dibanding kapasitas total guru; tanpa rincian per guru/rombel.
- **B. Input beban guru manual di HRIS** — TU/Kepegawaian mengisi jam mengajar
  per guru per bulan (data milik HRIS, bukan HIBRO).
- **C. Usulkan pengisian `guru_id` ke pemilik HIBRO** — HRIS tetap read-only;
  butuh persetujuan dan perubahan di sisi HIBRO.
- **D. Kombinasi (jelaskan, mis. A sekarang + C sebagai usulan jangka panjang):**
- **E. Tunda.**

**Jawaban:** B — input beban guru manual di HRIS (7 Des 2026). Jam mengajar
per guru per bulan menjadi **data milik HRIS** (isian TU/Kepegawaian,
tersimpan berversi per skenario), bukan data HIBRO. Beban per rombel hasil
`akademik_jadwal` tetap bisa dipakai sebagai pembanding/validasi, tetapi bukan
sumber kebutuhan resmi selama `guru_id` kosong.

---

## 4. Anggaran (P2)

### D22. Komponen biaya yang masuk anggaran

- **A. Gaji pokok saja.**
- **B. Gaji pokok + tunjangan tetap.**
- **C. Gaji pokok + tunjangan + THR + BPJS/iuran pemberi kerja + biaya rekrut.**
- **D. Tunda.**

**Jawaban:** C — pokok + tunjangan + THR + BPJS/iuran pemberi kerja + biaya
rekrut (7 Des 2026).

### D23. Tarif untuk lowongan

- **A. Midpoint grade (asumsi, bukan gaji resmi calon).**
- **B. Minimum grade.**
- **C. Input manual per lowongan.**
- **D. Tunda.**

**Jawaban:** A — midpoint grade sebagai asumsi, bukan gaji resmi calon
(7 Des 2026).

### D24. Prorata masuk/keluar pertengahan bulan

- **A. Prorata hari kalender.**
- **B. Prorata hari kerja.**
- **C. Bulan penuh (tidak prorata).**
- **D. Tunda.**

**Jawaban:** A — prorata hari kalender (7 Des 2026).

---

## 5. Ringkasan jawaban

| Kode | Pertanyaan singkat | Jawaban | Tanggal |
|---|---|---|---|
| D1 | Proyek Supabase | A — proyek HIBRO yang sama | 7 Des 2026 |
| D2 | Schema HRIS | A — schema `hris` terpisah, prefix `hris_` | 7 Des 2026 |
| D3 | Rilis pertama | A — upah dulu | 7 Des 2026 |
| D4 | Angka contoh untuk development | A — boleh, berlabel CONTOH | 7 Des 2026 |
| D5 | UMK acuan | B — per cabang; UMK 2027: Sukabumi 4.116.542, Bekasi 6.480.058, Purworejo 2.670.000 | 7 Des 2026 |
| D6 | Jarak/lebar grade | A — sementara 20%/40% (contoh) | 7 Des 2026 |
| D7 | Dasar masa kerja | A — tahun penuh dari `tanggal_awal_masuk` | 7 Des 2026 |
| D8 | Pemetaan pendidikan | A — SMA/SMK 0%, D3 5%, S1 10% | 7 Des 2026 |
| D9 | Multi-jabatan | A — satu jabatan dasar | 7 Des 2026 |
| D10 | Gaji di atas maksimum | A — tidak diturunkan, hanya ditandai | 7 Des 2026 |
| D11 | Penetap upah | A — Direktur + admin upah (nama belum diisi) | 7 Des 2026 |
| D12 | Layanan manpower pertama | A — guru dulu | 7 Des 2026 |
| D13 | Rasio santri/petugas | Guru: beban JP saja, tanpa rasio | 7 Des 2026 |
| D14 | Shift asrama | Ya — konsep shift dibangun, angkanya parameter aplikasi | 7 Des 2026 |
| D15 | Kapasitas FT/PT | A — sementara 8j/4j, 21 hari, 80%, buffer 10% | 7 Des 2026 |
| D16 | Konversi JP | A — `durasi_menit` HIBRO | 7 Des 2026 |
| D17 | Kalender | C — kalender untuk guru, manual non-guru | 7 Des 2026 |
| D18 | Pooling | C — FT/PT + cabang + kompetensi | 7 Des 2026 |
| D19 | Horizon & lead time | 12 bulan, lead time 3 bulan | 7 Des 2026 |
| D20 | Proyeksi populasi | A — snapshot + asumsi manual | 7 Des 2026 |
| D21 | Gap eksisting | Input perencanaan HRIS, multi-unit proporsional | 7 Des 2026 |
| D22 | Komponen anggaran | C — pokok + tunjangan + THR + BPJS + rekrut | 7 Des 2026 |
| D23 | Tarif lowongan | A — midpoint grade (asumsi) | 7 Des 2026 |
| D24 | Prorata | A — hari kalender | 7 Des 2026 |
| D25 | Sumber beban guru (jadwal tanpa guru_id) | B — input manual di HRIS | 7 Des 2026 |
