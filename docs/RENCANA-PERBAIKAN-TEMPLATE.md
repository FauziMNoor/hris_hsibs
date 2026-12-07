# Rencana Perbaikan — Penyelarasan dengan Template Referensi

Status: disetujui pengguna, 7 Des 2026.
Referensi: `contoh_template_yangbenar/` (`Spesifikasi_Logika_HRIS_HSIBS.md` +
`pemetaan-pegawai-hsibS.html`) dan workbook asli `template_excelapp_hr/`
(`Perhitungan_Manpower_2027.xlsx`, `skala_upah/Upah-Yayasan-Pendidikan-Struktur-Skala.xlsx`).

Dokumen ini menggantikan urutan langkah di AGENTS.md §7 lama. Mesin hitung
(`src/lib/hris/calc/`, 67 unit test paritas Excel) **tetap dipakai**; yang berubah
adalah fokus modul, UI, dan struktur data pendukung.

## 1. Keputusan pengguna (7 Des 2026)

1. Modul lama **dihapus**: "Rencana upah pokok" (workflow mandat/penetapan,
   `/dashboard/upah`) dan "Beban & proyeksi tenaga" (input jam guru,
   `/dashboard/manpower`), termasuk "Simulasi upah" lama yang digantikan
   halaman baru.
2. **Struktur & Skala Upah** dibangun lebih dulu.
3. **Data pegawai diambil dari HIBRO** (read-only) agar terintegrasi; data upah
   (gaji pokok aktual, parameter, evaluasi) tetap milik HRIS karena HIBRO
   memang tidak menyimpan data upah (`kepegawaian_kontrak` kosong, Q7).
4. Tabel/RPC `db/hris/` yang tidak terpakai di arah baru masuk **rencana
   penghapusan** (schema masih draf dan belum pernah terpasang — penghapusan
   berarti menyunting DDL, bukan migrasi DROP).
5. Menu hanya menampilkan fitur yang sudah dibangun (pola aplikasi saat ini).

## 2. Ringkasan analisis template

Template meminta dua fitur inti:

| Fitur | Isi | Mesin yang dipakai |
|---|---|---|
| **Perencanaan & Pemetaan Pegawai** | Filter tahun/bulan/kampus/divisi → KPI (kebutuhan, tersedia, kekurangan, santri terlayani) → grafik 12 bulan → tabel per peran dengan 3 dasar hitung: **rasio santri**, **beban kerja**, **posisi struktural** → modal rincian → alur rencana (draf→diajukan→ditinjau→disetujui) → kandidat pipeline | `requiredByRatio`, `activityRequirement`, `projectMonthly`, `capacityForWorkType`, `combineRequirements`, `gapProjection` |
| **Struktur & Skala Upah** | Parameter (UMK, UMK simulasi, jarak, lebar, kenaikan/tahun, tambahan pendidikan) → tabel rentang golongan → evaluasi jabatan (5 faktor × bobot × level → skor → golongan) → cek posisi gaji + compa-ratio → daftar pegawai di bawah UMK baru → simulasi anggaran per golongan (lama vs baru) | `buildSalaryStructure`, `scoreJob`, `gradeForScore`, `individualSalaryScale`, `salaryStatus`, `compaRatio`, `simulateUmk` |

Rumus Excel pada spesifikasi sudah diverifikasi ulang langsung dari workbook
(ekstraksi XML sheet, 7 Des 2026) dan cocok dengan mesin hitung yang ada,
termasuk: pembulatan berantai per langkah, LOOKUP batas bawah golongan,
jadwal interval `MOD(bulan−mulai, MAX(1,interval))`, FT/PT dijumlah terpisah
sebelum pembulatan, fallback pendidikan SMA (mesin HRIS menandai belum
terpetakan, bukan diam-diam SMA).

## 3. Disposisi schema `db/hris/` (draf, belum pernah terpasang)

### 3.1 Tabel

| Tabel | Disposisi | Alasan |
|---|---|---|
| `hris_policy_versions` | **Pertahankan** | Parameter berversi untuk kedua fitur (UMK/jarak/lebar/tenure/pendidikan/bobot; kapasitas/produktivitas). |
| `hris_job_evaluations` | **Pertahankan** | Evaluasi jabatan 5 faktor → skor → golongan (spesifikasi §4.1). |
| `hris_grade_ranges` | **Pertahankan** | Rentang golongan min/mid/maks (spesifikasi §4.2). |
| `hris_wage_calculations` | **Hapus** | Hasil turunan; template menghitung on-the-fly dan memisahkan input dari hasil turunan (§5). Snapshot cukup disimpan pada riwayat upah. |
| `hris_wage_decisions` | **Pertahankan, sederhanakan** | Menjadi riwayat upah pegawai (gaji aktual + tanggal berlaku + alasan) yang dibutuhkan Cek Posisi Gaji & pemeriksaan UMK. Workflow usulan/tinjau/terima pada RPC dihapus; aturan "revisi = entri baru bertanggal, histori tidak ditimpa" tetap. |
| `hris_planning_scenarios` | **Pertahankan, perluas** | Wadah rencana kebutuhan + horizon + status + asumsi. Perluasan: kolom alur usulan (diajukan/ditinjau/disetujui/dikembalikan + alasan) untuk Fase 3. |
| `hris_population_snapshots` | **Pertahankan** | Bukti jumlah santri per bulan (dasar rasio). |
| `hris_population_forecasts` | **Pertahankan** | Proyeksi santri per bulan. |
| `hris_staffing_rules` | **Pertahankan, perluas** | Rasio santri per layanan/kelompok + relation + pooling. Perluasan: metode **posisi struktural** (formasi) sebagai `requirement_kind` baru atau kolom `formation_count`. |
| `hris_workload_items` | **Pertahankan** | Aktivitas beban kerja (durasi/frekuensi/jadwal/produktivitas/cadangan) — menggantikan input khusus guru. |
| `hris_employee_capacity` | **Pertahankan** | Kapasitas aktual per pegawai per bulan (spesifikasi §3.3). |
| `hris_allocations` | **Pertahankan** | Alokasi/penugasan perencanaan (spesifikasi §3.3). |
| `hris_staffing_results` | **Pertahankan** | Hasil kebutuhan/gap per bulan. |
| `hris_shifts` | **Hapus** | Tidak ada di template (coverage shift tidak menjadi metode hitung). Dibangun ulang bila dibutuhkan. |
| `hris_shift_assignments` | **Hapus** | Idem. |
| `hris_budget_lines` | **Hapus** | Tidak ada di template; anggaran template = simulasi UMK (perhitungan), bukan baris biaya per pegawai. Dibangun ulang saat modul anggaran resmi. |
| `hris_teacher_monthly_workloads` | **Hapus** | Milik modul beban guru yang dihapus; digantikan `hris_workload_items` untuk beban berbasis aktivitas/jam. |
| `hris_access_grants` | **Pertahankan** | Mandat fail-closed (aturan proyek #6). |
| `hris_audit_events` | **Pertahankan** | Jejak perubahan (spesifikasi §2). |

### 3.2 RPC

| RPC | Disposisi |
|---|---|
| `hris_get_access`, helper sesi/mandat, `hris_log_audit_event` | **Pertahankan** |
| RPC 08 (upah): `hris_get_wage_employees`, `hris_calculate_wage`, `hris_submit_wage_decision`, `hris_get_wage_proposals`, `hris_get_my_wage_proposals`, `hris_approve_wage_decision`, `hris_reject_wage_decision`, `hris_get_wage_history`, `hris_require_wage_permission` | **Hapus** — diganti set RPC ramping: baca/simpan kebijakan upah, baca/simpan evaluasi jabatan, baca/simpan riwayat upah (Fase 1c) |
| RPC 09 (beban guru): `hris_get_manpower_branches`, `hris_get_teacher_scenarios`, `hris_create_teacher_scenario`, `hris_get_teacher_workloads`, `hris_save_teacher_workload` | **Hapus** |
| RPC 10 (proyeksi guru): `hris_save_manpower_parameters`, `hris_get_manpower_parameters`, `hris_save_teacher_allocations`, `hris_get_teacher_capacity`, `hris_save_staffing_results`, `hris_get_staffing_results`, `hris_mark_teacher_projection_stale`, `hris_save_teacher_projection`, `hris_require_manpower_*` | **Hapus** — diganti RPC rencana kebutuhan (Fase 3) |

### 3.3 Tabel baru (ditambah sesuai fase)

| Tabel | Fase | Isi |
|---|---|---|
| `hris_umk_scenarios` (atau `policy_kind` baru `umk_simulation`) | 2 | Skenario UMK: wilayah/cabang, periode, UMK lama & baru, versi struktur, jumlah per golongan, ringkasan (spesifikasi §2, §4.3). |
| `hris_candidates` | 3 | Kandidat rekrutmen: posisi & kampus tujuan, tahap seleksi, tanggal mulai rencana, alokasi disetujui, `pegawai_id` saat resmi bergabung (spesifikasi §2, §3.3.5). |
| `hris_position_formations` (atau perluasan `hris_staffing_rules`) | 3 | Formasi posisi struktural per cakupan/periode. |

Divisi (Pendidikan/Kesiswaan/Pengasuhan/TU) ditunggu verifikasi struktur
`struktur_organisasi`/`bidang` HIBRO sebelum diputuskan baca dari master atau
tabel referensi HRIS sendiri — tidak menggandakan master tanpa alasan.

## 4. Fase perbaikan

### Fase 1 — Struktur & Skala Upah (prioritas, dikerjakan sekarang)

1. **1a Hapus modul lama** (file section, route, menu, kartu dasbor).
2. **1b Halaman `/dashboard/struktur-upah`** (browser-first, tanpa API dulu):
   - Panel parameter: UMK dasar, UMK simulasi, jarak golongan %, lebar rentang
     %, kenaikan per tahun %, tambahan SMA/D3/S1 % — default CONTOH.
   - Tabel rentang upah per golongan (skor, min, tengah, maks).
   - Evaluasi jabatan: bobot 5 faktor + level 1–5 → skor + golongan
     (validasi total bobot 100%).
   - Posisi gaji: golongan, masa kerja, pendidikan, gaji pokok → skala
     pembanding, status, compa-ratio, selisih vs UMK simulasi.
   - Tabel pegawai (roster): muat dari HIBRO `kepegawaian` (nama, jabatan,
     masa kerja dari `tanggal_awal_masih`, pendidikan formal bila ada) +
     input gaji pokok manual per baris (HIBRO kosong) + tambah/hapus baris.
   - Simulasi anggaran per golongan: jumlah manual (CONTOH) atau dari roster
     (sumber jumlah ditampilkan + selisih vs total referensi) → bulanan lama
     vs baru, selisih, tahunan.
3. **1c RPC ramping** (setelah schema terpasang di proyek uji): kebijakan,
   evaluasi jabatan, riwayat upah; UI memakai fallback "schema belum tersedia"
   (pola `PGRST106` saat ini).

### Fase 2 — Perencanaan & Pemetaan Pegawai

1. Halaman `/dashboard/perencanaan-pegawai`: filter tahun/bulan/kampus/divisi,
   4 KPI, grafik 12 bulan (kebutuhan vs tersedia), tabel per peran dengan 3
   metode (rasio/beban/struktural) — semua angka dihitung mesin, status
   "Parameter belum lengkap" bila input kosong.
2. Integrasi data: santri aktif per bulan/kelompok dari HIBRO (`kesiswaan`
   + `kesiswaan_history` untuk TA aktif), pegawai + penugasan dari HIBRO,
   populasi proyeksi dari `hris_population_forecasts`.
3. Modal rincian per peran (metode, rumus, pegawai pengisi, kandidat relevan).

### Fase 3 — Rencana kebutuhan & kandidat

1. Form usulan kebutuhan (pilih metode, isi jadwal/parameter) → hasil per
   bulan → alur draf/diajukan/ditinjau/disetujui/dikembalikan (alasan,
   penanggung jawab, tanggal efektif).
2. Kandidat pipeline + konversi ke pegawai (alokasi kandidat keluar dari
   proyeksi saat sudah terwakili pegawai).

### Fase 4 — Laporan/ekspor

Ekspor memakai filter aktif, tanggal acuan, versi parameter, satuan, dan hak
akses yang sama dengan layar (fungsi domain yang sama).

## 5. Kasus penerimaan (target uji, dari spesifikasi §6)

| Kasus | Harapan |
|---|---|
| Beban kerja 2 jam × 12, produktivitas 60%, cadangan 10% | 24 / 40 / 44 jam |
| Jadwal Februari–Agustus interval 3 | Aktif Feb, Mei, Agu |
| Pembulatan bulanan dua aktivitas 0,4 + 0,4 | 0,8 eksak → 1 orang |
| Rasio 70 santri, 1:14 | 5 orang |
| Batas skor 180/181/260/261/340/341/420/421/500 | I/II/II/III/III/IV/IV/V/V |
| UMK 5.000.003, jarak 20% | Min II 6.000.004, min III 7.200.005 |
| Gol III, UMK 5jt, masa 2 th, D3 | Min 7.200.000, skala 8.136.000 |
| Gol I, masa 10 th, S1 | Skala dibatasi maks 7.000.000 |
| Simulasi UMK 5jt→5.325jt, 70/30/12/6/2 | Bulanan 826.771.200 → 880.511.328, selisih 53.740.128, tahunan ×12 |
| Gaji 5jt vs UMK baru 5.325jt | Masuk daftar, kekurangan 325.000 |
| Kapasitas kosong, kandidat terkonversi | Beban positif = belum lengkap; kandidat tidak dihitung ganda |

Kasus upah sudah teruji di `tests/hris/` (67 test). Kasus manpower ditambahkan
saat Fase 2 mengubah cara input (aktivitas per peran) — mesin sudah teruji,
yang baru adalah perakitannya di UI.
