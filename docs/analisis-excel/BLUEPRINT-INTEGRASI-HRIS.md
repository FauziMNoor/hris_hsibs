# Blueprint integrasi HRIS pondok

Tanggal pemetaan: 6 Desember 2026.
Status: rancangan untuk pembahasan, belum berupa migrasi atau implementasi.
Struktur schema live sudah diverifikasi read-only lewat PostgREST
([laporan](verifikasi-schema/VERIFIKASI-SCHEMA.md)); tipe, constraint, RLS dan
kelengkapan isi masih menunggu `verifikasi-schema/VERIFIKASI-SQL.sql`.
**Schema live menyimpang dari file SQL lokal** — jangan memakai migrasi HIBRO
sebagai acuan field tanpa mengujinya ke database.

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

## 2. Peta sumber dan batasannya

Path HIBRO di bawah relatif terhadap `D:\hibro`.

| Data | Sumber/field yang ditemukan | Pemakaian HRIS dan batasan |
|---|---|---|
| Pegawai | `kepegawaian.id`, status, jabatan_id, tanggal_awal_masuk, tmt_pengangkatan | ID pegawai sebagai penghubung; tanggal acuan masa kerja masih keputusan kebijakan |
| Jabatan | `jabatan(id, jabatan, kode_jabatan)`; kepegawaian masih menyimpan teks jabatan | Gunakan ID, tandai teks lama yang belum terpetakan; jabatan bukan grade |
| Unit pegawai | `kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary)`; `kepegawaian_bidang(kepegawaian_id,bidang_id,is_primary,is_kepala)` | Keanggotaan multi-unit bukan bukti kapasitas penuh di setiap unit |
| Pendidikan | `kepegawaian_pendidikan_formal` (jenjang, nama_lembaga, tahun_lulus) dan `kepegawaian_pendidikan_informal` (nama_lembaga, tahun), FK kepegawaian_id | Live **tidak menyimpan jurusan/IPK**; normalisasi jenjang eksplisit, nilai kosong tidak otomatis SMA |
| Kontrak/upah lama | Definisi `kepegawaian_kontrak`: tanggal_mulai, tanggal_selesai, jenis_kontrak, status, gaji_kontrak, tunjangan | Kandidat baseline, perlu cek penerapan, isi dan arti nominal/periode; bukan langsung upah resmi HRIS |
| Siswa aktif | `kesiswaan.id, kelas_id, rombel_id, asrama_id, cabang_id, tahun_ajaran_id, status, tanggal_keluar` | Hitung ID unik dalam cakupan; status aktif siswa memakai `aktif`, pegawai di UI memakai `active`. **Tidak ada tanggal masuk** → baseline bulanan perlu proksi `created_at` atau snapshot HRIS |
| Riwayat siswa | `kesiswaan_history`: kesiswaan_id, tahun_ajaran_id, kelas_id, rombel_id, asrama_id, cabang_id, status | Unik per siswa+tahun ajaran (terkonfirmasi); belum merupakan riwayat mutasi bulanan |
| Kelas/rombel | `kelas(id,nama_kelas,cabang_id,status)`; `rombel(id,rombel,kelas,cabang_id,status)` | `rombel` **tanpa** `tahun_ajaran_id`, `kelas_id`, `kapasitas`; `kelas` tanpa `tingkat` (diurai dari nama). Jangan jadikan rombel dimensi historis |
| Asrama | `asrama.id, asrama, kapasitas`; migrasi menambah cabang_id | Asrama independen dari kelas; kapasitas tempat santri bukan rasio musyrif |
| Tahun ajaran | `tahun_ajaran.id, tahun_ajaran, status, is_archived` | ID periode akademik berbeda dari bulan kalender; perlu pemetaan tanggal |
| Guru-mapel | `akademik_guru_mapel`: kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id, is_active | Penugasan guru-mapel bukan jumlah jam; baris beberapa rombel tidak berarti beberapa orang |
| Jadwal guru | `akademik_jadwal`: guru_id, mata_pelajaran_id, rombel_id, tahun_ajaran_id, minggu_ke, hari_ke, jp_mulai, jp_selesai, semester_id, is_active | FK `guru_id → kepegawaian` **terkonfirmasi**; slot tanpa guru tetap menjadi beban belum terisi |
| Sesi/kalender | `akademik_setting_jp`: tahun_ajaran_id, cabang_id, kategori_id, jam_mulai, jam_selesai, **durasi_menit**; `akademik_kalender`: tanggal_mulai/selesai, `kelas_ids`, `is_libur_nasional` | Tidak ada `jp_ke`/`tipe`; nomor JP diurutkan dari jam. `durasi_menit` menjadi dasar konversi JP→menit |
| Musyrif | `v_penugasan_musyrif`; `penugasan_musyrif`: kepegawaian_id, **tingkat_kelas**, asrama_id, cabang_id, tahun_ajaran_id, status | Live **tanpa `kelas_id`, shift, atau jam** → coverage shift harus data baru HRIS/perluasan HIBRO |
| Absensi pegawai | `absensi_pegawai`: kepegawaian_id, tanggal, status | Harian tanpa jam masuk/keluar → bukan bukti kapasitas jam |
| Identitas login | `users_hibro.id` dihubungkan ke auth user; `kepegawaian_id`, role; RPC `get_user_role_keys` | Role utama+tambahan untuk kelayakan masuk; mandat dan scope HRIS tetap diperiksa server |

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
- Join otoritatif: auth.uid() → users_hibro.id → kepegawaian_id. Pencocokan email
  pada provider OKR adalah fallback profil, bukan dasar kewenangan upah HRIS.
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
- **Temuan 6 Des 2026:** role anon saat ini dapat membaca 557 baris `users_hibro`
  (email, no. HP) dan 204 baris `kesiswaan` (NIK, alamat) di HIBRO. HRIS tidak
  boleh memakai pola grant/policy yang sama. Perbaikan policy HIBRO perlu
  persetujuan pemilik aplikasi; rincian di
  [`verifikasi-schema/VERIFIKASI-SCHEMA.md`](verifikasi-schema/VERIFIKASI-SCHEMA.md).
- `user_roles.role_id` tidak memiliki FK yang dikenali; role efektif sebaiknya
  diambil dari RPC `get_user_role_keys`, bukan join tabel role.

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
     efektif. Jadwal belum terisi bukan bukti kebutuhan nol.
   - Asrama: minimum orang yang hadir bersamaan per shift merupakan kendala
     tambahan. Total jam bulanan tidak membuktikan cakupan semua shift.
4. Pool beban hanya bila pegawai kompatibel dalam kompetensi, lokasi dan waktu.
   Hitung FTE eksak dahulu, lalu pembulatan sesuai kelompok yang disepakati.
   FT/PT tidak dapat dipilih otomatis tanpa kapasitas dan aturan komposisi.
5. Rasio dan beban yang mewakili layanan **sama** tidak langsung dijumlahkan.
   Jika keduanya batas minimum dalam satuan sama, gunakan batas yang lebih
   besar; jika layanan berbeda, beban dapat ditambah. Hubungan ini harus
   menjadi konfigurasi kebijakan, bukan tebakan mesin.
6. Bandingkan dengan kapasitas pegawai yang tersedia pada bulan/shift tersebut:
   kontrak, cuti/tidak tersedia, alokasi tugas lain, dan rencana keluar/masuk.
   Keanggotaan unit saja tidak menjadi bukti ketersediaan.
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
- Anggaran eksisting mengikuti keputusan resmi yang efektif pada bulan itu.
  Sebelum migrasi keputusan tersedia, nilai kontrak hanya baseline berlabel
  sumber setelah nominal, satuan periode dan komponennya dikonfirmasi.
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

Query daftar memakai pagination stabil atau agregasi server; hasil satu halaman
tidak dianggap seluruh populasi. Gagal mengambil sumber dibedakan dari daftar
yang memang kosong. RPC tetap memeriksa scope walaupun UI telah memfilternya.

## 8. Verifikasi berikutnya sebelum migrasi

Struktur live sudah diperiksa (tabel, kolom, relasi) — lihat
[`verifikasi-schema/VERIFIKASI-SCHEMA.md`](verifikasi-schema/VERIFIKASI-SCHEMA.md).
Sisa verifikasi memerlukan SQL Editor:

1. ~~Inventaris kolom, FK, view, grants/RLS dan fungsi aktif~~ **struktur selesai**;
   sisa: tipe/constraint/index/policy (Q1–Q5, Q14).
2. Hitung agregat kelengkapan: tautan auth–pegawai, jabatan_id, unit, pendidikan,
   dua tanggal masa kerja, siswa tanpa kelas/asrama dan penugasan tanpa periode
   (Q6, Q8–Q10).
3. Periksa apakah tabel kontrak diterapkan dan nominalnya terisi; konfirmasi
   periodisitas/komponen, bukan langsung menyalin sebagai gaji resmi (Q7, Q12).
4. Verifikasi cakupan histori siswa dan tanggal mutasi; tentukan tanggal sensus
   pertama yang dapat dipercaya serta kebutuhan snapshot berikutnya (Q8).
5. Periksa jadwal, durasi sesi, kalender, kontrak dan ketersediaan lintas unit
   (Q9).
6. Cocokkan hasil agregat dengan laporan operasional HIBRO; uji otorisasi
   lintas cabang, pencabutan mandat, akses nominal dan penetapan lewat API.

### Parameter operasional yang masih dibutuhkan

- Rasio layanan selain guru dan jadwal/minimum petugas asrama per shift.
- Parameter resmi kapasitas dan upah, pemetaan cabang ke UMK, serta tanggal berlaku.
- Identitas dan cakupan mandat admin upah.

Keputusan yang sudah diambil tercatat di [Lembar Keputusan](LEMBAR-KEPUTUSAN.md).
Untuk layanan guru tahap awal, gunakan beban JP dan kalender akademik; cara
memetakan slot JP perlu diverifikasi karena `akademik_setting_jp` pada probe
belum menunjukkan kolom nomor JP atau cabang.

Angka contoh Excel tidak mengisi keputusan-keputusan ini secara otomatis.
