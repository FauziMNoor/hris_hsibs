# Verifikasi schema HIBRO (struktural, live)

Tanggal probe: 6 Desember 2026. Proyek: `ypggwejfeywznuqkuwlh` (HIBRO).
Status: **verifikasi struktur selesai; verifikasi isi/constraint/RLS menunggu
hasil `VERIFIKASI-SQL.sql` dijalankan di SQL Editor.**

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
  (`gaji_kontrak`, `tunjangan`); tidak ada tabel payroll di schema `public`
  (Q12 memastikan seluruh kolom bernuansa upah).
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

## 8. Langkah berikutnya (butuh aksi pengguna)

Jalankan `VERIFIKASI-SQL.sql` di Supabase SQL Editor, satu blok per Run
(Q1–Q14), lalu tempel hasilnya. Blok tersebut read-only dan menjawab:

- Q1–Q5: tipe, constraint, index, RLS/policy, grant (termasuk sumber kebocoran anon)
- Q6: kelengkapan data pegawai, dua tanggal masa kerja, pendidikan, relasi unit
- Q7: apakah `kepegawaian_kontrak` berisi nominal dan berapa rentangnya
- Q8: populasi santri, relasi wajib, coverage history, mismatch kelas/asrama
- Q9: penugasan musyrif, guru-mapel, jadwal, sesi, kalender
- Q10–Q11: role efektif dan tabel role/permission
- Q12–Q13: seluruh kolom upah dan seluruh tabel yang merujuk pegawai
- Q14: definisi view musyrif dan fungsi terkait

Setelah hasil masuk, blueprint dapat dikunci menjadi rancangan tabel HRIS final.

## 9. Berkas verifikasi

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
| `VERIFIKASI-SQL.sql` | skrip SQL Editor Q1–Q14 |

Semua probe hanya membaca; tidak ada perubahan pada HIBRO.
