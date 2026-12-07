# Verifikasi schema HIBRO (struktural, live)

Tanggal probe: 6 Desember 2026. Proyek: `ypggwejfeywznuqkuwlh` (HIBRO).
Status: **verifikasi selesai** — struktur (probe PostgREST) + Q1–Q15
(SQL Editor, 7 Des 2026) seluruhnya tercatat di §9. Rincian implikasi per
blok ada di tiap subbagian; blueprint sudah dikoreksi mengikutinya.

## 1. Metode dan batas pembuktian

Probe read-only lewat PostgREST memakai anon key HIBRO (kunci yang sama dengan
aplikasi publik). PostgREST memvalidasi nama tabel, nama kolom, dan relasi/FK
**sebelum** RLS dievaluasi, sehingga hasilnya sah untuk struktur meskipun baris
tidak terbaca.

| Terbukti | Tidak terbukti |
|---|---|
| Tabel/view ada di schema `public` yang diekspos | Tipe kolom, default, constraint, index, trigger |
| Kolom ada / tidak ada | Arah & aturan FK di level database (hanya dikenali PostgREST) |
| Relasi dikenali schema cache | Definisi policy RLS dan grant |
| Jumlah baris yang terlihat role anon | Total baris sebenarnya pada tabel ber-RLS |
| — | Kelengkapan/nilai data produksi |

Catatan: nama kolom yang "tidak ada" hanya berarti nama itu tidak dipakai di
schema live. Bisa jadi sumbernya bernama lain, atau datanya memang tidak
disimpan di HIBRO.

## 2. Ringkasan

- 23 dari 23 tabel/view target ada.
- 26 dari 26 relasi yang diuji dikenali PostgREST (termasuk
  `akademik_jadwal.guru_id → kepegawaian`).
- **Schema live menyimpang dari file SQL/migrasi lokal di banyak titik.**
  File migrasi tidak boleh dijadikan sumber kebenaran; lihat §4.
- Nominal upah yang ditemukan tetap hanya di `kepegawaian_kontrak`
  (`gaji_kontrak`, `tunjangan`) — Q12 memastikan; ditambah view
  `v_kontrak_aktif` dengan kolom yang sama. Tidak ada tabel payroll lain.
- **Hasil Q8–Q14 (7 Des 2026):** `akademik_jadwal` 18.311 baris **semuanya
  tanpa `guru_id`**; `kesiswaan.tanggal_keluar` tidak pernah terisi;
  `kesiswaan.tahun_ajaran_id` null pada 137/204 santri aktif; kalender
  167 baris tanpa satu pun `is_libur`; durasi JP 15–300 menit. Rincian §9.
- **Hasil Q1–Q7 (7 Des 2026):** `kepegawaian_kontrak` **kosong (0 baris)** —
  tidak ada baseline upah lama; `users_hibro` **RLS mati** sehingga anon bisa
  baca+tulis; banyak policy `using=true` membuat semua user ter-login bisa
  baca/ubah `kepegawaian`+kontrak; hanya 32/72 pegawai punya data pendidikan
  (SD/SMP/S2 belum dipetakan D8); `user_roles.role_id` tanpa FK (bukti Q2).
  Rincian §9.
- **Hasil Q15 (7 Des 2026):** libur kalender ADA via `tipe='libur'` (24 entri,
  kolom `is_libur` tidak dipakai); `is_hari_efektif` hanya 4 baris; jenjang
  pendidikan tertinggi hanya SMA 10 / S1 20 / S2 2. Rincian §9.
- **Risiko akses:** role anon dapat membaca 557 baris `users_hibro` (termasuk
  email seluruh baris, 72 no. HP) dan 204 baris `kesiswaan` (194 NIK, 193
  alamat). Ini masalah HIBRO, bukan HRIS; HRIS tidak boleh meniru pola ini.

## 3. Kolom live yang relevan (terkonfirmasi)

| Tabel | Kolom penting yang ADA | Catatan |
|---|---|---|
| `kepegawaian` | id, nip_hsi, nama_lengkap, jabatan, jabatan_id, status, status_kepegawaian, tanggal_awal_masuk, tmt_pengangkatan, sumber_gaji, cabang, atasan_langsung_id, user_id, public_token | `nip_hsinikn`, `nip_nasional`, `bidang`, `tanggal_keluar` TIDAK ada |
| `jabatan` | id, kode_jabatan, jabatan, cabang_id, permissions | tidak ada sort_order/status/grade |
| `bidang` | id, kode_bidang, bidang, sort_order | — |
| `kepegawaian_cabang` | kepegawaian_id, cabang_id, is_primary | — |
| `kepegawaian_bidang` | kepegawaian_id, bidang_id, is_primary, is_kepala | — |
| `kepegawaian_pendidikan_formal` | kepegawaian_id, jenjang, nama_lembaga, tahun_lulus | **tidak ada jurusan/IPK/nama_institusi** |
| `kepegawaian_pendidikan_informal` | kepegawaian_id, nama_lembaga, tahun | hanya 3 field isi |
| `kepegawaian_kontrak` | nomor_kontrak, jenis_kontrak, tanggal_mulai, tanggal_selesai, durasi_bulan, gaji_kontrak, tunjangan, status, alasan_berakhir, perpanjangan_ke, kontrak_sebelumnya_id | satu-satunya sumber nominal upah lama |
| `users_hibro` | id, kepegawaian_id, role, is_active, email, no_hp, jabatan_id, mfa_* | role utama berbentuk teks |
| `user_roles` | user_id, role_id, is_primary, assigned_at, assigned_by | **tidak ada FK yang dikenali ke tabel role mana pun** |
| `kesiswaan` | nis, nisn, nik, status, kelas_id, rombel_id, asrama_id, cabang_id, tahun_ajaran_id, angkatan_id, tanggal_keluar | **tidak ada tanggal_masuk** |
| `kesiswaan_history` | kesiswaan_id, tahun_ajaran_id, kelas_id, rombel_id, asrama_id, cabang_id, status | unik per siswa+tahun ajaran |
| `kelas` | id, nama_kelas, cabang_id, status | tidak ada `tingkat`; tingkat diurai dari nama |
| `rombel` | id, rombel, kelas (teks), cabang_id, status | **tidak ada tahun_ajaran_id / kelas_id / kapasitas** |
| `asrama` | id, asrama, cabang (teks), cabang_id, kapasitas, status | kapasitas = tempat santri |
| `tahun_ajaran` | id, tahun_ajaran, status, is_archived, tanggal_mulai, tanggal_selesai | tidak ada `semester` |
| `akademik_guru_mapel` | kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id, is_active, is_primary | — |
| `akademik_jadwal` | guru_id, rombel_id, mata_pelajaran_id, tahun_ajaran_id, minggu_ke, hari_ke, jp_mulai, jp_selesai, schedule_date, semester_id, blok_id, is_active | FK guru→kepegawaian terkonfirmasi |
| `akademik_setting_jp` | tahun_ajaran_id, cabang_id, kategori_id, jam_mulai, jam_selesai, **durasi_menit**, keterangan | **tidak ada `jp_ke`/`tipe`/`is_active`**; nomor JP diurutkan dari jam |
| `akademik_kalender` | tahun_ajaran_id, cabang_id, judul, tipe, subtipe, tanggal_mulai, tanggal_selesai, **kelas_ids**, target_kelas, target_rombel, is_libur, is_libur_nasional, semester_id | `kelas_ids` tidak ada di SQL lokal |
| `penugasan_musyrif` | kepegawaian_id, **tingkat_kelas**, asrama_id, cabang_id, tahun_ajaran_id, status, catatan | **tidak ada `kelas_id`**, tidak ada shift/jam |
| `v_penugasan_musyrif` | id, kepegawaian_id, nama_musyrif, kelas, tingkat_kelas, asrama, cabang, tahun_ajaran_id, status | 28 baris terlihat |
| `absensi_pegawai` | id, kepegawaian_id, tanggal, status, created_at, updated_at | harian, **tanpa jam masuk/keluar** |

## 4. Penyimpangan schema live vs file SQL lokal

Ini temuan paling penting: **migrasi lokal tidak mencerminkan database.**

| Objek | SQL lokal | Live | Dampak |
|---|---|---|---|
| `kepegawaian` | `nip_hsinikn`, `nip_nasional` (docs/Kepegawaian) | `nip_hsi` | Kode/dokumen lama tidak bisa dijadikan acuan field |
| `kepegawaian` | — | `status` + `status_kepegawaian` | Dua konsep status; aturan HRIS harus memilih/menjelaskan keduanya |
| `penugasan_musyrif` | `kelas_id` | `tingkat_kelas` | View/trigger mungkin menormalisasi; perlu Q14 |
| `rombel` | ada `kelas` teks saja | sama, tanpa periode | Rombel tidak terikat tahun ajaran → tidak bisa jadi dasar historis |
| `akademik_setting_jp` | `jp_ke`, `tipe` | `durasi_menit`, `keterangan` | Konversi JP memakai durasi; nomor JP dari urutan jam |
| `akademik_kalender` | `is_libur`, `target_kelas` | + `kelas_ids`, `is_libur_nasional` | Filter kelas libur bisa granular |
| `user_roles` | `role` | `role_id` tanpa FK terdeteksi | Sumber role efektif hanya `get_user_role_keys`; perlu Q14 |
| `kepegawaian_pendidikan_formal` | `jurusan`, `nama_institusi`, `ipk` (dugaan) | `nama_lembaga` saja | Bonus pendidikan hanya bisa berbasis jenjang |

Konsekuensi metodologis: setiap klaim schema harus diuji ke live, dan migrasi
baru HRIS tidak boleh mengandalkan asumsi dari file SQL HIBRO.

## 5. Relasi yang terverifikasi

Semua embed berikut berhasil (FK dikenali schema cache):

- `kepegawaian.jabatan_id → jabatan`, `kepegawaian.atasan_langsung_id → kepegawaian`
- `kepegawaian_cabang.cabang_id → cabang`, `kepegawaian_bidang.bidang_id → bidang`
- `kepegawaian_pendidikan_formal/informal.kepegawaian_id → kepegawaian`
- `kepegawaian_kontrak.kepegawaian_id → kepegawaian`
- `users_hibro.kepegawaian_id → kepegawaian`
- `kesiswaan.{kelas_id, rombel_id, asrama_id, cabang_id}` → tabel masing-masing
- `kesiswaan_history.{kesiswaan_id, kelas_id, asrama_id}`
- `rombel.cabang_id`, `kelas.cabang_id`, `asrama.cabang_id`
- `akademik_guru_mapel.{kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id}`
- `akademik_jadwal.{guru_id, rombel_id, mata_pelajaran_id}`
- `penugasan_musyrif.{kepegawaian_id, asrama_id}`

Implikasi: join HRIS ke HIBRO aman memakai ID di atas. Yang tidak boleh
diasumsikan: `rombel` per tahun ajaran, `kesiswaan` punya tanggal masuk, dan
`penugasan_musyrif` menyimpan jam/shift.

### RPC yang terverifikasi

| RPC | Hasil probe | Catatan |
|---|---|---|
| `get_user_role_keys(user_id_param)` | 200, `[]` untuk UUID acak | Ada dan dapat dipanggil anon; sumber role efektif |
| `get_setting_jp_publik(p_token)` | 200, `{"error":"Token tidak valid"}` | Ada dan memvalidasi token |

`get_user_role_keys` menerima `user_id` dari pemanggil. Karena `users_hibro.id`
dapat dibaca anon, role seorang user dapat ditanyakan tanpa login. Role bukan
nominal upah, tetapi ini menegaskan bahwa HRIS tidak boleh menaruh kewenangan
upah pada nilai role yang bisa dibaca publik.

## 6. Temuan akses (perlu keputusan, bukan diperbaiki diam-diam)

Role anon (kunci publik aplikasi) dapat membaca:

| Objek | Baris terlihat | Data sensitif |
|---|---|---|
| `users_hibro` | 557 | email 557, no_hp 72, kepegawaian_id 65 |
| `kesiswaan` | 204 | NIK 194, alamat 193 |
| `v_penugasan_musyrif` | 28 | nama musyrif + unit |
| `cabang` / `kelas` / `asrama` / `tahun_ajaran` | 3 / 9 / 20 / 6 | data referensi |
| `kepegawaian`, `kepegawaian_kontrak`, `absensi_pegawai` | 0 | terlindungi dari anon |

Rekomendasi:
1. Tinjau policy `users_hibro` dan `kesiswaan` di HIBRO (Q4/Q5) sebelum HRIS
   memakai proyek yang sama.
2. HRIS tidak boleh mengekspos nominal upah/identitas lewat anon; gunakan
   `authenticated` + cek scope server.
3. Jangan mengubah policy HIBRO tanpa persetujuan pemilik aplikasi.
4. Kewenangan upah HRIS tidak boleh bergantung pada nilai `role` HIBRO; gunakan
   tabel mandat HRIS yang hanya bisa dibaca `authenticated` dengan scope.

## 7. Gap data untuk manpower bulanan

| Kebutuhan | Kondisi live | Konsekuensi rancangan |
|---|---|---|
| Populasi per bulan | `kesiswaan` hanya status + `tanggal_keluar`; tidak ada tanggal masuk | Baseline bulanan butuh `created_at` sebagai proksi atau snapshot HRIS berkala |
| Riwayat kelas/asrama | `kesiswaan_history` per tahun ajaran, unik per siswa+TA | Tidak ada mutasi bulanan; proyeksi bulanan harus dari skenario HRIS |
| Rombel historis | `rombel` tanpa tahun ajaran | Jangan jadikan rombel dimensi historis; pakai `kesiswaan_history.rombel_id` |
| JP guru | `akademik_jadwal` + `akademik_setting_jp.durasi_menit` | Konversi JP→menit tersedia; nomor JP dari urutan `jam_mulai` |
| Coverage musyrif | `penugasan_musyrif` tanpa shift/jam | Aturan minimum petugas/shift harus data baru HRIS atau perluasan HIBRO |
| Kapasitas pegawai | `absensi_pegawai` harian tanpa jam | Kapasitas kerja = kebijakan HRIS + jadwal, bukan absensi |
| Upah lama | hanya `kepegawaian_kontrak.gaji_kontrak` | Baseline upah harus diverifikasi isinya lewat Q7 |

## 8. Langkah berikutnya

1. ~~Jalankan Q1–Q14~~ **selesai 7 Des 2026**, seluruhnya tercatat di §9.
2. ~~Jalankan Q15 (kalender `is_hari_efektif` + jenjang tertinggi)~~
   **selesai 7 Des 2026** — libur ada via `tipe='libur'` (24 entri);
   jenjang tertinggi hanya SMA/S1/S2. Rincian §9 subbagian Q15.
3. Setelah itu: kunci blueprint, revisi DDL `db/hris/`, lalu validasi di
   Supabase (butuh juga aksi A4 `.env` dan A5 ekspos schema `hris`).

## 9. Hasil SQL Editor (Q1–Q15), 7 Des 2026

Bukti mentah: `hasil_q1-q7.md`, `hasil-sql-q8-q14.md`, dan `hasil-sql-q15.md`
(dijalankan pengguna di SQL Editor, read-only).

### Q1 — Kolom live (tipe, nullable, default)

23 tabel terkonfirmasi. Kolom baru yang mengubah/melengkapi pemetaan:

| Temuan | Dampak |
|---|---|
| `absensi_pegawai` ternyata punya `jenis_absen` (masuk/pulang), `waktu_absen` (timestamptz), GPS/foto | **Koreksi fakta lama** "harian tanpa jam masuk/keluar" — jam absen ada; tetap bukan bukti kapasitas mengajar |
| `akademik_jadwal.cabang_id` ada (nullable, FK) | jadwal bisa difilter per cabang |
| `akademik_kalender.is_hari_efektif` ada (boolean NOT NULL default false) | Q15 menemukan 4 entri bernilai `true`; ini belum membuktikan cakupan hari efektif |
| `kepegawaian` punya `npwp`, `nama_bank`, `nomor_rekening`, `nama_pemilik_rekening` | data pembayaran tersedia untuk keperluan payroll nanti |
| `kesiswaan` punya `dari_kelas`, `alasan_pindah`, `jalur_masuk` (beasiswa/reguler) | konteks mutasi tersedia (tanpa tanggal) |
| `cabang.lokasi` (text NOT NULL) | membantu pemetaan cabang→UMK |
| `users_hibro.role` CHECK memuat **`direktur_pendidikan`** (valid tapi 0 user memakainya — Q10) | akun Direktur bisa dibuat dengan role ini, atau lewat mandat HRIS (D11) |
| `kepegawaian.user_id` dan `users_hibro.id` keduanya FK `auth.users` | dua jalur tautan akun–pegawai; `users_hibro.kepegawaian_id` UNIQUE → **1 akun per pegawai** |
| `kesiswaan.default_password`, `must_change_password` | praktik keamanan HIBRO; HRIS tidak menirunya |

### Q2 — Constraint (PK/unique/FK/check)

- **`user_roles.role_id` TIDAK punya FK** ke tabel mana pun (bukti constraint
  level) — nilai role_id menggantung; tabel `roles` ada (Q11) tetapi tanpa
  relasi terpaksa. RPC `get_user_role_keys` tetap sumber role efektif.
  Unique `(user_id, role_id)`.
- `akademik_jadwal`: unique slot `(TA, rombel, semester, hari_ke, jp_mulai,
  minggu_ke)`; CHECK `hari_ke` 1–7, `minggu_ke` 1–52 → jadwal adalah slot
  per rombel per minggu (konsisten D25: beban per rombel bisa dihitung).
- `akademik_setting_jp`: unique `(TA, cabang, jam_mulai)`; `durasi_menit`
  integer nullable **default 45**.
- **`penugasan_musyrif`: partial unique `(kepegawaian_id, tahun_ajaran_id)
  WHERE status='active'`** → satu musyrif hanya boleh punya **satu penugasan
  aktif per TA** (tidak bisa multi-asrama aktif bersamaan).
- `kesiswaan_history`: unique `(kesiswaan_id, tahun_ajaran_id)` — terkonfirmasi.
- `kepegawaian`: `nip_hsi` UNIQUE, `public_token` UNIQUE, status CHECK
  `active/inactive/resigned`; CHECK `atasan_langsung_id <> id` (NOT VALID).
- `kepegawaian_kontrak`: `jenis_kontrak` CHECK `tetap/kontrak/honorer/magang/
  probation`; `status` CHECK `draft/aktif/selesai/diperpanjang/diputus/
  dibatalkan`; `nomor_kontrak` UNIQUE.
- `kesiswaan.status` CHECK: `aktif/nonaktif/alumni/lulus/pindah/keluar/cuti`.
- `tahun_ajaran`: `tanggal_mulai`/`tanggal_selesai` NOT NULL + CHECK
  `selesai > mulai` → pemetaan TA→bulan kalender bisa dilakukan.

### Q3 — Index

Semua FK penting ter-index; `kepegawaian` ter-index pada `tanggal_awal_masuk`,
`jabatan_id`, `status`; `kepegawaian_kontrak` pada `kepegawaian_id`,
`tanggal_selesai`; `akademik_jadwal` pada `guru/rombel/TA/minggu/cabang`.
Tidak ada temuan yang mengubah rancangan HRIS. (Catatan: nama index lama
`idx_kepegawaian_nip_hsinikn` sebenarnya pada kolom `nip_hsi`.)

### Q4 — RLS + policy (TEMUAN KEAMANAN KRITIS)

1. **`users_hibro`: RLS DISABLED (`rls=false`)** meski banyak policy dibuat —
   policy itu tidak aktif. Dikombinasikan grant penuh (Q5), **role anon dapat
   membaca DAN menulis** `users_hibro` (email, no_hp, role, kepegawaian_id,
   is_active). Kebocoran 557 baris yang terdeteksi probe kini terkonfirmasi
   penyebabnya + risiko tulis. Ini masalah HIBRO; HRIS hanya melaporkan.
2. **Policy catch-all `using=true` untuk `authenticated`** pada `kepegawaian`
   (SELECT/INSERT/UPDATE/DELETE), `kepegawaian_kontrak` (termasuk baca
   nominal), `kepegawaian_pendidikan_*` (ALL), `jabatan`, `rombel`, `kelas`,
   `asrama`, `cabang`, `tahun_ajaran`, `akademik_kalender` (ALL) → **setiap
   akun ter-login — termasuk akun santri/wali — dapat membaca/mengubah tabel
   tersebut**. Konsekuensi upah: begitu `kepegawaian_kontrak` terisi, nominal
   terbaca oleh semua user ter-login.
3. `kesiswaan`: policy anon `SELECT ... WHERE status='aktif'` bernama
   "Allow anon SELECT kesiswaan for perizinan" → kebocoran 204 baris
   NIK/alamat **disengaja** oleh desain HIBRO.
4. Policy admin scope-cabang (teks `users_hibro.cabang`) ada pada
   `users_hibro` — preseden pemisahan scope per cabang.
5. Tabel lain RLS aktif (`force=false`); helper `check_user_role()` dipakai
   luas di policy.

### Q5 — Grant anon/authenticated

`anon` dan `authenticated` menerima **hak DML penuh** (INSERT/SELECT/UPDATE/
DELETE bahkan TRUNCATE) pada 9 tabel sensitif: `absensi_pegawai`,
`akademik_jadwal`, `kepegawaian`, `kepegawaian_kontrak`, `kesiswaan`,
`kesiswaan_history`, `penugasan_musyrif`, `user_roles`, `users_hibro`.
Proteksi efektif hanya berasal dari RLS/policy — dan `users_hibro` tidak
memilikinya (Q4). PostgREST tidak mengekspos TRUNCATE, jadi jalur praktis
anon adalah read/write baris; tetap kelebihan hak yang perlu ditinjau pemilik
HIBRO.

### Q6 — Kelengkapan data pegawai

| Item | Nilai | Catatan |
|---|---|---|
| Total pegawai | 72 | active 56, resigned 16 |
| `status_kepegawaian` | kontrak 47, tetap 22, null 3 | teks bebas, tanpa CHECK |
| `jabatan_id` null | 2 | 2 di antaranya punya teks jabatan; teks null 3 |
| `tanggal_awal_masuk` null | **0** | masa kerja (D7) dapat dihitung untuk semua pegawai |
| `tmt_pengangkatan` null | 3; `awal_masuk > tmt` 2 | D7 memakai `tanggal_awal_masuk`, aman |
| `sumber_gaji` | Yayasan 67, Lainnya 2, null 3 | sumber dana, bukan nominal |
| Relasi cabang / bidang | 72 / 54 | 18 pegawai tanpa bidang |
| **Pendidikan formal** | **hanya 32 dari 72** | **40 pegawai tanpa baris pendidikan** → skala upah D8 incomplete bagi mayoritas |
| Jenjang (baris) | SD 17, SMP 18, SMA 24, S1 25, S2 2 | 86 baris untuk 32 orang (multi-jenjang); D3 tidak muncul; **SD/SMP/S2 belum dipetakan D8** |
| Tautan akun | `user_id` 65, `users_hibro.kepegawaian_id` 65, rusak 0 | 7 pegawai tanpa akun login |

### Q7 — Kontrak & nominal: **KOSONG**

`kepegawaian_kontrak` **0 baris** — `gaji_kontrak`/`tunjangan` tidak ada yang
terisi; `v_kontrak_aktif` pasti kosong juga.

**Implikasi besar:** tidak ada baseline upah lama sama sekali di HIBRO.
Penetapan upah resmi HRIS **mulai dari nol**: skala rekomendasi mesin upah
menjadi titik awal, Direktur menetapkan per pegawai. Rancangan anggaran
(existing = keputusan resmi yang efektif) sudah tepat — `budget.js`
menandai pegawai tanpa nominal resmi sebagai *belum dapat dihitung*, bukan
nol. Pola status `kepegawaian_kontrak` (draft/aktif/…/dibatalkan) bisa
diambil sebagai referensi siklus kontrak untuk `hris_wage_decisions`.

### Q8 — Populasi santri

| Item | Nilai | Catatan |
|---|---|---|
| Total baris `kesiswaan` | 252 | aktif 204, alumni 41, keluar 2, nonaktif 1, pindah 4 |
| Per cabang | Purworejo 133, Bekasi 58, Sukabumi 61 | **A6 terkonfirmasi**: 3 cabang sesuai pemetaan UMK D5 |
| `kelas_id`/`rombel_id`/`asrama_id` null (aktif) | 0 / 0 / 0 | relasi wajib santri aktif lengkap |
| **`tahun_ajaran_id` null (aktif)** | **137 dari 204** | tautan TA aktif harus lewat `kesiswaan_history`, bukan kolom `kesiswaan` |
| **`tanggal_keluar` terisi** | **0** | kolom ada tetapi tidak pernah diisi, termasuk untuk status keluar/alumni/pindah |
| `created_at` | 2026-01-18 .. 2026-09-17 | bukan tanggal masuk yang sahih (indikasi import massal awal 2026) |
| `nis` duplikat | 0 | — |
| History | 527 baris, 252 siswa unik | per TA: 2022/23=13, 2023/24=41, 2024/25=92, 2025/26=170, **2026/27=211 (TA aktif)**, 2027/28=0 |
| Aktif tanpa history di TA aktif | 0 | coverage history TA aktif penuh |
| Aktif beda kelas vs history TA aktif | 0 | kelas konsisten |
| **Aktif beda asrama vs history TA aktif** | **9** | inkonsistensi data perlu dilaporkan di UI sensus |
| Kelas aktif | "10"=68, "11"=89, "12"=47 | `nama_kelas` hanya tingkat; kelas bukan dimensi unit yang lebih granular |
| Asrama | 20 asrama berisi 9–18 santri aktif | total 204 ✓ |

**Implikasi:** baseline bulanan dari data historis HIBRO **tidak mungkin**
(tidak ada tanggal masuk/keluar yang terisi) → snapshot HRIS + asumsi manual
(D20) adalah satu-satunya jalur. Tautan TA/kelas/asrama santri aktif yang
otoritatif = `kesiswaan_history` TA aktif.

### Q9 — Penugasan, jadwal, sesi, kalender

| Item | Nilai | Catatan |
|---|---|---|
| `penugasan_musyrif` | 28 baris, 22 musyrif unik | tanpa tingkat_kelas 0, tanpa TA 0, duplikat 0; TA 2025/26=12, 2026/27=16 |
| **Musyrif tanpa asrama** | **4** | baris penugasan tanpa asrama_id |
| Musyrif per asrama | umumnya 1; Ibnu T. A/B, Adz-Dzahabi, Ibnu Hajar=2; An-Nawawi=3 | campur dua TA |
| Asrama bertugas tanpa santri aktif | Imam Muslim, Abu Hatim | ada musyrif, 0 santri |
| `akademik_guru_mapel` | 106 baris, 30 guru unik, 18 rombel | TA 2026/27=51; semua kepegawaian valid |
| **`akademik_jadwal`** | **18.311 baris, 100% `guru_id` NULL** | TA 2026/27=18.283; semua `is_active` |
| `akademik_setting_jp` | Purworejo 41, Bekasi 38, Sukabumi 36 baris | **`durasi_menit` 15..300** — variasi besar (per kategori) |
| `akademik_kalender` | 167 baris, **`is_libur` true: 0** | Q15 menemukan 24 entri bertipe `libur` |

**Implikasi penting (mengubah blueprint):**

1. **Beban JP per guru tidak dapat dihitung dari jadwal** — FK `guru_id` ada
   tetapi isinya kosong untuk seluruh 18.311 baris. Yang masih bisa dihitung:
   beban per rombel (slot jadwal per rombel ada). Atribusi ke guru memerlukan
   salah satu: (a) HIBRO mengisi `guru_id` (perlu usulan ke pemilik HIBRO),
   (b) input beban guru manual di HRIS, (c) hanya gap agregat guru
   (total beban rombel vs kapasitas total guru). → butuh keputusan (D25).
2. Q9 hanya menghitung penanda `is_libur`. Q15 menemukan entri dengan
   `tipe='libur'`; kelengkapan dan cakupan pertemuan masih perlu divalidasi.
3. **Durasi JP 15–300 menit** → asumsi "satu durasi per TA/cabang" tidak
   sahih; `akademik_setting_jp` punya banyak baris (per `kategori_id`) —
   aturan memilih durasi untuk slot jadwal tertentu perlu didefinisikan.

### Q10 — Auth: user, role

| Item | Nilai |
|---|---|
| `users_hibro` total | 557 (nonaktif 16) |
| Distribusi role | santri 252, wali_santri 233, guru 26, musyrif 22, admin 11, super_admin 4, kepala_asrama 4, kepala_sekolah 2, staff 2, guru_ekskul 1 |
| Tanpa `kepegawaian_id` | 492 (hanya 65 tertaut pegawai — akun santri/wali memang tak tertaut) |
| Tanpa role | 0 |
| `user_roles` | 560 baris; `role_id` null 0; user_id valid semua; **4 user punya >1 role** |

**Implikasi:** tidak ada role `direktur` di HIBRO. Persona "Direktur" pada
matriks akses HRIS harus dipetakan ke akun nyata (super_admin/admin tertentu)
melalui mandat HRIS — konsisten dengan prinsip "role ≠ kewenangan upah" (D11,
nama penetap belum diisi).

### Q11 — Tabel/view role/permission

Ditemukan: `roles (id, role_key, role_name, …)`, `role_permissions`,
`user_roles`, `v_roles_with_permissions`, `backup_roles_rename`, `roles_backup`,
`jabatan.permissions`, `pengabdian_role`, `penugasan_role`, `sow_template.role_id`.

**Implikasi:** tabel definisi role **ada** (`roles.role_key`). **Q2 menjawab:
`user_roles.role_id` tidak memiliki FK** ke tabel mana pun — nilai role_id
menggantung meski tabel `roles` ada. RPC `get_user_role_keys` tetap sumber
role efektif yang terverifikasi berjalan.

### Q12 — Kolom bernuansa upah

Kolom upah pegawai di seluruh schema `public`:
`kepegawaian.sumber_gaji` (sumber dana, bukan nominal),
`kepegawaian_kontrak.{gaji_kontrak, tunjangan}`, **`v_kontrak_aktif.{gaji_kontrak,
tunjangan}` (view baru ditemukan)**. Kolom `potongan`/`nominal_potongan` di
`keringanan_biaya_keuangan`/`tagihan_siswa_keuangan` adalah keuangan santri,
bukan upah pegawai.

**Implikasi:** klaim "nominal upah lama hanya di `kepegawaian_kontrak`"
terkonfirmasi (plus view-nya). **Q7 menjawab: tabelnya kosong (0 baris)** —
tidak ada baseline upah lama; lihat subbagian Q7 di atas.

### Q13 — Tabel yang merujuk pegawai

37 tabel/view memakai `kepegawaian_id`/`pegawai_id`. Yang relevan dan **baru
terpetakan**: `pengajuan_cuti` (data cuti → sumber ketersediaan kapasitas),
`kepegawaian_jabatan` (relasi jabatan pegawai → relevan D9 multi-jabatan),
`wali_kelas`, `kepala_asrama` + `penugasan_kepala_asrama`,
`penugasan_luar_pegawai`, `halaqah_musyrif_tahfidz`, `struktur_organisasi`,
`kepegawaian_dokumen`, `kepegawaian_keluarga`, `notifikasi`, `ujian`,
`formulir_jurnal_*`, `token_musyrif_keasramaan`, beberapa tabel backup, dan
view `v_wali_kelas`, `v_struktur_organisasi`, `v_absensi_pegawai_detail`,
`v_hari_tidak_aktif_pegawai`, `v_jurnal_*`.

Struktur tabel baru ini belum diverifikasi (di luar cakupan Q1) — perlu probe
kecil bila HRIS akan memakainya (khususnya `pengajuan_cuti` dan
`kepegawaian_jabatan`).

### Q14 — View musyrif & fungsi

- `v_penugasan_musyrif` = `penugasan_musyrif` LEFT JOIN `kepegawaian`
  (**mengekspos `no_hp`, `email` musyrif**), `asrama`, `cabang`, `tahun_ajaran`;
  kolom `kelas` di view = `tingkat_kelas`. → Sumber kebocoran anon 28 baris
  terkonfirmasi dari view ini; perbaikan policy tetap urusan pemilik HIBRO.
- Fungsi `security_definer=true`: `get_setting_jp_publik`, `get_user_role_keys`,
  `rekap_absensi_ujian`, `salin_ujian`; `migrate_kesiswaan_kelas` = false.

### Q15 — Lanjutan kecil (7 Des 2026)

Bukti mentah: `hasil-sql-q15.md`.

| Item | Nilai | Catatan |
|---|---|---|
| `is_hari_efektif=true` | **4** (semua tipe `kegiatan`) | penanda hari-efektif praktis tidak dipakai |
| `tipe='libur'` | **24** | **libur ADA di kalender**, tetapi lewat `tipe`, bukan kolom `is_libur` (Q9: `is_libur`=0) |
| `tipe` lain | `kegiatan` 126 (4 efektif), `ujian` 13, `lainnya` 4 | 167 total |
| Rentang kalender | 2026-06-29 .. 2027-07-10 | ≈ rentang TA 2026/2027 |
| Jenjang tertinggi | S1 20, SMA 10, S2 2 (total 32) | SD/SMP hanya jenjang menengah, bukan tertinggi → pemetaan D8 cukup menambah **S2** + kebijakan bagi **40 pegawai tanpa pendidikan** |

**Implikasi:**

1. **D17 bisa di-upgrade**: sumber libur = baris `tipe='libur'` (rentang
   tanggal, bisa scoped kelas/rombel via `kelas_ids`/`target_kelas`), bukan
   `is_libur`. Untuk menjadikannya pembanding, cocokkan tanggal dan scope
   masing-masing pertemuan; satu hari libur tidak membatalkan satu minggu.
   Total jam guru tetap diinput manual (D25).
2. **D8 mengerucut**: nilai yang benar-benar dibutuhkan untuk data nyata =
   S2 (2 orang) + perlakuan 40 pegawai tanpa baris pendidikan. SD/SMP tidak
   muncul sebagai jenjang tertinggi.

## 10. Berkas verifikasi

| Berkas | Isi |
|---|---|
| `probe-schema.mjs` | probe tabel/kolom/relasi target + kandidat payroll |
| `probe-schema-lanjutan.mjs` | uji semua kandidat kolom dari SQL lokal + kolom otoritatif tabel terbaca |
| `probe-final.mjs` | kolom terlewat, tabel role, absensi pegawai, keterbacaan anon |
| `ekstrak-kolom-sql.mjs` | ekstraksi kandidat kolom dari 291 file SQL HIBRO |
| `schema-probe-report.json` | hasil probe pertama |
| `schema-live-kolom.json` | hasil probe lanjutan |
| `schema-probe-final.json` | hasil probe penutup |
| `kolom-kandidat-sql.json` | kandidat kolom per tabel + file sumber |
| `VERIFIKASI-SQL.sql` | skrip SQL Editor Q1–Q15 |
| `hasil_q1-q7.md` | **bukti mentah hasil Q1–Q7 (7 Des 2026)** |
| `hasil-sql-q8-q14.md` | **bukti mentah hasil Q8–Q14 (7 Des 2026)** |
| `hasil-sql-q15.md` | **bukti mentah hasil Q15 (7 Des 2026)** |

Semua probe hanya membaca; tidak ada perubahan pada HIBRO.
