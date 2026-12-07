# HRIS HSIBoardingSchool — Panduan Agent

Dokumen ini adalah **memori proyek**. Baca dulu sebelum menyentuh kode.
Rencana lengkap ada di `docs/analisis-excel/` (lihat peta dokumen di bawah).

## 1. Misi

Bangun HRIS untuk pondok/sekolah Islam HSIBoardingSchool yang:

- memakai **HIBRO sebagai master** pegawai, jabatan, unit, santri, dan penugasan;
- melayani **TU & Kepegawaian** lebih dulu (bukan seluruh organisasi sekaligus);
- menghitung **kebutuhan tenaga** dari rasio santri dan beban kerja, bisa difilter
  per kelas/rombel/asrama, menampilkan kebutuhan **per bulan**, kapan tambahan
  tenaga diperlukan, dan dampaknya ke **anggaran upah**;
- menyimpan kebijakan, skenario, penetapan upah resmi, snapshot, dan rencana
  manpower sebagai data milik HRIS;
- nanti membaca OKR sebagai integrasi **baca saja** — OKR bukan input perhitungan.

## 2. Aturan keras (jangan dilanggar)

1. **Prefix tabel `hris_`.** Semua tabel HRIS wajib diawali `hris_`, mis.
   `hris_policy_versions`, `hris_wage_decisions`, `hris_staffing_results`.
   Berlaku juga untuk view, fungsi/RPC, index, dan constraint. Jangan memakai
   nama generik (`users`, `employees`, `policy`) yang bisa bentrok dengan HIBRO.
2. **JANGAN mengubah HIBRO (`D:\hibro`) dan OKR (`D:\okr_hsibs`).** Keduanya
   sudah produksi. Yang boleh: membaca kode/SQL, query read-only, memanggil RPC
   baca. Yang dilarang: edit file, migrasi, DDL/DML, ubah policy/RLS, rename,
   drop, atau "perbaikan kecil" sekalipun. Jika integrasi menuntut perubahan di
   sana, tulis usulan + alasan + dampak, lalu minta persetujuan pengguna.
3. **Jangan duplikasi master.** HRIS tidak menyimpan tabel pegawai/siswa
   tandingan. Yang disimpan HRIS: versi kebijakan, simulasi, alokasi kapasitas,
   penetapan resmi, snapshot berversi, rencana manpower, anggaran, audit.
4. **Jangan mengarang angka kebijakan.** Rasio, kapasitas FT/PT, konversi JP,
   minimum petugas/shift, UMK, bobot grade, dan masa kerja adalah keputusan
   pengguna. Angka di workbook Excel adalah **contoh**, bukan aturan resmi.
5. **Upah resmi = keputusan, bukan hasil hitung.** Mesin hanya menghasilkan
   skala rekomendasi; nominal resmi dicatat lewat penetapan Direktur. Jika
   berbeda, alasan wajib disimpan. Revisi membuat keputusan baru dengan tanggal
   berlaku, tidak menimpa histori.
6. **Nominal & data pribadi tidak boleh terekspos ke anon.** Gunakan
   `authenticated` + cek scope di server (RLS/RPC). Menyembunyikan menu/kolom di
   UI bukan otorisasi. Jangan meniru kebocoran HIBRO: anon saat ini bisa membaca
   `users_hibro` (email/HP) dan `kesiswaan` (NIK/alamat).
7. **Jangan commit/push** tanpa diminta.

## 3. Konteks produk yang sudah disepakati

- Pengguna awal: TU & Kepegawaian. Role dasar yang eligible: **Direktur,
  superadmin, kepsek, admin**. Role aplikasi ≠ jabatan ≠ grade ≠ kewenangan upah.
- Pegawai mencakup guru, musyrif/musyrifah, dan seluruh staf pendukung yang
  sudah tercatat di HIBRO.
- "Grade" berarti **grade jabatan** (hasil evaluasi lima faktor), bukan kelas
  santri dan bukan capaian OKR. Ambang I–V di Excel adalah perilaku yang
  teridentifikasi, belum disahkan sebagai kebijakan.
- Kewenangan upah dipisahkan dari role:

| Persona | Manpower/master | Nominal individu | Draft upah | Penetapan |
|---|---|---|---|---|
| Admin TU umum | sesuai tugas & scope | tidak | tidak | tidak |
| Admin upah (ditunjuk) | sesuai scope | ya, sesuai mandat | ya | tidak |
| Kepsek | tinjau scope sendiri | hanya mandat eksplisit | review sesuai mandat | tidak |
| Direktur | lingkup lembaga | untuk penetapan | review | ya |
| Superadmin teknis | konfigurasi | tidak otomatis | tidak otomatis | tidak otomatis |

## 4. Arsitektur integrasi

- **Auth:** akun Supabase HIBRO. Mandat HRIS terikat langsung ke `auth.uid()`.
  Tautan `users_hibro.id → kepegawaian_id` dan role efektif
  (`get_user_role_keys`) hanya untuk konteks HIBRO, bukan sumber izin HRIS.
- **Database:** rekomendasi proyek Supabase HIBRO yang sama, schema `hris`
  (pola OKR memakai schema `okr`). Penempatan disetujui di schema `hris`;
  prefix `hris_` tetap wajib.
- **Mutasi** lewat RPC transaksional: validasi input, scope, versi, kewenangan,
  penetapan, dan audit dalam satu transaksi. Browser memakai session
  `authenticated`, bukan service-role key.
- **Snapshot** menyimpan waktu ambil, asal field, versi formula, dan status
  kualitas. Master yang berubah/dihapus tidak boleh merusak bukti penetapan.
- **Fail-closed:** jika verifikasi izin gagal, akses ditolak (berbeda dari helper
  OKR yang fail-open).

## 5. Model manpower (ringkas)

1. Pilih bulan/horizon, cabang, bidang, jenis pekerjaan, filter kelas/rombel/asrama.
2. Populasi = snapshot aktual **atau** proyeksi skenario; dedup per `kesiswaan.id`;
   santri tanpa relasi dilaporkan, bukan dibuang.
3. Kebutuhan:
   - rasio: `ceil(populasi / rasio_santri_per_petugas)`;
   - beban: `sum(volume × durasi × frekuensi_efektif)` dalam satuan jam konsisten;
   - guru: JP dikonversi via `akademik_setting_jp.durasi_menit`;
   - asrama: minimum orang hadir bersamaan per shift (kendala tambahan, bukan
     sekadar total jam).
4. Pooling hanya untuk pegawai yang kompatibel (kompetensi, lokasi, waktu).
   Hitung FTE eksak dulu, baru bulatkan.
5. Rasio dan beban untuk layanan yang **sama** tidak dijumlahkan mentah: jika
   keduanya batas minimum, ambil yang lebih besar; jika layanan berbeda, boleh
   ditambah. Hubungan ini konfigurasi kebijakan, bukan tebakan mesin.
6. Bandingkan dengan kapasitas pegawai yang benar-benar tersedia pada bulan/shift
   itu (kontrak, cuti, alokasi tugas lain). Keanggotaan unit ≠ ketersediaan.
7. Tampilkan kebutuhan total, eksisting teralokasi, gap FTE/jam, dan tambahan
   orang yang layak. Bulan pertama gap yang belum tertutup = kapan tambahan
   diperlukan; tanggal mulai rekrut = kebutuhan − lead time.
8. Filter rincian tidak boleh menggandakan orang/gaji: headcount unik dan
   alokasi FTE dipisah. Total dipool dihitung ulang dari beban dasar.
9. Input kosong/rasio nol/kapasitas nol/JP tak terpetakan ⇒ status **belum dapat
   dihitung** beserta sebab, bukan kebutuhan nol.

**Anggaran:** biaya eksisting mengikuti keputusan resmi yang efektif; lowongan
memakai asumsi tarif/grade berlabel asumsi; orang dibayar sekali meski multi-unit
(pembagian proporsional); komponen belum ditetapkan ditandai belum lengkap, bukan
nol. Proyeksi populasi = saldo awal + masuk − keluar per bulan; transfer internal
neto nol; riwayat tahunan bukan bukti populasi bulanan.

## 6. Status pekerjaan

- [x] Analisis dua workbook Excel (rumus, baseline, 43 pemeriksaan) + audit bukti.
- [x] Prinsip bisnis A.1 dan B.1 disetujui pengguna.
- [x] Blueprint integrasi + entitas + API logis + matriks akses.
- [x] Verifikasi **struktur** schema HIBRO live (23 tabel, 26 relasi).
- [x] Temuan: schema live menyimpang dari file migrasi HIBRO; ada kebocoran anon.
- [x] Verifikasi **isi/constraint/RLS** HIBRO — Q1–Q15 lengkap, tercatat di
      `VERIFIKASI-SCHEMA.md` §9 (7 Des 2026).
- [ ] Keputusan bisnis lanjutan: rasio layanan non-guru dan angka resmi
      parameter aplikasi (D1–D25 sudah dijawab di `LEMBAR-KEPUTUSAN.md`,
      sebagian berlabel sementara/CONTOH).
- [x] Draf DDL `hris_*` dengan RLS tertutup, jam mengajar manual, mandat
      berbasis `auth.uid()`, dan seed contoh (`db/hris/`).
- [x] RPC tahap awal rilis upah pokok: cek mandat, master pegawai per cabang,
      rekomendasi, usulan, tinjauan, dan penetapan (`db/hris/08_wage_rpc.sql`).
- [x] UI upah pokok terhubung ke RPC: login akun HIBRO, pemilihan cabang,
      pengajuan, pengembalian, penetapan, revisi, dan riwayat keputusan.
- [x] RPC dan UI input jam mengajar efektif guru per skenario/cabang/bulan
      (D25, `db/hris/09_teacher_workload_rpc.sql`).
- [ ] Validasi Auth, MFA, dan PostgREST di Supabase uji dengan akun dan
      kebijakan uji sebelum rilis produksi.
- [x] Mesin hitung murni upah + manpower dasar + 25 unit test baseline Excel
      (`src/lib/hris/calc/`, `tests/hris/`, lihat `MESIN-HITUNG.md`).
- [x] Mesin hitung tahap 2: proyeksi populasi, konversi JP, coverage shift
      asrama, gap vs kapasitas eksisting, anggaran upah + 42 uji spesifikasi
      (total 67 uji). Parameter memakai CONTOH (D4); hasil resmi menunggu
      parameter resmi + data live.
- [ ] Konfigurasi kebijakan/mandat, tunjangan, serta integrasi perhitungan
      manpower dan anggaran.

## 7. Langkah berikutnya (kerjakan berurutan)

1. ~~Minta/temukan hasil Q1–Q14; catat ke `VERIFIKASI-SCHEMA.md`
   (bagian "hasil SQL"), lalu perbarui blueprint bila ada koreksi.~~
   **Selesai 7 Des 2026** — Q1–Q14 tercatat; blueprint dikoreksi.
2. ~~Kunci keputusan skema.~~ Dipilih `hris.hris_*`; dicatat di blueprint.
3. Susun DDL bertahap: enum & master kebijakan → evaluasi jabatan/grade →
   kalkulasi & keputusan upah → skenario manpower → hasil & gap → anggaran →
   audit. Semua tabel `hris_*`, RLS aktif sejak awal.
4. Seed parameter **contoh** yang jelas berlabel contoh; jangan mengaktifkan
   sebagai kebijakan resmi.
5. ~~Implementasi mesin hitung murni (tanpa UI) + uji terhadap baseline Excel dan
   skenario pooling/pembulatan.~~ **Selesai dua tahap**: upah + manpower dasar
   (25 uji paritas Excel) dan populasi/JP/shift/gap/anggaran (42 uji
   spesifikasi). Sisa: pemetaan kalender HIBRO → minggu efektif per kelas,
   agregat data live, dan konfirmasi konvensi slot JP inklusif (menunggu
   hasil Q8–Q14).
6. Bangun UI dan alur persetujuan sesuai matriks akses.

Jangan melompat ke UI sebelum DDL, mesin hitung, dan keputusan bisnis minimum
tersedia.

## 8. Fakta schema HIBRO yang sudah diverifikasi (6 Des 2026)

Gunakan ini, jangan menebak dari file migrasi HIBRO:

- `kepegawaian`: `nip_hsi` (bukan `nip_hsinikn`), `jabatan` + `jabatan_id`,
  `status` + `status_kepegawaian`, `tanggal_awal_masuk`, `tmt_pengangkatan`,
  `sumber_gaji` (sumber dana, bukan nominal), `atasan_langsung_id`, `user_id`.
  Tidak ada tanggal keluar.
- `kepegawaian_kontrak`: **KOSONG (0 baris, Q7)** — tidak ada baseline upah
  lama; `gaji_kontrak`/`tunjangan` tak terisi mana pun.
- `kepegawaian_pendidikan_formal`: hanya `jenjang`, `nama_lembaga`, `tahun_lulus`.
- `rombel`: `id, rombel, kelas (teks), cabang_id, status` — **tanpa** tahun
  ajaran/kelas_id/kapasitas; jangan dijadikan dimensi historis.
- `kelas`: tanpa `tingkat` (diurai dari `nama_kelas`).
- `kesiswaan`: punya `tahun_ajaran_id`, `tanggal_keluar`; **tidak ada tanggal
  masuk**.
- `kesiswaan_history`: unik per siswa+tahun ajaran; bukan mutasi bulanan.
- `penugasan_musyrif`: `tingkat_kelas` (bukan `kelas_id`), tanpa shift/jam;
  **satu penugasan aktif per musyrif per TA** (partial unique index, Q2).
- `akademik_jadwal`: FK `guru_id → kepegawaian` terkonfirmasi; `jp_mulai`,
  `jp_selesai`, `minggu_ke`, `semester_id`; punya `cabang_id`.
- `akademik_setting_jp`: `durasi_menit` (default 45, unique TA+cabang+jam_mulai).
- `akademik_kalender`: punya **`is_hari_efektif`** (NOT NULL default false)
  di samping `is_libur` — pemakaiannya belum dihitung (Q15).
- `absensi_pegawai`: **punya `jenis_absen` (masuk/pulang) + `waktu_absen` +
  GPS** (koreksi atas dugaan "harian tanpa jam"); tetap bukan dasar
  kapasitas mengajar.
- `users_hibro`: `role` teks (CHECK berisi `direktur_pendidikan`, belum
  dipakai user mana pun) + `kepegawaian_id` (UNIQUE → 1 akun per pegawai);
  `user_roles.role_id` **tanpa FK** (dibuktikan Q2) → pakai RPC
  `get_user_role_keys`. **RLS `users_hibro` MATI (Q4)** → anon bisa baca+tulis.
- RPC `get_user_role_keys` dan `get_setting_jp_publik` ada dan berjalan.

### Fakta data/constraint/RLS hasil Q1–Q7 (7 Des 2026) — sumber: `VERIFIKASI-SCHEMA.md` §9

- `kepegawaian`: 72 pegawai (active 56, resigned 16); `tanggal_awal_masuk`
  null 0 → masa kerja bisa dihitung semua (D7); pendidikan formal hanya
  32/72 (jenjang SD/SMP/SMA/S1/S2; D3 tidak ada) → pemetaan D8 perlu
  diperluas; 2 pegawai tanpa `jabatan_id`; 7 tanpa akun login.
- **`kepegawaian_kontrak` kosong** — penetapan upah resmi mulai dari nol.
- **Keamanan HIBRO (laporkan ke pemilik, jangan dibetulkan dari HRIS):**
  RLS `users_hibro` mati + grant anon penuh (baca+tulis); banyak policy
  `using=true` untuk `authenticated` (kepegawaian, kontrak, pendidikan,
  jabatan, rombel, kelas, asrama, cabang, tahun_ajaran, kalender) → semua
  user ter-login (termasuk santri/wali) bisa baca/ubah; policy anon
  `kesiswaan` status=aktif disengaja ("perizinan").
- Q15: 4 entri kalender bertanda efektif; jenjang tertinggi SMA 10, S1 20,
  S2 2. Ada 40 pegawai tanpa riwayat pendidikan.

### Fakta data hasil Q8–Q14 (7 Des 2026) — sumber: `VERIFIKASI-SCHEMA.md` §9

- `akademik_jadwal`: 18.311 baris, **semuanya `guru_id` NULL** → jam mengajar
  per guru = **input manual di HRIS** (D25 = B); beban per rombel dari jadwal
  hanya pembanding/validasi.
- `kesiswaan`: `tanggal_keluar` **tidak pernah terisi** (0/252) meski ada
  status keluar/alumni/pindah; `tahun_ajaran_id` null pada 137/204 santri
  aktif → tautan TA aktif via `kesiswaan_history` (coverage TA aktif penuh,
  kelas konsisten, 9 santri beda asrama vs history).
- `akademik_kalender`: `is_libur` tidak bernilai true pada 167 baris, tetapi
  Q15 menemukan 24 entri `tipe='libur'`. Gunakan pencocokan tanggal dan
  cakupan per pertemuan bila kelak dipakai sebagai pembanding (D17).
- `akademik_setting_jp`: `durasi_menit` bervariasi **15..300** per kategori →
  aturan pemilihan durasi per slot harus didefinisikan.
- `users_hibro` 557: tidak ada role `direktur`; 4 user punya >1 role; hanya
  65 tertaut `kepegawaian_id`. Tabel `roles (role_key)` + `role_permissions`
  ada (Q11).
- Nominal upah lama hanya di `kepegawaian_kontrak` + view `v_kontrak_aktif`
  (Q12); tidak ada tabel payroll lain.
- Tabel relevan baru (Q13, struktur belum diverifikasi): `pengajuan_cuti`,
  `kepegawaian_jabatan`, `wali_kelas`, `struktur_organisasi`,
  `penugasan_kepala_asrama`, `halaqah_musyrif_tahfidz`.
- 3 cabang terkonfirmasi: Purworejo (133 santri), Bekasi (58), Sukabumi (61)
  → pemetaan UMK D5/A6 sah.
- `v_penugasan_musyrif` mengekspos `no_hp`/`email` musyrif — sumber kebocoran
  anon; perbaikan tetap milik HIBRO.

## 9. Peta dokumen (di `docs/analisis-excel/`)

| Dokumen | Isi |
|---|---|
| `README.md` | Hasil analisis Excel: rumus, baseline, rekomendasi migrasi |
| `KEPUTUSAN-BISNIS.md` | Prinsip disetujui + kebijakan yang belum ditetapkan |
| `PEMETAAN-AWAL-HIBRO.md` | Pemetaan sumber HIBRO + koreksi hasil verifikasi |
| `BLUEPRINT-INTEGRASI-HRIS.md` | **Rancangan utama**: sumber, entitas, API, akses, hitung, anggaran |
| `verifikasi-schema/VERIFIKASI-SCHEMA.md` | Hasil probe struktur live + gap data + hasil SQL Q1–Q14 |
| `verifikasi-schema/VERIFIKASI-SQL.sql` | Q1–Q15 untuk dijalankan pengguna |
| `verifikasi-schema/hasil_q1-q7.md` | Bukti mentah hasil Q1–Q7 (7 Des 2026) |
| `verifikasi-schema/hasil-sql-q8-q14.md` | Bukti mentah hasil Q8–Q14 (7 Des 2026) |
| `verifikasi-schema/hasil-sql-q15.md` | Bukti mentah hasil Q15 (7 Des 2026) |
| `verifikasi-schema/*.json` | Bukti probe mentah |
| `MESIN-HITUNG.md` | Mesin hitung murni upah/manpower, paritas Excel, divergensi fail-closed |

## 10. Konvensi teknis aplikasi

- Stack: Vite + React + Minimal UI v7, `@mui/material` v7.
- **Grid v2:** wajib `<Grid size={{ xs: 12, md: 6 }}>`. Prop `item`/`xs`/`md`
  diabaikan diam-diam dan merusak layout.
- Dialog default: `maxWidth="sm" fullWidth scroll="paper"`; `md` hanya untuk
  konten lebar (tabel/preview) dengan alasan.
- Teks panjang dalam flex: `minWidth: 0` + `wordBreak`, atau ellipsis.
- Ikon didaftarkan offline di `src/components/iconify/icon-sets.js` agar tidak
  flicker.
- Loading halaman memakai `<LoadingScreen />`; satu gate loading per halaman.
- Perintah: `npm run dev`, `npm run lint`, `npm run build`.

## 11. Saat memulai sesi baru

1. Baca file ini + `BLUEPRINT-INTEGRASI-HRIS.md` + status di §6.
2. Cek apakah hasil Q1–Q14 sudah ada; jika belum, jangan mengarang fakta data.
3. Lanjutkan dari item pertama yang belum selesai di §7, bukan dari awal.
4. Jangan menyentuh `D:\hibro` dan `D:\okr_hsibs`.
