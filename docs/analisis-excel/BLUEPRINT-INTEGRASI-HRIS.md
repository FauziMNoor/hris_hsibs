# Blueprint integrasi HRIS pondok

Tanggal pemetaan: 6 Desember 2026; dikoreksi 7 Desember 2026 setelah hasil
verifikasi Q1–Q14 lengkap.
Status: rancangan siap dikunci — struktur diverifikasi lewat PostgREST, tipe/
constraint/RLS/grant dan isi data lewat SQL Editor
([laporan](verifikasi-schema/VERIFIKASI-SCHEMA.md) §9). **Schema live
menyimpang dari file SQL lokal** — jangan memakai migrasi HIBRO sebagai acuan
field tanpa mengujinya ke database.

## 1. Sasaran dan kepemilikan

- HIBRO menjadi master pegawai, jabatan, unit, siswa/santri dan penugasan.
- HRIS menghitung kebutuhan tenaga dari rasio dan beban kerja, dapat difilter
  sampai tingkat kelas/rombel/asrama, menampilkan kebutuhan per bulan, kekurangan
  tenaga dan kapan tambahan tenaga dibutuhkan, serta dampaknya pada anggaran upah.
- HRIS menyimpan kebijakan, skenario, alokasi kapasitas, hasil perhitungan,
  penetapan resmi Direktur, tanggal berlaku dan audit.
- OKR merupakan calon integrasi baca di masa depan; belum menjadi faktor upah.
- Master tetap dibaca dari HIBRO. Snapshot keputusan adalah bukti historis
  beridentitas sumber, bukan master pegawai tandingan.
- Beban, kapasitas dan alokasi rencana diisi di HRIS. Cuti, absensi, jadwal,
  dan upah berjalan HIBRO tidak menjadi input. Anggaran memproyeksikan rencana
  upah yang disetujui dan asumsi lowongan; HRIS tidak memproses pembayaran.

## 2. Peta sumber dan batasannya

Path HIBRO di bawah relatif terhadap `D:\hibro`.

| Data | Sumber/field yang ditemukan | Pemakaian HRIS dan batasan |
|---|---|---|
| Pegawai | `kepegawaian.id`, status (CHECK active/inactive/resigned), jabatan_id, tanggal_awal_masuk, tmt_pengangkatan | ID pegawai sebagai penghubung; D7 memakai `tanggal_awal_masuk` (Q6: null 0, aman untuk semua 72 pegawai); `npwp`+rekening bank tersedia untuk payroll |
| Jabatan | `jabatan(id, jabatan, kode_jabatan)`; kepegawaian masih menyimpan teks jabatan | Gunakan ID, tandai teks lama yang belum terpetakan; jabatan bukan grade |
| Unit pegawai | `kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary)`; `kepegawaian_bidang(kepegawaian_id,bidang_id,is_primary,is_kepala)` | Keanggotaan multi-unit bukan bukti kapasitas penuh di setiap unit |
| Pendidikan | `kepegawaian_pendidikan_formal` (jenjang, nama_lembaga, tahun_lulus) dan `kepegawaian_pendidikan_informal` (nama_lembaga, tahun), FK kepegawaian_id | Live **tidak menyimpan jurusan/IPK**; normalisasi jenjang eksplisit, nilai kosong tidak otomatis SMA. **Q6: hanya 32/72 pegawai punya baris pendidikan**; jenjang nyata mencakup SD/SMP/SMA/S1/S2 (D3 tidak ada) → pemetaan D8 belum mencukupi data nyata; 40 pegawai tanpa pendidikan → skala upah berstatus belum dapat dihitung sampai kebijakan diisi |
| Kontrak/upah lama | `kepegawaian_kontrak`: tanggal_mulai, tanggal_selesai, jenis_kontrak (CHECK tetap/kontrak/honorer/magang/probation), status (CHECK draft/aktif/…/dibatalkan), gaji_kontrak, tunjangan; view `v_kontrak_aktif` | **Q7: tabel KOSONG (0 baris)** — tidak ada baseline upah lama; penetapan resmi HRIS mulai dari nol (skala rekomendasi → keputusan Direktur). Q12 memastikan tidak ada tabel payroll lain; pola status kontraknya jadi referensi siklus versi |
| Siswa aktif | `kesiswaan.id, kelas_id, rombel_id, asrama_id, cabang_id, tahun_ajaran_id, status, tanggal_keluar` | Hitung ID unik dalam cakupan; status aktif siswa memakai `aktif`. **Q8: `tanggal_keluar` tidak pernah terisi (0/252)** meski ada status keluar/alumni/pindah, dan `tahun_ajaran_id` null pada 137/204 aktif → tautan TA aktif wajib lewat `kesiswaan_history`; tidak ada tanggal masuk (`created_at` = jejak import 2026). Baseline bulanan hanya bisa dari snapshot HRIS + asumsi (D20) |
| Riwayat siswa | `kesiswaan_history`: kesiswaan_id, tahun_ajaran_id, kelas_id, rombel_id, asrama_id, cabang_id, status | Q8: 527 baris / 252 siswa unik; TA aktif 2026/2027 = 211 baris; 0 aktif tanpa history TA aktif; kelas konsisten 100%; **9 santri aktif beda asrama vs history** → dilaporkan sebagai kualitas data. Bukan riwayat mutasi bulanan |
| Kelas/rombel | `kelas(id,nama_kelas,cabang_id,status)`; `rombel(id,rombel,kelas,cabang_id,status)` | `rombel` **tanpa** `tahun_ajaran_id`, `kelas_id`, `kapasitas`; Q8: `nama_kelas` hanya tingkat ("10"/"11"/"12"). Jangan jadikan rombel/kelas dimensi historis |
| Asrama | `asrama.id, asrama, kapasitas`; migrasi menambah cabang_id | Asrama independen dari kelas; kapasitas tempat santri bukan rasio musyrif. Q8: 20 asrama berisi santri aktif; Q9: Imam Muslim & Abu Hatim punya musyrif tanpa santri |
| Tahun ajaran | `tahun_ajaran.id, tahun_ajaran, status, is_archived` | ID periode akademik berbeda dari bulan kalender; perlu pemetaan tanggal. TA aktif live = 2026/2027 |
| Guru-mapel | `akademik_guru_mapel`: kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id, is_active | Q9: 106 baris, 30 guru, 18 rombel; TA aktif 51 baris. Penugasan guru-mapel bukan jumlah jam; baris beberapa rombel tidak berarti beberapa orang |
| Jadwal guru | `akademik_jadwal`: guru_id, mata_pelajaran_id, rombel_id, tahun_ajaran_id, minggu_ke, hari_ke, jp_mulai, jp_selesai, semester_id, is_active | FK `guru_id → kepegawaian` ada, tetapi **Q9: 18.311/18.311 baris `guru_id` NULL** → beban JP per guru belum bisa dihitung dari jadwal. **D25 = B: jam mengajar per guru = input manual di HRIS** (data milik HRIS); beban per rombel dari jadwal hanya pembanding/validasi |
| Sesi/kalender | `akademik_setting_jp`: tahun_ajaran_id, cabang_id, kategori_id, jam_mulai, jam_selesai, **durasi_menit** (unique TA+cabang+jam_mulai); `akademik_kalender`: tanggal_mulai/selesai, `kelas_ids`, `tipe`, `is_libur`, `is_hari_efektif` | Q9: durasi 15–300 menit; pemetaan ke slot belum divalidasi. Q15: 24 entri `tipe='libur'` dan 4 entri ditandai efektif. Gunakan tanggal dan scope per pertemuan bila kalender dijadikan pembanding (D17). |
| Musyrif | `v_penugasan_musyrif`; `penugasan_musyrif`: kepegawaian_id, **tingkat_kelas**, asrama_id, cabang_id, tahun_ajaran_id, status | Live **tanpa `kelas_id`, shift, atau jam** → coverage shift harus data baru HRIS. Q2: **partial unique (pegawai, TA) WHERE active** → satu penugasan aktif per musyrif per TA. Q9: 28 baris / 22 musyrif; 4 penugasan tanpa asrama |
| Cuti pegawai | `pengajuan_cuti` (pegawai_id) — ditemukan Q13 | Di luar cakupan input HRIS |
| Riwayat jabatan | `kepegawaian_jabatan` (kepegawaian_id) — ditemukan Q13 | Relevan untuk multi-jabatan (D9); struktur/isinya belum diverifikasi |
| Definisi role | `roles (id, role_key, …)`, `role_permissions`, `user_roles` — ditemukan Q11 | Tabel definisi role ada (koreksi atas probe struktur). Q10: 4 user punya >1 role; **tidak ada role `direktur`** → persona Direktur dipetakan via mandat HRIS (D11), bukan role HIBRO |
| Absensi pegawai | `absensi_pegawai`: kepegawaian_id, tanggal, `jenis_absen` (masuk/pulang), `waktu_absen`, status, GPS/foto | Q1 (koreksi): jam absen **ada** (bukan sekadar status harian); tetap bukan bukti kapasitas mengajar — kapasitas dari kebijakan HRIS + jadwal/alokasi |
| Identitas login | `auth.uid()`; tautan profil `users_hibro.id → kepegawaian_id` (UNIQUE); role HIBRO untuk konteks profil | Q10: 65/557 user tertaut pegawai. Q4: RLS `users_hibro` mati. Kelayakan akses, mandat, dan scope HRIS diperiksa dari data HRIS sendiri — lihat §3. |

### Rujukan source

1. Pegawai/jabatan/unit/masa kerja: `src/sections/kepegawaian/kepegawaian-kepegawaian.jsx:88–209,275–324`;
   pendidikan: `src/actions/kepegawaian-actions-v2.js:162–188`.
2. Kontrak: `docs/Kepegawaian/create_table_kepegawaian_kontrak.sql:8–29`.
   Pencarian `gaji_kontrak` di JS/JSX `src` tidak menemukan penggunaan; ini belum
   memastikan tabel kosong atau tidak digunakan oleh jalur lain.
3. Siswa/rombel/periode: `src/sections/akademik/manage-rombel/view/manage-rombel-view.jsx:105–139`.
4. Histori: `sql/setup_kesiswaan_history_seed.sql:14–27`;
   `src/lib/rapor-data.js:38–65` memakai status siswa **saat ini** pada riwayat.
   Pola rapor ini tidak dapat disalin untuk sensus historis HRIS karena alumni
   yang dulu aktif dapat terbuang dari hitungan.
5. Asrama: `supabase/migrations/20260624_asrama_decouple_kelas.sql:11–24`;
   `20260623_asrama_kapasitas_migrate_rpc_v2.sql:11–18`;
   `20260909_asrama_add_cabang_id.sql:5–14,57–59`.
   Default kapasitas 30 dalam migrasi bukan pengesahan rasio 30 santri/petugas.
6. Guru: `src/sections/akademik/guru-mapel/view/guru-mapel-list-view.jsx:107–144`.
7. Jadwal/sesi/kalender: `src/sections/akademik/jadwal-grid/view/jadwal-grid-view.jsx:254–385`.
8. Musyrif: `src/sections/keasramaan/penugasan-musyrif-list.jsx:156–215,250–259,302–330`.
   SQL awal `sql/setup_penugasan_musyrif.sql:13–23` memakai kelas_id, sedangkan
   UI kini menulis tingkat_kelas. Kontrak adapter harus mengikuti schema aktif
   yang diverifikasi, bukan mengasumsikan SQL awal sebagai schema final.
9. Integrasi OKR: `D:\okr_hsibs\src\auth\context\supabase\auth-provider.jsx:29–71,86–95`;
   `src/auth/utils/verify-access.js:10–39`; `src/sections/okr/goals/okrs/okr-db.js:4`.

## 3. Rancangan koneksi dan akses

**Disetujui (D1–D2):** gunakan proyek Supabase HIBRO yang sama dengan schema
terpisah `hris`. Semua objek HRIS memakai prefix `hris_`. Draf DDL ada di
[`db/hris/`](../../db/hris/README.md); skema live dan izin RPC masih perlu diverifikasi.

**Larangan:** HIBRO (`D:\hibro`) dan OKR (`D:\okr_hsibs`) adalah aplikasi
produksi. HRIS hanya membaca kode/SQL/API mereka; tidak ada perubahan file,
migrasi, DDL/DML, atau policy di sana tanpa persetujuan pengguna.

- Auth memakai akun HIBRO; tidak membuat direktori akun pegawai baru.
- Identitas autentikasi berasal dari `auth.uid()`. Untuk profil, tautkan
  `users_hibro.id → kepegawaian_id`. Izin HRIS hanya berasal dari mandat
  internal yang terikat langsung pada `auth.uid()`.
- Akun bersama tidak otomatis berarti sesi login lintas domain; alur login,
  redirect dan penyimpanan sesi HRIS perlu disiapkan.
- Baca master melalui proyeksi field minimum dengan RLS; sensus dapat berupa
  agregat tanpa mengirim profil pribadi seluruh siswa ke browser.
- Mutasi penting melalui RPC transaksional: validasi input, scope, versi,
  kewenangan, penetapan dan audit harus berada dalam satu transaksi.
- Browser memakai session authenticated, bukan service-role key.
- Hak akses berlaku pada tabel, RPC, ekspor dan snapshot; menyembunyikan menu
  atau kolom UI saja tidak cukup.
- Helper akses OKR bersifat fail-open saat data gagal dibaca. Untuk nominal dan
  penetapan HRIS, kegagalan memverifikasi izin berarti akses belum terverifikasi.
  Metadata role di browser bukan sumber otorisasi server.
- **Temuan 6 Des 2026 (probe):** role anon dapat membaca 557 baris `users_hibro`
  (email, no. HP) dan 204 baris `kesiswaan` (NIK, alamat) di HIBRO. **Temuan
  7 Des 2026 (Q4/Q5) memperburuk:** `users_hibro` **RLS-nya mati** dan
  grant `anon` mencakup INSERT/UPDATE/DELETE → anon dapat **menulis**
  `users_hibro` (termasuk mengubah `role`/`kepegawaian_id`/`is_active`).
  Selain itu banyak policy HIBRO memakai `using=true` untuk `authenticated`
  (kepegawaian, `kepegawaian_kontrak`, pendidikan, jabatan, rombel, kelas,
  asrama, cabang, tahun_ajaran, kalender) → **semua akun ter-login — termasuk
  akun santri/wali — dapat membaca/mengubah** tabel-tabel itu. Perbaikan di
  sisi HIBRO bukan wewenang HRIS (cukup dilaporkan ke pemilik); namun konsekuensi
  desainnya wajib: HRIS tidak boleh memercayai integritas data
  `users_hibro`/`kepegawaian` sebagai dasar otorisasi — mandat dan scope HRIS
  diperiksa di tabel `hris_*` sendiri yang RLS-nya aktif sejak awal, dan
  nominal upah tidak pernah disimpan di tabel ber-policy longgar.
  Rincian di
  [`verifikasi-schema/VERIFIKASI-SCHEMA.md`](verifikasi-schema/VERIFIKASI-SCHEMA.md) §9.
- `user_roles.role_id`: **Q2 membuktikan tidak ada FK** ke tabel mana pun
  (meski tabel `roles` ada — Q11), dan `kepegawaian.user_id` /
  `users_hibro.id` adalah jalur ganda ke `auth.users` dengan
  `users_hibro.kepegawaian_id` UNIQUE. Jika perlu menampilkan role efektif
  HIBRO, gunakan RPC `get_user_role_keys`. Role `direktur_pendidikan`
  diizinkan oleh CHECK; Q10 tidak menemukan akun dengan role utama tersebut.

### Matriks kewenangan yang dirancang

Role Direktur/superadmin/kepsek/admin menjadi kandidat akses aplikasi, bukan
otomatis mendapat seluruh izin berikut. Nilai key role DB perlu dinormalisasi
setelah diperiksa; jangan menyamakan label UI dengan key SQL lama.

| Persona/mandat | Master dan manpower | Nominal individu | Draft upah | Penetapan |
|---|---|---|---|---|
| Admin TU tugas umum | Sesuai tugas dan scope | Tidak | Tidak | Tidak |
| Admin upah yang ditunjuk | Sesuai scope | Ya, sesuai mandat | Ya | Tidak |
| Kepsek | Tinjau scope sendiri | Hanya mandat eksplisit | Review sesuai mandat | Tidak |
| Direktur | Lingkup kewenangan lembaga | Untuk penetapan | Review | Ya |
| Superadmin teknis | Konfigurasi teknis | Tidak otomatis | Tidak otomatis | Tidak otomatis |

Scope izin dapat mencakup cabang/bidang/pegawai dan masa berlaku mandat.
Izin memilih filter tidak memperluas scope. Agregat biaya juga perlu izin
karena kelompok satu orang dapat mengungkap nominal individu.

### Kesiapan template HRIS

`D:\hris_hsiboardingschool\src\global-config.js:8,16–19` masih bernama Minimal UI
dan memakai JWT. Inventaris `src/auth/context` berisi `jwt` dan auth-context,
belum provider Supabase. Integrasi auth HIBRO, scope dan navigasi domain HRIS
masih pekerjaan implementasi, bukan kemampuan template yang sudah berjalan.

## 4. Entitas HRIS yang diusulkan

**Aturan penamaan (wajib):** semua tabel HRIS berawalan `hris_`, termasuk view,
fungsi/RPC, index, dan constraint. Nama di tabel bawah adalah nama tabel final
yang diusulkan di schema `hris`.

ID HIBRO disimpan tanpa FK lintas skema agar DDL HRIS tidak memasang trigger
pada tabel HIBRO. Keberadaan dan cakupan referensi master diperiksa lewat RPC.

| Entitas | Isi pokok |
|---|---|
| `hris_access_grants` | auth user, permission, scope, tanggal berlaku, pemberi mandat |
| `hris_policy_versions` | jenis kebijakan, versi, periode efektif, parameter, status |
| `hris_job_evaluations` / `hris_grade_ranges` | jabatan_id, lima faktor, skor, grade, rentang, versi |
| `hris_wage_calculations` | pegawai_id, tanggal hitung, snapshot pendidikan/masa kerja/jabatan, versi formula, rekomendasi |
| `hris_wage_decisions` | pegawai_id, referensi kalkulasi, nominal resmi, alasan selisih, periode berlaku, Direktur penetap |
| `hris_planning_scenarios` | baseline/alternatif, horizon, cabang, versi kebijakan, status |
| `hris_population_snapshots` | waktu pengambilan, periode, cakupan, jumlah unik, sumber, kualitas/kelengkapan |
| `hris_population_forecasts` | skenario, bulan, kelas/rombel/asrama/cabang, proyeksi dan dasar asumsi |
| `hris_staffing_rules` | rasio, minimum coverage, kompetensi, satuan beban, aturan pooling, periode berlaku |
| `hris_shifts` / `hris_shift_assignments` | jam dan minimum petugas per shift, penugasan per tanggal dan skenario |
| `hris_workload_items` | aktivitas, volume, durasi/satuan, frekuensi, kalender, kelompok kompatibilitas |
| `hris_teacher_monthly_workloads` | jam mengajar manual per guru, cabang, bulan, dan skenario; perubahan tercatat di audit |
| `hris_employee_capacity` / `hris_allocations` | pegawai_id, periode, kapasitas tersedia, alokasi unit/tugas/shift |
| `hris_staffing_results` | kebutuhan eksak, orang/FTE, tersedia teralokasi, gap, bulan kebutuhan, jejak input |
| `hris_budget_lines` | pegawai/lowongan, bulan, sumber nominal, komponen biaya, alokasi unit dan asumsi |
| `hris_audit_events` | aktor, aksi, objek/versi, waktu, perubahan dan alasan |

Ketentuan model:
- Keputusan resmi menyimpan snapshot dan referensi versi; revisi menghasilkan
  keputusan baru. Periode efektif satu komponen upah seorang pegawai tidak
  tumpang tindih; riwayat tidak ikut berubah saat master diperbarui.
- Snapshot menyimpan waktu pengambilan, asal field, versi formula dan status
  kualitas. Master yang dihapus tidak boleh menghapus bukti penetapan resmi.
- Perhitungan draft memakai versi input; penetapan menolak draft basi bila
  input berubah tanpa perhitungan ulang.
- Kapasitas/alokasi memakai rentang tanggal dan satuan konsisten. Jumlah
  alokasi seluruh unit tidak boleh melampaui kapasitas orang yang sama.
- Semua proyeksi membawa scenario_id; populasi aktual tidak ditimpa proyeksi.

## 5. Alur perhitungan manpower

1. Pilih bulan/horizon, cabang, bidang, jenis pekerjaan dan filter kelas,
   rombel/asrama. Irisan kelas+asrama berarti santri yang memenuhi keduanya.
2. Tentukan populasi: snapshot aktual pada tanggal acuan atau proyeksi skenario
   bulan terkait. Dedup menurut kesiswaan.id; siswa tanpa relasi dilaporkan
   sebagai belum terpetakan, bukan hilang dari total.
3. Tentukan aturan kebutuhan:
   - Rasio: `ceil(populasi / rasio_santri_per_petugas)` dalam kelompok yang tepat.
   - Beban: `sum(volume × durasi × frekuensi_efektif)` dalam jam yang konsisten.
   - Guru: JP dikonversi dengan durasi sesi; kalender menentukan pertemuan
     efektif. **Temuan Q9:** jadwal ada (18.311 baris) tetapi `guru_id` kosong
     semua → **D25 = B: jam mengajar per guru diinput manual di HRIS** (data
     milik HRIS, berversi per skenario); beban per rombel dari jadwal hanya
     pembanding/validasi. Q15 menemukan 24 entri `tipe='libur'`; untuk
     pembandingan jadwal, cocokkan tanggal dan scope setiap pertemuan,
     tanpa menghapus satu minggu penuh hanya karena satu hari libur.
     Jam mengajar manual sudah berupa total efektif bulanan. Jadwal/input
     yang belum terisi bukan bukti kebutuhan nol.
   - Asrama: minimum orang yang hadir bersamaan per shift merupakan kendala
     tambahan. Total jam bulanan tidak membuktikan cakupan semua shift.
4. Pool beban hanya bila pegawai kompatibel dalam kompetensi, lokasi dan waktu.
   Hitung FTE eksak dahulu, lalu pembulatan sesuai kelompok yang disepakati.
   FT/PT tidak dapat dipilih otomatis tanpa kapasitas dan aturan komposisi.
5. Rasio dan beban yang mewakili layanan **sama** tidak langsung dijumlahkan.
   Jika keduanya batas minimum dalam satuan sama, gunakan batas yang lebih
   besar; jika layanan berbeda, beban dapat ditambah. Hubungan ini harus
   menjadi konfigurasi kebijakan, bukan tebakan mesin.
6. Bandingkan dengan kapasitas dan alokasi yang direncanakan di HRIS untuk
   bulan/shift tersebut. Keanggotaan unit hanya menjadi referensi pemetaan.
7. Tampilkan kebutuhan total, eksisting teralokasi, gap FTE/jam, serta tambahan
   orang yang layak dialokasikan. `max(0,kebutuhan-tersedia)` hanya sah jika
   satuan dan kompetensinya sama; pengurangan jumlah kepala mentah tidak cukup.
8. Bulan pertama gap yang belum tertutup menjadi waktu tambahan tenaga
   diperlukan. Tanggal mulai rekrut = waktu kebutuhan dikurangi lead time
   yang ditetapkan; lead time belum tersedia bukan otomatis nol.

Filter rincian tidak boleh menggandakan orang/gaji: tampilkan headcount unik
dan alokasi FTE secara terpisah. Total kebutuhan yang dipool tidak selalu sama
dengan penjumlahan angka bulat per kelas; total dihitung ulang dari beban dasar.
Perubahan skenario subset juga harus mengecek sisa alokasi tenaga di luar filter.

Input wajib kosong, rasio nol, kapasitas nol, JP tidak terpetakan, atau cakupan
data tidak lengkap menghasilkan status **belum dapat dihitung** beserta sebab,
bukan hasil kebutuhan nol.

## 6. Proyeksi bulanan dan anggaran

- Proyeksi populasi: saldo awal + penerimaan + transfer masuk − kelulusan −
  keluar − transfer keluar, per bulan dan cohort/unit. Transfer internal
  bernilai neto nol pada total lembaga; naik kelas bukan tambahan siswa.
- Riwayat tahunan tidak membuktikan populasi tiap bulan. Untuk bulan yang tidak
  memiliki bukti, gunakan proyeksi berlabel asumsi atau tandai belum tersedia.
- Pilih satu granularitas dasar proyeksi atau aturan rekonsiliasi; jumlah kelas
  dan asrama adalah dua dimensi populasi sama, bukan dua populasi untuk ditambah.
- Anggaran untuk pegawai eksisting memakai rencana upah yang disetujui untuk
  bulan itu. Bila rencana belum tersedia, estimasi ditandai belum lengkap.
- Anggaran lowongan memakai asumsi tarif/grade dari versi kebijakan; midpoint
  boleh dipilih sebagai asumsi, tidak disebut gaji resmi calon pegawai.
- Biaya orang dibayar sekali; pembagian unit memakai proporsi alokasi. Tugas
  rangkap tidak otomatis memperoleh dua gaji dasar.
- Tunjangan, iuran pemberi kerja, THR dan biaya rekrut dipisahkan bila masuk
  cakupan anggaran. Nilai belum ditetapkan ditandai belum lengkap, bukan nol.
- Prorata pegawai masuk/keluar pertengahan bulan mengikuti kebijakan tersendiri.
- Output: biaya eksisting, tambahan tenaga, perubahan kebijakan dan total per
  bulan; selisih terhadap baseline, sumber nominal dan kelengkapan komponen.

## 7. Kontrak API logis yang disarankan

Nama endpoint/RPC belum final:

- `hris_get_access`: izin efektif dan scope dari server.
- `hris_get_master_context`: proyeksi master ber-ID dan kualitas relasinya.
- `hris_get_population_baseline`: agregat unik sesuai tanggal/periode/scope,
  timestamp, jenis sumber, jumlah belum terpetakan dan status kelengkapan.
- `hris_calculate_staffing_scenario`: validasi versi input, hasil bulanan dan
  kendala coverage; simpan run untuk reproduksi.
- `hris_calculate_wage`: rekomendasi dan rincian formula/snapshot, tanpa penetapan.
- `hris_approve_wage_decision`: cek kewenangan Direktur, alasan selisih, input basi
  dan periode tumpang tindih; tulis keputusan+audit secara atomik/idempoten.
- `hris_get_budget_projection`: gabungkan biaya resmi dan asumsi lowongan dengan
  izin nominal/agregat yang sesuai.

Implementasi proyeksi guru: `hris_save_teacher_projection` menyimpan parameter
D15/D19, kapasitas, alokasi FTE, dan hasil bulanan dalam satu transaksi.
`hris_get_staffing_results` membaca hasil yang masih berlaku. Perhitungan
memakai `src/lib/hris/calc/gap.js`.

Query daftar memakai pagination stabil atau agregasi server; hasil satu halaman
tidak dianggap seluruh populasi. Gagal mengambil sumber dibedakan dari daftar
yang memang kosong. RPC tetap memeriksa scope walaupun UI telah memfilternya.

## 8. Verifikasi berikutnya sebelum migrasi

~~Struktur, tipe/constraint/RLS/grant, dan isi data (Q1–Q15)~~ **selesai
semua** — lihat
[`verifikasi-schema/VERIFIKASI-SCHEMA.md`](verifikasi-schema/VERIFIKASI-SCHEMA.md) §9.
Sisa verifikasi kecil dan aksi:

1. Q15 sudah tercatat. Validasi cakupan entri libur sebelum memakai kalender
   untuk pembandingan jadwal; tarif pendidikan tetap keputusan kebijakan.
2. Probe kecil untuk tabel baru yang relevan (Q13) bila dipakai:
   `pengajuan_cuti`, `kepegawaian_jabatan`, `wali_kelas`, `struktur_organisasi`
   (struktur kolomnya belum diverifikasi).
3. Cocokkan hasil agregat dengan laporan operasional HIBRO; uji otorisasi
   lintas cabang, pencabutan mandat, akses nominal dan penetapan lewat API.
4. Laporkan temuan keamanan HIBRO (§3) ke pemilik aplikasi untuk ditindak;
   HRIS tidak mengubah HIBRO.

### Parameter operasional yang masih dibutuhkan

- ~~Sumber beban guru~~ **D25 = B**: jam mengajar per guru diinput manual di
  HRIS (data milik HRIS); `akademik_jadwal` per rombel hanya pembanding.
- Pemetaan pendidikan (D8): dari 32 pegawai yang punya riwayat, jenjang
  tertinggi adalah SMA (10), S1 (20), S2 (2). Tarif S2 dan perlakuan 40 pegawai
  tanpa riwayat pendidikan masih perlu ditetapkan.
- Rasio layanan selain guru dan jadwal/minimum petugas asrama per shift.
- Parameter resmi kapasitas dan upah, serta tanggal berlaku (pemetaan cabang→UMK
  sudah terkonfirmasi lewat Q8: 3 cabang).
- Identitas dan cakupan mandat admin upah + akun yang menjadi "Direktur"
  (role `direktur_pendidikan` sah di schema tapi belum dipakai siapa pun — Q1/Q10).

Keputusan yang sudah diambil tercatat di [Lembar Keputusan](LEMBAR-KEPUTUSAN.md).
Untuk layanan guru, jam mengajar per guru diinput manual (D25); kalender
menjadi kandidat sumber pembandingan jadwal setelah pemetaan divalidasi.

Angka contoh Excel tidak mengisi keputusan-keputusan ini secara otomatis.
