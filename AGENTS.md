# HRIS HSIBoardingSchool — Panduan Agent

Dokumen ini adalah **memori proyek**. Baca dulu sebelum menyentuh kode.
Rencana lengkap ada di `docs/analisis-excel/` (lihat peta dokumen di bawah).

## 1. Misi

Bangun HRIS untuk pondok/sekolah Islam HSIBoardingSchool yang:

- memakai **HIBRO sebagai master** pegawai, jabatan, unit, santri, dan penugasan;
- mengelola pemetaan tenaga, asumsi kapasitas dan beban, rencana upah, serta
  anggaran **di HRIS**. Cuti, absensi, jadwal, dan upah berjalan HIBRO bukan
  input untuk perencanaan;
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
5. **Rencana upah yang disetujui = keputusan, bukan hasil hitung.** Mesin
   menghasilkan skala rekomendasi; nominal rencana disahkan oleh Direktur. Jika
   berbeda, alasan wajib disimpan. Revisi membuat keputusan baru dengan tanggal
   rencana berlaku, tidak menimpa histori. Penetapan HRIS tidak menjalankan payroll.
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
6. Bandingkan dengan kapasitas dan alokasi yang direncanakan di HRIS per
   bulan/shift. Keanggotaan unit di master tidak otomatis menjadi kapasitas.
7. Tampilkan kebutuhan total, eksisting teralokasi, gap FTE/jam, dan tambahan
   orang yang layak. Bulan pertama gap yang belum tertutup = kapan tambahan
   diperlukan; tanggal mulai rekrut = kebutuhan − lead time.
8. Filter rincian tidak boleh menggandakan orang/gaji: headcount unik dan
   alokasi FTE dipisah. Total dipool dihitung ulang dari beban dasar.
9. Input kosong/rasio nol/kapasitas nol/JP tak terpetakan ⇒ status **belum dapat
   dihitung** beserta sebab, bukan kebutuhan nol.

**Anggaran:** estimasi untuk pegawai eksisting mengikuti rencana upah yang
disetujui untuk periode tersebut; lowongan
memakai asumsi tarif/grade berlabel asumsi; orang dibayar sekali meski multi-unit
(pembagian proporsional); komponen belum ditetapkan ditandai belum lengkap, bukan
nol. Proyeksi populasi = saldo awal + masuk − keluar per bulan; transfer internal
neto nol; riwayat tahunan bukan bukti populasi bulanan.

## 6. Status pekerjaan

### Status terkini · pemasangan dan pekerjaan lanjutan

Pengguna mengonfirmasi seluruh SQL hingga **42** serta **45, 46, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58 dan 59** sudah dijalankan.
Status ini menggantikan catatan instalasi lama di bawah. Pengujian agen
menggunakan database lokal, tanpa mengubah Supabase produksi.

- [x] Tersedia hingga 42 — Master Komponen Payroll, Tunjangan Tetap,
      Tunjangan Tidak Tetap serta Honorarium & Penghasilan Tambahan.
- [x] Lembur (43) dan THR Keagamaan (44) sudah dibuat dan diuji lokal.
      Keduanya menjadi prasyarat migrasi 47 yang dilaporkan sudah dijalankan.
- [x] Pengguna sudah menjalankan `db/hris/45_ssu_salary_exception.sql`
      untuk Persetujuan Gaji Pokok setelah 42, tanpa 43–44.
      Di `/dashboard/struktur-upah?tab=approval`, Direktur dengan mandat
      pengecualian 38 dan mandat gaji terkait boleh menyetujui usulan
      sendiri untuk pegawai lain. Alasan wajib, diaudit. Gaji pribadi
      memerlukan migrasi 49. Pengusul tidak bisa mengembalikan
      usulan sendiri.
- [x] Pengguna sudah menjalankan `db/hris/46_payroll_director_exception.sql` setelah 45.
      Tunjangan Tetap, Tunjangan Tidak Tetap dan Honorarium memakai
      pengecualian Direktur yang sama untuk pegawai lain, dengan alasan,
      konfirmasi dan audit. RPC memakai tindakan `approve_self` terpisah.
- [x] Pengguna sudah menjalankan `db/hris/47_overtime_thr_director_exception.sql`.
      Urutan 42 → 45 → 46 → 43 → 44 → 47
      sudah diuji lokal. Lembur dan THR Keagamaan memakai pengecualian
      Direktur yang sama. Alasan persetujuan dan alasan koreksi terpisah.
      Penghasilan pribadi memerlukan mandat terpisah di 51. Persetujuan
      khusus tetap memeriksa data sumber, batas lembur dan jadwal THR.
- [x] Pengguna sudah menjalankan `db/hris/49_ssu_personal_salary.sql` setelah 45, independen
      dari 48. Sudah diuji lokal. Mandat lembaga `wage.personal_approve`
      harus dicentang terpisah untuk akun Direktur yang juga menjadi
      pengusul dan penerima gaji pokok. Wajib alasan, konfirmasi dan audit.
      Mandat terikat akun dan pegawai aktif. Tidak berlaku untuk komponen lain.
- [x] Pengguna sudah menjalankan `db/hris/50_personal_payroll.sql` setelah 46 dan 49, independen
      dari 48. Tiga mandat terpisah untuk Direktur yang mengajukan dan
      menerima sendiri Tunjangan Tetap, Tunjangan Tidak Tetap atau Honorarium.
      Tindakan `approve_personal` memeriksa mandat komponen, akun aktif, cabang,
      revisi dan alasan. Uji lokal database serta browser desktop dan HP lulus.
      Jangan jalankan ulang 49 setelah 50 karena cakupan mandat sudah diperluas.
- [x] Pengguna sudah menjalankan `db/hris/51_personal_overtime_thr.sql` setelah 47 dan 50.
      Dua mandat terpisah `wage.personal_overtime` dan `wage.personal_thr`
      untuk usulan pribadi Direktur. Tidak memerlukan 48. Pemeriksaan
      sumber, alasan, revisi, mandat dan audit tetap wajib. Jangan ulangi
      49 atau 50 setelah 51 karena batasan lama tidak mengenal mandat baru.
- [x] `db/hris/48_incentives_bonuses.sql` merupakan prasyarat 52 yang dilaporkan sudah dijalankan. Modul
      `/dashboard/master-komponen-payroll?tab=insentif-bonus` dibuat dan
      diuji lokal. Master kategori `bonus`, pilihan insentif atau bonus
      per baris, periode penilaian, bukti, bulan hak, koreksi dan rekap.
      Direktur dapat menyetujui usulannya untuk pegawai lain lewat
      `approve_self` dengan mandat, alasan dan audit yang sama dengan 46.
      Tidak mengimpor OKR. TU memeriksa kebijakan serta bukti kelayakan
      dan dasar keuntungan. Lihat `db/hris/README.md`.
- [x] Pengguna sudah menjalankan `db/hris/52_personal_bonus.sql` setelah 48 dan 51.
      Mandat terpisah `wage.personal_bonus` berlaku untuk satu usulan
      Insentif & Bonus per pegawai, cabang dan bulan. Direktur harus
      sekaligus pengusul dan penerima. Konfirmasi, alasan dan audit wajib.
      Jangan ulangi 49–51 setelah 52 karena batasan lama tidak mencakup
      mandat baru ini.
- [x] Pengguna sudah menjalankan `db/hris/53_payroll_adjustments.sql` setelah 52. Modul
      **Prorata, Rapel & Koreksi** di `/dashboard/master-komponen-payroll?tab=prorata-rapel-koreksi`
      sudah dibuat dan diuji lokal. Selisih dari keputusan asal disetujui
      per pegawai, cabang dan bulan rencana. Prorata kalender atau hari kerja
      sesuai dokumen TU, dengan versi master asal atau pokok SSU. Mandat
      `wage.personal_adjustment` untuk Direktur yang mengajukan dan menerima
      sendiri memerlukan konfirmasi, alasan dan audit. Jangan ulangi 49–52
      setelah 53. Lihat `db/hris/README.md` untuk cakupan dan batasan.
- [x] Pengguna sudah menjalankan `db/hris/54_bpjs.sql` setelah 53. BPJS Kesehatan dan
      BPJS Ketenagakerjaan memakai dua tab Payroll dan dua mandat pribadi
      `wage.personal_health` dan `wage.personal_employment`. Jangan ulangi
      49–53 setelah 54. Uji PGlite dan browser tiruan desktop dan HP lulus.
      Master memakai delapan kode contoh yang perlu disimpan sesuai program.
      PPU bulanan standar, tanggal acuan, gaji pokok dan tunjangan tetap
      disetujui, batas bawah JKN dari wilayah SSU. TU memverifikasi
      kepesertaan, dasar BPJS, risiko JKK dan plafon JP sesuai edaran.
      Porsi pegawai dan lembaga terpisah. Lihat `db/hris/README.md`.
- [x] Pengguna sudah menjalankan `db/hris/55_tax_pph21.sql` setelah 54. Profil Pajak dan
      PPh 21 memakai tab `profil-pajak` dan `pph-21` di Payroll. Mandat
      terpisah `wage.personal_tax_profile` dan `wage.personal_pph21`.
      Jangan ulangi 49–54 setelah 55. Master `PPH21` dan `T_PAJAK`
      untuk tunjangan. Profil tahunan, saldo awal, TER A–C, BPJS, tunjangan
      nominal atau gross-up dan rekonsiliasi masa terakhir. Pegawai tetap
      aktif dalam negeri, satu pemberi kerja, satu cabang pajak. PGlite dan
      browser lokal lulus. Batasan lengkap ada di `db/hris/README.md`.

- [x] Pengguna sudah menjalankan `db/hris/56_deductions.sql` setelah 55. Payroll → Potongan Lain
      (`?tab=potongan-lain`) mencakup kasbon, angsuran, koperasi dan titipan.
      Keputusan bulanan, saldo lanjutan, kuasa dan mandat pribadi Direktur
      `wage.personal_deduction`. Jangan ulangi 49–55 setelah 56.
      Batasan dan prosedur TU di `db/hris/README.md`.

- [x] Pengguna sudah menjalankan `db/hris/57_reimbursements.sql` setelah 56. Payroll →
      Penggantian Biaya Dinas (`?tab=penggantian-biaya-dinas`).
      Master `refund`, register bukti unik, panjar dan rekap di luar THP
      per pegawai, cabang dan bulan. Persetujuan pribadi Direktur dengan
      `wage.personal_refund`. Jangan ulangi 49–56 setelah 57.
      Lihat prosedur dan batasan di `db/hris/README.md`.

- [x] Pengguna sudah menjalankan `db/hris/58_non_cash_benefits.sql` setelah 57. Payroll →
      Fasilitas & Manfaat Nonkas (`?tab=fasilitas-nonkas`). Master
      `benefit`, natura, kenikmatan individual dan bersama, biaya lembaga
      terpisah dari THP. Bagian kena pajak yang diverifikasi TU masuk
      sumber PPh 21. Mandat pribadi Direktur `wage.personal_benefit`.
      Jangan ulangi 49–57 setelah 58. Lihat `db/hris/README.md`.

- [x] Pengguna sudah menjalankan `db/hris/59_payroll_periods.sql` setelah 58. Payroll →
      Periode Rencana Payroll (`?tab=periode-payroll`). Jadwal cabang
      berversi, validasi 15 kelompok per pegawai per bulan, mandat
      `wage.personal_period`. Persetujuan menyimpan pemeriksaan sumber.
      Periksa ulang saat sumber atau jadwal berubah. Jangan mengulang
      migrasi 49–58 setelah 59. Lihat `db/hris/README.md`.

- [ ] Pasang `db/hris/60_thp_projections.sql` setelah 59. Payroll →
      Proyeksi Take Home Pay (`?tab=proyeksi-thp`). Perhitungan server
      dari 15 kelompok validasi aktif, selisih bulan sebelumnya,
      persetujuan dan koreksi per pegawai, mandat `wage.personal_thp`.
      Jangan ulangi 49–59 setelah 60. Lihat `db/hris/README.md`.

- [ ] Pasang `db/hris/61_thp_period_locks.sql` setelah 60. Payroll →
      Proyeksi Take Home Pay → pilih cabang → Kunci periode. Penguncian
      permanen per cabang dan bulan oleh Direktur setelah semua THP
      disetujui. Jadwal, validasi dan keputusan THP dibekukan. Cetak
      rincian per pegawai dari keputusan terkunci dengan mandat nominal.
      Jangan mengulang 49–60 setelah 61. Lihat `db/hris/README.md`.

- [ ] Pasang `db/hris/62_payroll_budget.sql` setelah 61. Payroll →
      Anggaran Biaya Lembaga (`?tab=anggaran-payroll`). Rekap bulanan
      dari THP terkunci per cabang penggajian dengan mandat
      `wage.nominal.read`. Bruto tunai, BPJS lembaga dan biaya fasilitas
      nonkas. Subtotal parsial dan pembanding bulan lalu. Lihat
      `db/hris/README.md` untuk batasan. Uji lokal PGlite dan browser lulus.

- [ ] Pasang `db/hris/63_payroll_report.sql` setelah 62. Payroll →
      Laporan Rincian Proyeksi Payroll (`?tab=laporan-payroll`).
      Laporan satu cabang dan bulan dari THP terkunci, pemeriksaan
      mandat nominal dan pencocokan rekap 62. Cetak resmi A4 dengan
      kop asli. Uji lokal PGlite dan browser lulus.

- [ ] Pasang `db/hris/64_staffing_budget.sql` setelah 63 dan 21. Man Power
      Planning → Anggaran Upah (`?tab=anggaran`). Juli–Juni, biaya pegawai
      dibagi per jam alokasi, asumsi lowongan dari usulan disetujui dan
      midpoint grade SSU, THR, BPJS, tunjangan dan rekrut. Mandat manpower
      dan baca nominal bersama. Simpan asumsi dengan `manpower.manage`
      dan `wage.draft` tambahan. Lihat cakupan di `db/hris/README.md`.

- [ ] Pasang `db/hris/65_staffing_calendar.sql` setelah 64. D17 di
      Man Power Planning → Kebutuhan → Ubah parameter → Beban kerja →
      Sumber hari efektif. Pilih kalender guru HIBRO per cabang, kelas
      atau rombel. Pemutakhiran otomatis Juli–Juni untuk kapasitas.
      Isian manual tetap tersedia untuk non-guru. Frekuensi dan jam
      mengajar tidak diubah. Snapshot usulan terpisah dari hitungan
      terkini. Lihat prosedur TU dan batasan di `db/hris/README.md`.

- [ ] Pasang `db/hris/66_staffing_contracts.sql` setelah 65. Man Power
      Planning memeriksa periode pegawai HIBRO saat membaca dan menulis
      alokasi. Tanpa baris kontrak gunakan tanggal masuk pegawai aktif
      sementara. Estimasi bulanan mengikuti D24. Jangan ulangi SQL 64
      setelah 66 karena akan mengembalikan rumus anggaran lama.

- [ ] Pasang `db/hris/67_ssu_payroll_allowances.sql` setelah 66 bersama
      form Gaji Pokok baru. Tunjangan tetap otomatis dari keputusan Payroll
      sesuai pegawai, cabang dan tanggal. Draf boleh tanpa keputusan.
      Pengajuan wajib memakai keputusan, termasuk Rp0 bila nihil.
      Kembalikan usulan lama tanpa ID keputusan untuk diajukan ulang.

Untuk cetakan dokumen resmi gunakan salinan template HIBRO di
`docs/contoh template dokumen kop resmi/Contoh_doc_A4.docx`.
Kop dan kaki halaman di `src/assets/kop-resmi/` hanya untuk cetakan
resmi. Jangan menambahkannya ke layar kerja atau cetakan biasa.

Ruang lingkup saat ini tetap perencanaan HRIS. Pembayaran aktual dan
transfer tidak termasuk dalam daftar implementasi ini.

### Payroll · THR Keagamaan

- [x] `/dashboard/master-komponen-payroll?tab=thr` memakai migrasi 44
      setelah 43. Master tahunan `thr`, kalender manual, H-7, pemeriksaan
      masa kerja HIBRO, prorata dan upah bulanan disetujui atau rata-rata
      berdokumen. Satu hak lintas cabang per kejadian, dengan pengecualian
      hari raya sama yang berulang dalam setahun. Keputusan Direktur dan
      koreksi berversi. Rekap berdasarkan bulan rencana bayar, tanpa
      transfer. Lihat asumsi pecahan bulan, PHK, cakupan pegawai nonaktif
      dan rujukan tahunan di `db/hris/README.md`. Verifikasi lokal memakai
      PGlite dan browser tiruan. Migrasi 44 belum dipasang oleh agen.

### Payroll · Lembur

- [x] `/dashboard/master-komponen-payroll?tab=lembur` memakai migrasi
      43 setelah 42. Master kategori `overtime`, pokok dan tunjangan tetap
      disetujui per tanggal, rujukan perintah dan persetujuan, jam bersih,
      jenjang tarif 5/6 hari, kontrol batas umum lintas bulan dan cabang,
      koreksi berversi serta keputusan Direktur. Khusus rencana pegawai
      bulanan sejak 28 Oktober 2026. TU memeriksa jadwal dan hak secara
      manual. Periksa asumsi batas hari libur dan Senin–Minggu di
      `db/hris/README.md`. Uji unit, PGlite dan browser tiruan lokal.
      Migrasi 43 belum dipasang di Supabase oleh agen.

### Payroll · Honorarium & Penghasilan Tambahan

- [x] `/dashboard/master-komponen-payroll?tab=honorarium` memakai migrasi
      42 setelah 41. Kategori master `honor` dengan referensi kegiatan,
      uraian tugas, tanggal, volume dan tarif. Rangkapan untuk referensi
      yang sama diperiksa di server termasuk lintas cabang. Mandat nominal,
      draf, keputusan Direktur, koreksi berversi dan rekap penugasan. TU
      memeriksa beban reguler serta bukti tugas. Tidak menghitung THP atau
      menjalankan pembayaran. Uji unit, PGlite dan browser lokal lulus.
      Migrasi 42 sudah dijalankan menurut pengguna. Lihat
      `db/hris/README.md` untuk prosedur dan batasan.

### Payroll · Tunjangan Tidak Tetap

- [x] **Payroll → Tunjangan Tidak Tetap** di
      `/dashboard/master-komponen-payroll?tab=tunjangan-tidak-tetap`.
      Migrasi 41 setelah 40. Pengajuan per pegawai, cabang dan bulan hak
      memakai versi komponen `variable`, kuantitas × tarif, persentase
      pokok disetujui, atau nominal akhir sesuai bukti. Rp0 eksplisit,
      perbandingan bulan lalu, revisi dengan alasan dan keputusan Direktur
      terpisah dari pemeriksaan SSU. Mandat sama dengan tunjangan tetap.
      Uji browser tiruan, PGlite dan unit lokal lulus. Migrasi 41 sudah
      dijalankan menurut pengguna. Lihat `db/hris/README.md`.

### Payroll · Tunjangan Tetap

- [x] `/dashboard/master-komponen-payroll?tab=tunjangan-tetap` memakai
      migrasi 40 setelah 39. Satu paket lengkap per pegawai dengan tanggal,
      bukti, versi komponen tetap dan nominal akhir per baris. Draf,
      pengajuan, persetujuan atau pengembalian Direktur dan histori memakai
      mandat nominal, draf dan penetapan yang sama dengan Gaji Pokok.
      Keputusan Rp0 memerlukan konfirmasi. Form SSU dan proyeksi membaca
      keputusan berlaku. Sejak 67, deklarasi manual dihapus. Rumus persentase dan syarat penerima masih
      diperiksa manual. Uji PGlite dan browser tiruan lulus. Migrasi 40
      sudah dijalankan menurut pengguna. Lihat `db/hris/README.md`.

### Payroll · Master Komponen

- [x] Katalog lembaga di `/dashboard/master-komponen-payroll` melalui
      **Payroll → Master Komponen Payroll**. Migrasi 39 setelah 38, memakai
      mandat lembaga `policy.read` dan `policy.manage` yang juga membuka
      kebijakan SSU. Definisi per kode berversi, arsip, pemulihan dan audit.
      Contoh hanya untuk prakisi. Penetapan tunjangan tetap tersedia
      sesudah migrasi 40. Hitung THP belum termasuk. Uji lokal PGlite dan browser
      dengan data tiruan lulus. Migrasi 39 sudah dijalankan menurut pengguna.
      Panduan di `db/hris/README.md` dan `docs/RISET-PAYROLL-INDONESIA.md`.

### SSU · Input UMK terpadu

- [x] Panel minimum terpisah dihapus. Isian UMK resmi dan simulasi ada di
      Edit parameter dan konfigurasi awal. Tahun mengikuti tanggal acuan.
      Migrasi 37 setelah 36 menambahkan RPC transaksional untuk menyimpan draf
      dan wilayah yang dicentang dengan sumber SK serta pemeriksaan revisi.
      Simulasi dan skenario tanpa centang tidak mengubah UMK resmi.
      Pengguna mengonfirmasi pemasangan migrasi 36 dan 37.

### SSU · Migrasi 36 dan verifikasi lokal

- [x] `db/hris/36_ssu_governance.sql` sesudah 35. Pengelola kebijakan mencatat
      minimum resmi bulanan per wilayah dan tahun beserta rujukan sektor.
      Acuan G1 simulasi tetap terpisah. Pengajuan serta persetujuan memeriksa
      minimum dan porsi pokok 75% di server. Tunjangan yang belum diketahui
      tidak boleh dianggap nol. Deklarasi bertanda bukti di formulir gaji
      tidak menetapkan nominal tunjangan. Gunakan `hris_ssu_salary_checked`.
- [x] Skenario baru memerlukan dokumentasi konsultasi dan tanggal tinjauan
      melalui `hris_ssu_policy_action_checked`. Pengingat dalam aplikasi ada
      di Ringkasan dan Kebijakan aktif. Pengelola menentukan jadwal sendiri.
      Lampiran PP/PKB memakai kebijakan aktif, surat pribadi memakai RPC
      `hris_ssu_notice` sesuai cabang dan tidak memuat nominal pegawai lain.
      Pencetakan tidak mengirim atau menandatangani dokumen.
- [x] Panduan mengacu UU 27/2026 dan ketentuan pelaksanaan yang masih sesuai.
      Uji lokal ada di `tests/hris/ssu-db.mjs` dan `tests/hris/ssu-governance-browser.mjs`.
      Verifikasi 4/4 produksi terdahulu hanya mencakup migrasi 34–35.
      Verifikasi ulang produksi sesudah 36 belum dilakukan.

### SSU setelah verifikasi akhir migrasi 34–35

- [x] Uji Proyeksi 30 Tahun tersedia sebagai dialog melalui **Parameter →
      Struktur dan masa kerja**. Tombol dan hasil analisis tidak lagi tampil
      di Ringkasan atau sidebar. Tautan lama `?tab=career` membuka Parameter.
      Pratinjau kebijakan Direktur tetap terpisah dari simulasi.

- [x] Pada pemeriksaan Supabase melalui sesi HRIS, migrasi 34 mula-mula
      menghasilkan 2/4 kontrol lulus. RLS aktif, tetapi izin langsung pada
      lima tabel dan izin eksekusi anonim pada tiga RPC masih terlalu luas.
      Setelah pengguna memasang migrasi 35, hasil pemeriksaan ulang **4/4 lulus**.
      Kontrol mencakup akses RPC, RLS dan izin tabel, trigger pencatatan
      perubahan, serta pengaman konflik kepentingan dan periode keputusan.
- [x] Migrasi 34 menolak pengusul atau penerima gaji yang mencoba menyetujui
      atau mengembalikan usulan sendiri, usulan pokok ganda lintas cabang
      yang masih menunggu keputusan, serta alasan wajib yang hanya berisi
      spasi. Migrasi 35 memperketat izin tabel dan fungsi upah lama.
      Pertahankan validasi server, pembatasan mandat dan riwayat keputusan.
- [x] Uji integrasi lokal `node tests/hris/ssu-db.mjs` memeriksa pemisahan
      skenario, kebijakan aktif dan penetapan gaji, perubahan kebijakan,
      penolakan konflik, keutuhan riwayat dan pemulihan akses migrasi 35.
      Uji menggunakan database sementara. Verifikasi produksi bersifat
      baca saja dan tidak membuat keputusan gaji percobaan.
- [x] Atas permintaan pengguna, halaman dan submenu Audit kesiapan SSU
      sudah dihapus. Tautan lama `?tab=readiness` menampilkan Ringkasan.
      Panduan tetap memuat metode, contoh hitung dan rujukan hukum.
      Untuk audit teknis berikutnya gunakan RPC `hris_ssu_system_checks()`
      dengan sesi bermandat sesuai `db/hris/README.md`. Hasil 4/4 berlaku
      saat pemeriksaan. Kelengkapan data pegawai ditangani internal HSIBS.
      Persetujuan kebijakan dan nominal tetap terpisah dari audit instalasi.

### Selesai

- [x] Analisis dua workbook Excel (rumus, baseline, 43 pemeriksaan) + audit bukti.
- [x] Prinsip bisnis A.1 dan B.1 disetujui pengguna.
- [x] Blueprint integrasi + entitas + API logis + matriks akses.
- [x] Verifikasi **struktur** schema HIBRO live (23 tabel, 26 relasi).
- [x] Temuan: schema live menyimpang dari file migrasi HIBRO; ada kebocoran anon.
- [x] Verifikasi **isi/constraint/RLS** HIBRO — Q1–Q15 lengkap, tercatat di
      `VERIFIKASI-SCHEMA.md` §9 (7 Des 2026).
- [x] Draf DDL `hris_*` dengan RLS tertutup, jam mengajar manual, mandat
      berbasis `auth.uid()`, dan seed contoh (`db/hris/`).
- [x] RPC dan UI untuk upah pokok (`db/hris/08_wage_rpc.sql`, `/dashboard/upah`):
      mandat, pegawai per cabang, rekomendasi, pengajuan, tinjauan, pengembalian
      dengan alasan, penetapan Direktur, revisi, dan riwayat keputusan.
- [x] RPC dan UI input jam mengajar efektif guru per skenario/cabang/bulan
      (D25, `db/hris/09_teacher_workload_rpc.sql`, `/dashboard/manpower`):
      horizon skenario 12 bulan, 0 jam eksplisit dibedakan dari belum diisi.
- [x] `/dashboard/manpower` menampilkan proyeksi kebutuhan bulanan, kapasitas,
      gap jam/orang, kekurangan pertama, dan perkiraan bulan mulai rekrut memakai
      `gap.js` (D18/D19/D21). Parameter D15/D19, alokasi FTE per guru per bulan,
      dan hasil per bulan disimpan lewat `db/hris/10_manpower_projection_rpc.sql`
      ke `hris_planning_scenarios.assumptions`, `hris_employee_capacity`,
      `hris_allocations`, dan `hris_staffing_results`. Hasil memakai asumsi
      perencanaan dan alokasi yang diisi di HRIS.
      Simpan dilakukan dalam satu transaksi. Migrasi 10 dan RPC diuji pada
      PostgreSQL lokal dengan data tiruan: FTE 0, bulan belum lengkap, rollback,
      penandaan hasil basi, dan cakupan mandat.
- [x] Koneksi aplikasi ke proyek Supabase HIBRO sudah dikonfigurasi di `.env`.
      Endpoint Auth produksi merespons HTTP 200 dan login email aktif.
      Alur login/logout dan MFA di browser diuji dengan layanan Auth tiruan;
      pemeriksaan MFA di RPC diuji di PostgreSQL lokal.
- [x] `/dashboard` menjadi halaman utama setelah login, tanpa panggilan RPC
      HRIS saat membuka dasbor. Sidebar tersedia di semua halaman terautentikasi
      di bawah `/dashboard`: Dasbor, Penetapan Upah Pokok, Simulasi Upah, dan
      Beban Mengajar Guru. Di HP, menu dibuka lewat tombol di kiri atas.
- [x] `/dashboard/simulasi-upah` menghitung skala upah berdasarkan grade,
      pendidikan, dan masa kerja dengan parameter **CONTOH**. Simulasi berjalan
      di browser tanpa API HRIS dan tanpa menyimpan data.
- [x] Modul resmi menampilkan pesan khusus jika skema atau RPC HRIS belum
      tersedia (`PGRST106`/`PGRST202`). Probe read-only pada target `.env`
      (HIBRO produksi) mendapat `PGRST106` untuk permintaan anon ke schema `hris`;
      probe ini tidak membuktikan status instalasi schema di database.
- [x] Mesin hitung murni upah + manpower dasar + 25 unit test baseline Excel
      (`src/lib/hris/calc/`, `tests/hris/`, lihat `MESIN-HITUNG.md`).
- [x] Mesin hitung tahap 2: proyeksi populasi, konversi JP, coverage shift
      asrama, gap vs kapasitas eksisting, anggaran upah + 42 uji spesifikasi
      (total 67 uji). Parameter memakai CONTOH (D4); hasil resmi menunggu
      parameter resmi + data live.
- [x] Setelah perubahan sidebar, build, lint, 67 unit test, serta uji browser
      lokal untuk navigasi desktop/HP dan alur modul lulus.

### Pivot template referensi (7 Des 2026)

- [x] Analisis template `contoh_template_yangbenar` (MD + HTML + ekstraksi rumus
      langsung dari workbook `template_excelapp_hr`): dua fitur inti —
      Perencanaan & Pemetaan Pegawai dan Struktur & Skala Upah. Rumus Excel
      terverifikasi cocok dengan mesin hitung yang sudah ada.
- [x] Keputusan pengguna: modul lama **dihapus**, Struktur & Skala Upah dibangun
      dulu, data pegawai **dari HIBRO** (read-only; data upah tetap milik HRIS
      karena HIBRO kosong), tabel/RPC tak terpakai masuk rencana penghapusan.
      Rencana lengkap: `docs/RENCANA-PERBAIKAN-TEMPLATE.md`.
- [x] Modul lama dihapus: `wage-workspace.jsx`, `teacher-workload.jsx`,
      `manpower-projection.jsx`, `wage-simulation.jsx` beserta route
      (`/dashboard/upah`, `/dashboard/simulasi-upah`, `/dashboard/manpower`),
      menu sidebar, dan kartu dasbor.
- [x] `/dashboard/struktur-upah` (Struktur & Skala Upah): panel parameter
      (UMK/UMK simulasi/jarak/lebar/tenure/pendidikan), tabel rentang golongan,
      evaluasi jabatan 5 faktor (bobot+level → skor → golongan), posisi gaji
      (skala, status, compa-ratio), tabel pegawai dimuat dari HIBRO
      (`kepegawaian` + `kepegawaian_pendidikan_formal`, status aktif) dengan
      gaji pokok manual per sesi, dan simulasi anggaran per golongan (UMK lama
      vs baru, jumlah manual/roster). Semua hitungan memakai `calc/wage.js`;
      lint, build, dan 67 unit test lulus.
- [x] DDL `db/hris/` **belum diubah** — penyusunan ulang (hapus
      `hris_wage_calculations`, `hris_shifts`, `hris_shift_assignments`,
      `hris_budget_lines`, `hris_teacher_monthly_workloads`, sederhanakan
      `hris_wage_decisions`, ganti RPC 08–10) mengikuti disposisi di
      `docs/RENCANA-PERBAIKAN-TEMPLATE.md` §3. Schema belum pernah terpasang,
      jadi perubahan = menyunting DDL, bukan migrasi DROP.

### Selesai (tambahan)

- [x] Pengaturan mandat di `/dashboard/pengaturan-mandat` (18 Des 2026):
      daftar satu-per-satu diganti pilihan pegawai (Autocomplete, hanya akun
      terpilih yang tampil) dengan daftar centang izin dan filter cakupan
      cabang (`Semua cabang` atau satu cabang). Izin lembaga (`policy.read`,
      `policy.manage`, `wage.decide`) selalu berlaku seluruh lembaga. Centang
      beberapa izin sekaligus ditampung lokal (termasuk saat cakupan diganti)
      lalu disimpan lewat RPC baru `hris_save_staffing_access_bulk` (migrasi
      31, satu transaksi, validasi `access.manage`, pegawai aktif, konflik
      unik, dan audit; RPC lama tetap ada). Daftar mandat yang sudah ada
      berupa tabel satu baris per akun yang dapat diperluas untuk melihat
      rincian izin, cakupan, dan status, dengan tombol **Atur**. Helper murni
      `src/lib/hris/staffing-access-matrix.js`; 133 unit test, lint, build,
      dan uji PGlite 01–31 lulus. Migrasi 31 belum dipasang di Supabase.
- [x] Sumber data HIBRO sepenuhnya otomatis di `/dashboard/perencanaan-pegawai`
      (15 Des 2026): tombol "Muat data/Muat ulang HIBRO" dihapus; pemuatan
      tetap otomatis saat halaman dibuka/tahun berubah, kegagalan memuat
      dicoba ulang otomatis saat jaringan kembali (`online`) atau tab aktif
      kembali (`visibilitychange`), dan data basi (>5 menit, tanpa draf/dialog
      terbuka) disegarkan otomatis — stempel waktu diperbarui juga saat
      penyegaran gagal agar tidak berulang setiap alt-tab. Pesan error
      menjelaskan perilaku otomatis; `db/hris/README.md` ikut diperbarui.
- [x] Filter inline menggantikan dialog filter (15 Des 2026): tombol Filter
      dan `staffing-filter-dialog.jsx` dihapus; Tahun Ajaran, Bulan, Cabang,
      Bidang, Jabatan, dan Cari kini tampil langsung sebagai field di atas
      kartu tab dan langsung diterapkan (tahun/bulan tetap di URL `tahun`
      /`bulan`, cakupan di state). Nilai filter cabang bawaan diganti
      "Semua cabang" (sebelumnya "Semua cakupan"); chip cabang hanya tampil
      saat cabang spesifik dipilih, opsi dropdown dan CSV ikut memakai
      istilah baru.
- [x] Opsi "Seluruh lembaga" dihapus dari filter cabang (15 Des 2026,
      keputusan pengguna): dropdown Cabang dan chip filter cepat kini hanya
      "Semua cabang" + daftar cabang. Sebelumnya konstanta `ALL_BRANCHES_CAMPUS`
      bernilai "Seluruh Cabang" sehingga tampak kembar dengan "Semua cabang";
      nilainya kini "Seluruh lembaga" (konsisten dengan RPC 16/18 dan
      `staffing-access-settings.jsx`) dan hanya dipakai sebagai LABEL baris
      jabatan lembaga di tabel kebutuhan, usulan, dan kandidat — bukan opsi
      filter. Baris lembaga juga tidak tampil di matriks Ringkasan;
      `matrixCampuses` dihitung terpisah dari opsi filter.
- [x] Matriks "Pemetaan Kebutuhan" di tab Ringkasan (15 Des 2026):
      tabel baris = cabang saja (baris jabatan lembaga tidak ditampilkan,
      sesuai keputusan pengguna), kolom = bulan tahun ajaran Juli–Juni ke
      kanan, sel = jumlah kebutuhan (orang) per bulan dengan penjumlahan
      sebagian (belum terhitung = "—" + tooltip penyebab, tanpa simbol; baris
      Total hanya menjumlahkan baris cabang yang tampil; kolom bulan terpilih
      ditandai; kolom cabang sticky saat scroll horizontal). Jabatan HIBRO
      tanpa cabang (`campus = 'Seluruh lembaga'`, master jabatan global yang
      sama di semua cabang) diberlakukan ke setiap baris cabang pada matriks
      (sel dan rincian jabatan ikut menghitungnya; filter cabang tetap
      menyertakan jabatan bersama), sementara tab Kebutuhan tidak berubah.
      Baris cabang
      dapat diklik (tombol panah selalu tampil di setiap baris cabang, juga
      saat belum ada jabatan — baris penuh dapat diklik, `aria-expanded`)
      untuk memperluas rincian jabatan di bawahnya — tiap jabatan memperoleh
      baris 12 bulan sendiri, urut nama; cabang tanpa jabatan menampilkan
      pesan saat diperluas. Fungsi murni `campusNeedMatrix` di
      `staffing-scenario.js` (baris membawa `jobs` ber-sel bulanan) + unit
      test (total 89 uji). Judul bagian dan teks keterangan di bawah tabel
      disunting pengguna ("Pemetaan Kebutuhan", keterangan dihapus).
      Lint, 89 unit test, dan build lulus.
      **Koreksi:** kebutuhan jabatan lintas cabang (master tanpa cabang)
      muncul **dua sisi** — di cabang lokasi kerja pegawai maupun cabang
      dalam cakupan tugasnya (dilayani tanpa penempatan). Nama jabatan pada
      rincian matriks dapat diklik untuk membuka dialog rincian jabatan
      (berisi chip lokasi kerja/cakupan tugas, jam teralokasi bulan ini,
      rata-rata jam/hari tercatat, dan tabel alokasi harian). Total
      menghitung setiap jabatan sekali; jabatan yang belum punya alokasi
      berlabel "Belum ada lokasi kerja" dan hanya tercatat di total. Rincian
      jabatan menampilkan lokasi kerja dan cakupan tugas (cabang yang
      dilayani tanpa penempatan) bulan
      terpilih. Usulan/kandidat cakupan lintas
      cabang berlabel "Lintas cabang"; label "Semua cabang" di Pengaturan
      Mandat berarti akses seluruh cabang + jabatan lintas cabang.
      Tabel "Penugasan per cabang" dan catatan kaki jumlah jabatan yang belum
      dialokasikan dihapus dari tampilan atas permintaan pengguna (16 Des 2026).

- [x] Audit tab Kebutuhan (15 Des 2026): metode hitung rasio/struktural/beban
      dinilai layak untuk estimasi, tetapi cakupan layanan belum per lokasi/shift
      dan basis jam permintaan vs alokasi belum sama — laporan lengkap di
      `docs/AUDIT-PERENCANAAN-PEGAWAI.md`. Panduan form + rujukan eksternal
      (PermenPANRB 1/2020, WHO WISN, CIPD, Permendikdasmen 11/2025, DfE NMS)
      ditambahkan di form parameter, tanggal layanan, dan alokasi.
- [x] Perbaikan "parameter tidak tersimpan" (15 Des 2026): semua kondisi yang
      memblokir simpan parameter kini menampilkan pesan eksplisit (migrasi 17
      belum terpasang, pemuatan HIBRO berjalan, tahun tidak termuat, mandat,
      validasi form); simpan sukses menampilkan konfirmasi revisi lalu memuat
      ulang data dari server; helper "Proyeksi jumlah santri" menjelaskan
      cakupan bulan. Pengguna menjalankan ulang migrasi 17 dan mendapat 42P07
      (tabel sudah ada) — artinya migrasi 17 **sudah terpasang** di Supabase
      target dan penyebab keluhan bukan migrasi hilang. Skrip 17 dibuat
      idempotent (create table if not exists, add column if not exists,
      create or replace function/trigger) supaya aman dijalankan ulang.
- [x] Basis selisih "Ketersediaan bulanan" (15 Des 2026, keputusan pengguna:
      pegawai unik teralokasi): baris rasio/struktural tanpa jadwal dinas
      (mis. direktur lintas cabang) kini dapat berhitung — selisih =
      kebutuhan − pegawai unik teralokasi bulan itu; kolom Tanggal layanan
      disembunyikan pada basis ini; rincian menampilkan "Basis selisih" dan
      "Jam teralokasi bulan ini"; CSV menambah kolom Basis selisih; versi
      formula staffing-v2; migrasi 17 menerima kunci `coverageBasis`
      (jalankan ulang 17). Default tetap per tanggal layanan sehingga baris
      lama tidak berubah perilaku. 85 unit test, lint, build lulus.
- [x] Paket perbaikan alokasi harian (15 Des 2026, pilihan pengguna 1+2+3):
      migrasi 18 `18_staffing_pattern_allocations.sql` — (1) RPC baru
      `hris_staffing_bulk_allocation` untuk tombol **Isi berpola** (satu
      pegawai/cabang/jabatan/bulan, maks. 31 tanggal, tanggal boleh
      duplikat di input; tanggal yang sudah tercatat atau berkonflik
      kapasitas harian dilewati dan dilaporkan per tanggal, advisory lock
      diurut menurut nilai kunci seperti RPC Ubah); (2) `allocation-save`
      tidak lagi menimpa baris lama (duplikat → galat 23505 dengan pesan
      memakai tombol Ubah); (3) rincian baris "Seluruh lembaga" menampilkan
      tabel Distribusi alokasi per cabang (jam/hari/pegawai unik,
      `allocationUsageByBranch`). Galat Tambah/Ubah alokasi kini tampil di
      form, bukan hanya alert atas halaman. Diverifikasi PGlite: migrasi
      00–18, berpola, ulang idempoten, konflik kapasitas, duplikasi,
      tanggal lintas bulan/tidak valid, mandat cabang/lembaga/anon.
- [x] Prakisi form alokasi (15 Des 2026): form **Isi berpola** dan
      **Tambah alokasi** prakisi pegawai/cabang/jenis kerja/jam/catatan
      dari alokasi terbaru jabatan tersebut (`latestAllocation`,
      lingkup cabang untuk baris cabang); tanggal tetap rentang bulan yang
      dibuka. 88 unit test, lint, build lulus. Migrasi 18 belum terpasang
      di Supabase; fitur berpola aktif setelah migrasi 17 dan 18 dipasang.
- [x] Perencanaan multi-bulan (15 Des 2026): (1) form **Ubah parameter
      kebutuhan** mendapat tab **Bulan terpilih** (perilaku lama) dan
      **Semua bulan (TA)** (`staffing-parameter-months.jsx`) untuk mengisi
      proyeksi santri, hari efektif, dan tanggal layanan 12 bulan Juli–Juni
      sekaligus; salin nilai bulan sumber ke semua bulan, pembentuk tanggal
      layanan dari pola hari sepekan atau tanggal tetap, validasi akhir bulan
      per bulan lewat `staffing-parameters.js` (helper murni), lalu simpan
      lewat RPC 17 yang sama. (2) Migrasi 20
      `20_staffing_cross_month_allocations.sql` (idempoten, prasyarat 18/19)
      menambah `hris_staffing_bulk_allocation_range` (1–366 tanggal dalam satu
      tahun ajaran, urutan advisory lock sama, laporan dibuat/dilewati per
      tanggal & bulan) dan `hris_staffing_copy_month_allocations` (salin
      alokasi bulan sebelumnya dengan angka tanggal sama; lewati tanggal tak
      ada/duplikat/konflik kapasitas). (3) Form **Isi berpola** mendapat
      cakupan Bulan ini / Sampai akhir TA / Seluruh TA, pratinjau jumlah
      tanggal per bulan, batas 366 tanggal, dan pesan bila migrasi 20 belum
      terpasang; rincian jabatan mendapat tombol **Salin bulan sebelumnya**
      dengan dialog konfirmasi. 100 unit test, lint, build lulus; migrasi
      00–20 + RPC 20 (lintas bulan, duplikat, konflik, salin, ulang
      idempoten, sesi belum terverifikasi) diverifikasi di PGlite dengan
      master tiruan. Migrasi 20 belum terpasang di Supabase; fitur lintas
      bulan/salin bulan aktif setelah 17–20 dipasang.
- [x] Bulan tujuan pada form alokasi harian (15 Des 2026): form **Tambah
      alokasi harian** dan **Ubah alokasi harian** mendapat pilihan 12 bulan
      tahun ajaran (Juli–Juni). Satu tanggal acuan (hari ke-N) diterapkan ke
      setiap bulan terpilih; bulan yang tidak memiliki tanggal tersebut
      dilewati. Mode Tambah memakai
      `hris_staffing_bulk_allocation_range`; mode Ubah memakai RPC baru
      `hris_staffing_apply_allocation_range` yang mengubah baris saat ini
      dengan cek revisi lalu hanya membuat alokasi baru di bulan lain yang
      belum punya baris. Helper murni `allocationDatesForMonths` di
      `staffing-parameters.js`; 100 unit test, lint, build lulus. RPC baru
      diverifikasi di PGlite (ubah lintas bulan, revisi basi, duplikat,
      tambah). Migrasi 20 belum terpasang di Supabase.
- [x] Hapus alokasi lintas bulan dari rincian jabatan (16 Des 2026): tombol
      kalender **Bulan bertugas** pada baris alokasi harian membuka
      `staffing-allocation-months-dialog.jsx` yang menampilkan seluruh bulan
      alokasi pegawai tersebut pada jabatan/cabang terpilih. Bulan yang
      dicentang dihapus sekaligus lewat RPC baru
      `hris_staffing_bulk_delete_allocation_range` di migrasi
      20 (batas 500 baris per permintaan, cek revisi per baris, mandat
      `manpower.manage` per cabang, urutan advisory lock sama). Baris basi,
      di luar izin, atau di luar tahun ajaran dilewati dan dilaporkan; pesan
      migrasi 20 muncul bila RPC belum terpasang. Diverifikasi di PGlite
      (lintas bulan, revisi basi, jabatan lembaga, tahun lain, input kosong,
      anon); lint, 101 unit test, dan build lulus.
- [x] Mode baca saja di `/dashboard/perencanaan-pegawai` (17 Des 2026):
      kontrol tulis hanya tampil bagi pemegang mandat terkait —
      `manpower.manage` untuk **Buat usulan**, **Tambah kandidat**,
      **Ubah parameter**, dan seluruh aksi alokasi harian
      (Tambah/Isi berpola/Salin/Ubah/Hapus/pilih massal); `manpower.review`
      untuk **Tandai ditinjau/Kembalikan**; `manpower.approve` untuk
      **Setujui**. Tombol/aksi yang tidak menjadi hak akun tidak dirender
      (bukan sekadar dinonaktifkan), kolom Tindakan/Aksi kosong disembunyikan,
      dan akun tanpa mandat tulis apa pun mendapat chip **Hanya lihat**.
      Dialog usulan/kandidat juga tidak dirender tanpa baris yang dapat
      dikelola. RPC server tetap menjadi penjaga akhir. Diverifikasi dengan
      uji browser akun baca saja (tanpa satu pun tombol edit/RPC tulis),
      uji browser pemilik mandat, 101 unit test, lint, dan build lulus.
- [x] Hapus usulan draft (17 Des 2026): tab Usulan mendapat tombol **Hapus**
      untuk usulan berstatus `draft` saja, memakai mandat `manpower.manage`
      pada cakupan cabang usulan (bukan `manpower.review`/`approve`, bukan
      pembuat saja). Migrasi 22 `22_staffing_delete_draft_proposal.sql`
      menambah RPC `hris_staffing_delete_proposal(p_id uuid)` yang
      mengunci usulan, memeriksa sesi + mandat, menolak status selain draft,
      lalu menghapus kandidat usulan tersebut (laporan `candidatesDeleted`)
      dan usulannya; audit trigger mencatat keduanya. Dialog konfirmasi
      menyebut jumlah kandidat yang ikut terhapus. Tombol Hapus menghitung
      mandat dari cakupan cabang usulan (`plan.branchId` + `branches.can_manage`
      / `lembaga.can_manage`), bukan hanya pencocokan `roleKey`, agar usulan
      lama untuk jabatan master tanpa cabang (roleKey cabang sebelum migrasi
      16) tetap bisa dihapus pemegang `manpower.manage`. Mode baca saja tetap
      tanpa tombol. Diverifikasi PGlite (migrasi 00–22, ulang 22, draft+kandidat,
      kandidat usulan lain aman, submitted/reviewed/approved/returned ditolak,
      mandat cabang/lembaga/read-only/tanpa sesi/id kosong); lint, 101 unit
      test, build lulus. Migrasi 22 belum terpasang di Supabase.
- [x] Usulan jabatan global untuk cabang tertentu (17 Des 2026, Opsi A):
      jabatan HIBRO tanpa cabang (`cabang_id NULL`) kini dapat diusulkan ke
      cabang pilihan lewat field **Cabang tujuan** di dialog "Buat usulan"
      (`branchId` dikirim ke `hris_staffing_action`; RPC 16/18 sudah menerima
      jabatan global untuk cabang sehingga tidak ada migrasi SQL baru). Daftar
      jabatan cabang menyertakan baris lembaga untuk jabatan global; usulan
      tersimpan dengan `cabang_id` cabang dan `roleKey` `<cabang>:<jabatan>`.
      Perhitungan pratinjau, saran tambahan, validasi, dan pengajuan memakai
      `scopedRoleForKey` (populasi dan alokasi cabang terpilih; proyeksi
      populasi agregat lembaga tidak diwariskan). Aksi usulan/kandidat dan
      pilihan kandidat memakai key cabang yang sama; baris lembaga menghitung
      proyeksi usulan cabang ber-jobId sama. 106 unit test, lint, dan build
      lulus; pengujian browser/PostgREST dengan akun bermandat belum dilakukan.
- [x] Label teks pada rail sidebar kiri (18 Des 2026): rail mini
      (`nav-vertical.jsx`, `--layout-nav-mini-width` 76px → 96px) kini
      menampilkan nama modul (`menu.subheader`) di bawah tiap ikon dalam
      tombol `ButtonBase` bertumpuk (ikon 24px + teks 11px/600, lebar 80px,
      `minHeight` 76px, boleh 2 baris); tooltip nama modul dihapus karena teks
      sudah terlihat, `aria-label` dan `aria-current` tetap. Panel modul 260px
      tidak berubah. Pratinjau tiruan HTML memastikan keempat label ("Dasbor",
      "Struktur & Skala Upah", "Man Power Planning", "Pengaturan") terbaca
      tanpa terpotong. Lint dan build lulus.

### Belum selesai

- [x] `/dashboard/perencanaan-pegawai`: filter, KPI, grafik bulanan, rincian
      rasio/beban/formasi, dan ekspor CSV dari hasil terfilter.
- [x] Tabel Kebutuhan (8 Des 2026): baris grup jabatan multi-cabang kini
      menampilkan total keseluruhan cabang (Butuh/Tersedia/Selisih) saat
      dirinci maupun saat disembunyikan — selisih orang (rasio/struktural)
      dan jam (beban kerja) tidak dicampur; pegawai unik antarcabang tidak
      dihitung dua kali; cabang yang belum terhitung tidak dianggap nol —
      penanda hanya lewat tooltip hover, tanpa simbol pada angka
      (`jobGroupTotals`/`shortageLabel` di `staffing-scenario.js`).
      KPI Ringkasan memakai penjumlahan yang sama sehingga tidak lagi
      menampilkan `—` padahal tabel berisi angka. Urutan baris disortir
      deterministik (RPC `jobs` tanpa ORDER BY; `ORDER BY` juga ditambah
      ke DDL 11/14). 80 unit test lulus.
- [x] `db/hris/11_staffing_workflow.sql`: pembacaan master HIBRO menurut
      cabang, alokasi harian, draf/pengajuan/tinjauan/persetujuan/pengembalian,
      kandidat, dan penautan ke pegawai HIBRO dengan audit.
- [x] Perbaikan sumber data Perencanaan Pegawai (8 Des 2026): data HIBRO kini
      dimuat otomatis saat halaman dibuka dan saat tahun ajaran berubah
      (`loadHibro` dipicu useEffect, tidak lagi digerbangi param `sumber=hibro`
      atau ref sesi). State awal bukan lagi data contoh — kalau HIBRO gagal
      dimuat, tabel kosong + alert error + aksi tulis terblokir (fail-closed
      via `sourceUnavailable` tanpa param URL), chip berlabel "Data HIBRO
      tidak tersedia", dan `LoadingScreen` menggantikan halaman saat muat
      pertama.
      `AuthGuard` menyimpan `returnTo` lengkap dengan query string dan
      `GuestGuard` memeriksa daftar putih pada pathname-nya saja, sehingga
      `?tab=kebutuhan` bertahan melewati logout/login. Lint, 80 unit test,
      dan build lulus.
- [x] Jabatan lembaga satu baris "Seluruh lembaga" (8 Des 2026): jabatan HIBRO
      `cabang_id NULL` (mis. Direktur Pendidikan) tidak lagi diduplikasi per
      cabang di tabel kebutuhan — migrasi
      `db/hris/16_staffing_lembaga_scope.sql` membuat `jobs` berisi satu entri
      `branchId NULL` (hanya untuk akun ber-cakupan cabang lengkap),
      mengizinkan `hris_staffing_proposals.cabang_id NULL` (otorisasi mandat
      lembaga), menolak jabatan cabang untuk cakupan lembaga, dan mengizinkan
      `candidate-link` rencana lembaga ke pegawai tertaut cabang mana pun.
      `computeRoleRow` (`staffing-scenario.js`) menjumlahkan santri seluruh
      cabang dan alokasi lintas cabang untuk baris lembaga dengan pegawai
      unik; baris cabang tetap mencocokkan cabangnya sendiri. UI
      (`staffing-map.jsx`, `staffing-allocation-form.jsx`): label kampus
      "Seluruh lembaga", mandat lembaga untuk canManage/Review/Approve,
      pegawai dedup per orang, form alokasi memilih cabang penugasan, dan
      kolom cabang pada rincian alokasi. Alokasi harian tetap per cabang +
      pengaman kapasitas harian lintas cabang. 84 unit test, lint, build lulus;
      migrasi 00–16 + skenario lembaga (visibilitas cabang vs lembaga, alur
      usulan, penolakan mandat cabang, konflik kapasitas, kandidat, edit)
      diverifikasi di PGlite dengan master tiruan.
- [x] Opsi bidang "Semua bidang" untuk jabatan lintas bidang (8 Des 2026):
      penelusuran repo HIBRO (read-only) membuktikan bidang tidak melekat pada
      jabatan — `jabatan` tanpa kolom bidang; `kepegawaian_bidang` adalah relasi
      per pegawai (multi-bidang, `is_primary` maks 1, `is_kepala` boleh banyak,
      form multi-select di `kepegawaian-bidang-select.jsx`); jabatan "Direktur
      Pendidikan" (DP-001, migrasi `20261024_bidang_pegawai.sql`) di-seed tanpa
      cabang sebagai root org chart hierarki `atasan_langsung_id` — tidak ada
      pengisian bidang khusus untuk jabatan lintas bidang di HIBRO. Karena itu
      field Bidang di modal "Ubah parameter kebutuhan" (`staffing-map.jsx`)
      ditambah opsi "Semua bidang" (dan pembaruan teks bantuan
      `staffing-parameter-help.jsx`; teks bantuan pendek pada modal tidak
      dipakai). Nilai "Semua bidang" dipakai bersama
      konstanta filter `ALL_DIVISIONS`: opsi filter tidak diduplikasi
      (`divisiOptions`), nilai filter bertahan saat reload, dan baris lintas
      bidang tampil saat filter Bidang = "Semua bidang" (default) — konsisten
      dengan baris "Seluruh lembaga" yang tersembunyi saat filter cabang
      spesifik, agar total per bidang tidak tercampur jabatan lintas bidang.
      Nilai tersimpan sebagai teks di payload usulan (RPC 11 tidak membatasi);
      CSV/tabel/label usulan menampilkan nilai apa adanya. Lint, 84 unit test,
      build lulus.
- [x] Panduan pengisian "Tanggal layanan" dengan ikon "i" (8 Des 2026): field
      Tanggal layanan di modal "Ubah parameter kebutuhan" (metode rasio/
      struktural, mode HIBRO) kini memakai komponen
      `staffing-coverage-days-field.jsx` — ikon info (i) di ujung kolom membuka
      panel panduan berisi cara mengisi (tanggal layanan per bulan, dipisah
      koma; petugas dihitung dari alokasi penuh tercatat; kekurangan = tanggal
      tersulit; kosong = "Cakupan belum diketahui", bukan nol) dan contoh pola:
      sekali sepekan `1, 8, 15, 22, 29`, dua kali sepekan
      `2, 4, 9, 11, 16, 18, 23, 25`, setiap hari `1..lastDay`. Placeholder
      diubah ke contoh riil; butir panduan di `staffing-parameter-help.jsx`
      kini merujuk ke ikon tersebut. Ikon memakai `eva:info-outline` (sudah
      terdaftar offline). Panduan tampil sebagai dialog terpisah
      (`StaffingFormDialog` tanpa submit, aksi Tutup, contoh pola dalam tabel)
      di atas modal form agar form tetap ringkas. Lint, 84 unit test, build
      lulus.
- [ ] Validasi Fase 2–3 lewat PostgREST Supabase uji dengan akun bermandat.
      Kontrak efektif dan cakupan shift otomatis, periode lintas
      tahun, serta pemetaan kelompok layanan yang lebih rinci belum tersedia.
- [ ] Keputusan bisnis lanjutan: parameter resmi upah (UMK, jarak, lebar,
      tenure, tambahan pendidikan, bobot faktor) dan rasio layanan — angka
      CONTOH hanya untuk pengembangan; D1–D25 di `LEMBAR-KEPUTUSAN.md`.
- [ ] Penyusunan ulang DDL `db/hris/` sesuai disposisi (masih draf; belum
      pernah terpasang di Supabase mana pun).
- [ ] Uji akses RPC schema `hris` ditunda sampai set RPC ramping (Fase 1c)
      dibuat; koneksi Supabase dan Auth sudah terkonfirmasi.

## 7. Langkah berikutnya (kerjakan berurutan)

1. Pertahankan dasbor, sidebar, dan simulasi sebagai versi sementara yang
   tetap dapat dipakai tanpa API HRIS setelah login.
2. Lengkapi konfigurasi kebijakan/mandat dan tunjangan untuk rilis upah;
   gunakan parameter CONTOH hanya untuk pengembangan dan simulasi.
3. Setelah tersedia proyek Supabase uji, jalankan migrasi dan validasi akses
   sesuai `db/hris/README.md`. Status uji lokal tidak berarti siap produksi.
4. Lanjutkan pemetaan tenaga dan proyeksi anggaran di HRIS. Proyeksi guru
   memakai jam bulanan D25 dan alokasi FTE yang sudah tersimpan di
   `/dashboard/manpower` (RPC `10_manpower_projection_rpc.sql`). Dasar
   proyeksi anggaran adalah rencana upah yang disetujui dan asumsi lowongan.

Untuk fitur baru, pastikan DDL, mesin hitung, dan keputusan bisnis minimum
tersedia sebelum membangun UI.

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
  di samping `is_libur`; Q15 menemukan 4 entri bertanda efektif.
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
| `verifikasi-schema/VERIFIKASI-SCHEMA.md` | Hasil probe struktur live + gap data + hasil SQL Q1–Q15 |
| `verifikasi-schema/VERIFIKASI-SQL.sql` | Q1–Q15 untuk dijalankan pengguna |
| `verifikasi-schema/hasil_q1-q7.md` | Bukti mentah hasil Q1–Q7 (7 Des 2026) |
| `verifikasi-schema/hasil-sql-q8-q14.md` | Bukti mentah hasil Q8–Q14 (7 Des 2026) |
| `verifikasi-schema/hasil-sql-q15.md` | Bukti mentah hasil Q15 (7 Des 2026) |
| `verifikasi-schema/*.json` | Bukti probe mentah |
| `MESIN-HITUNG.md` | Mesin hitung murni upah/manpower, paritas Excel, divergensi fail-closed |

## 10. Konvensi teknis aplikasi

- Stack: Vite + React + Minimal UI v7, `@mui/material` v7.
- Halaman di bawah `/dashboard` wajib menggunakan `<DashboardContent>` dari
  `src/layouts/dashboard` sebagai pembungkus utama. Lebar default mengikuti
  HIBRO `/dashboard/kepegawaian/list`: isi memenuhi ruang yang tersedia di
  samping sidebar dengan padding responsif bawaan. Jangan menambahkan
  `maxWidth` pada pembungkus halaman atau membungkusnya lagi dengan `Container`.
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
2. Gunakan hasil Q1–Q15 yang sudah tercatat; jangan mengarang fakta data baru.
3. Lanjutkan dari item pertama yang belum selesai di §7, bukan dari awal.
4. Jangan menyentuh `D:\hibro` dan `D:\okr_hsibs`.
