# DDL schema `hris` — HRIS HSIBoardingSchool

Migrasi bertahap untuk schema `hris` di proyek Supabase HIBRO (keputusan D1, D2).
Semua tabel, view, fungsi, index, constraint, dan tipe berawalan `hris_`.

**Status: draf skema, belum diterapkan di Supabase.** ID HIBRO disimpan sebagai
referensi tanpa foreign key lintas skema agar migrasi tidak memasang trigger
pada tabel HIBRO. RPC nantinya memvalidasi master saat input dibuat; ID dan
snapshot tetap tersimpan saat master HIBRO berubah.

## Urutan menjalankan

| Berkas | Isi | Prasyarat |
|---|---|---|
| `00_preflight.sql` | Pemeriksaan read-only tabel/kolom/tipe HIBRO | — |
| `01_schema_helpers.sql` | Schema `hris`, enum, mandat akses, helper izin | Preflight lolos |
| `02_policy_job_grade.sql` | Kebijakan berversi, evaluasi jabatan, rentang grade | 01 |
| `03_wage.sql` | Rekomendasi upah + penetapan resmi + larangan periode tumpang tindih | 02 |
| `04_manpower.sql` | Skenario, populasi, aturan, beban kerja, shift, kapasitas, alokasi | 02 |
| `05_results_budget.sql` | Hasil kebutuhan/gap + anggaran per baris | 04 |
| `06_audit_rls.sql` | Audit internal dan pencabutan akses langsung ke schema | 01–05 |
| `07_seed_contoh.sql` | Dua kebijakan contoh berstatus draft | 06; opsional, untuk pengembangan |
| `08_wage_rpc.sql` | RPC akses, master pegawai, rekomendasi, pengajuan, dan penetapan upah pokok | 06 |
| `09_teacher_workload_rpc.sql` | Tabel dan RPC jam mengajar efektif bulanan; RPC daftar dan pembuatan skenario | 08 |
| `10_manpower_projection_rpc.sql` | RPC parameter proyeksi, kapasitas/alokasi FTE guru, penyimpanan dan pembacaan hasil gap | 09 |
| `11_staffing_workflow.sql` | Pemetaan pegawai, usulan lintas pengguna, kandidat, alokasi harian | 01–06 dan helper sesi dari 08 |
| `12_staffing_access_settings.sql` | Pengaturan mandat Perencanaan Pegawai lewat UI | 01–06 dan helper sesi dari 08 |
| `13_staffing_access_employees.sql` | Pemilihan akun login dari daftar pegawai HIBRO | 12 |
| `14_staffing_academic_year.sql` | Pembaruan dua RPC perencanaan untuk Tahun Ajaran Juli–Juni | 11 |
| `15_staffing_allocation_changes.sql` | Koreksi dan penghapusan alokasi harian dengan pemeriksaan izin, versi, dan audit | 14 |
| `16_staffing_lembaga_scope.sql` | Jabatan lembaga (cabang NULL) menjadi satu baris seluruh lembaga; usulan lingkup lembaga | 15 |
| `17_staffing_parameters.sql` | Penyimpanan parameter kebutuhan per jabatan dan tahun ajaran | 16 |
| `18_staffing_pattern_allocations.sql` | Alokasi berpola dan penolakan duplikasi pada Tambah alokasi | 16 |
| `19_staffing_bulk_delete_allocations.sql` | Hapus alokasi terpilih per bulan dengan pemeriksaan mandat dan revisi | 16 |
| `20_staffing_cross_month_allocations.sql` | Alokasi berpola/ubah/hapus lintas bulan dan salin alokasi bulan sebelumnya dalam satu tahun ajaran | 18 dan 19 |
| `21_staffing_allocation_services.sql` | Cakupan tugas per alokasi (cabang yang dilayani tanpa penempatan), terpisah dari lokasi dan jam kerja | 20 |
| `22_staffing_delete_draft_proposal.sql` | Hapus usulan berstatus draft beserta kandidatnya (mandat `manpower.manage`) | 11 and 08 |
| `23_ssu_workspace.sql` | Sumber baca Struktur & Skala Upah dengan pemeriksaan mandat per cabang | 01–06, 08 |
| `24_ssu_persistence.sql` | Revisi simulasi SSU dan skenario bersama | 01–06, 08, disarankan setelah 23 |
| `25_ssu_access_settings.sql` | Kelola mandat SSU melalui Pengaturan Mandat | 12 dan 13, gunakan bersama 24 |
| `26_wage_nominal_access.sql` | Lihat nominal gaji per cabang atau semua cabang | 25, gunakan bersama 23 |
| `27_wage_draft_access.sql` | Mandat input dan revisi usulan gaji pokok | 26 dan RPC 08 |
| `28_ssu_salary_drafts.sql` | Draf dan pengajuan gaji pokok dari Data Pegawai SSU | Setelah 27, memakai RPC 08 dan master 23 |
| `29_ssu_wage_decisions.sql` | Mandat penetapan Direktur dan antrean persetujuan gaji | Setelah 28, memakai RPC 08 |
| `30_ssu_employee_regions.sql` | Wilayah acuan per pegawai untuk SSU | Setelah 29 |
| `31_staffing_access_bulk.sql` | Simpan tambah/cabut mandat sekaligus dari matriks Pengaturan Mandat | 12, 13, 25, dan 29 |

### Struktur & Skala Upah

RPC `hris_ssu_workspace()` membaca pegawai aktif dan jabatan HIBRO. Mandat
manpower hanya membuka master. Tanggal masuk dan jenjang memerlukan
`wage.draft` atau `wage.nominal.read`. Hanya `wage.nominal.read` membuka
penetapan berstatus approved pada cabang terkait. Browser menghitung pegawai
unik dan memilih satu penetapan per komponen pada tanggal acuan.

Jika RPC 23 belum terpasang (PGRST202), aplikasi memakai RPC 08 dan
`hris_staffing_workspace` sesuai mandat. Jenjang pendidikan dan tunjangan
tetap belum tersedia melalui jalur ini. Kesalahan otorisasi tidak memicu
jalur alternatif.

Jalankan 24 setelah 23 untuk mengaktifkan penyimpanan. Migrasi ini dapat
dijalankan ulang dan tidak memberikan mandat otomatis. Selain akses master
di atas, gunakan mandat tingkat lembaga (cabang dan bidang NULL) berupa
`policy.read` untuk membaca atau `policy.manage` untuk membaca dan menulis.
Pengelola perlu melihat semua jabatan agar bisa menyimpan. Tanpa konfigurasi
yang dapat dibaca, aplikasi tidak mengisi parameter dari contoh.

`hris_get_ssu_state()` membaca revisi terakhir dan skenario aktif.
`hris_save_ssu_state` memeriksa revisi dan menyimpan satu konfigurasi
lembaga ke `hris_ssu_revisions`. Konfigurasi mencakup parameter, faktor,
rubrik, batas grade, dan level berdasarkan UUID jabatan. Skor dan grade
dihitung ulang dari nilai tersebut. Simpan skenario juga memperbarui
draf simulasi dan menautkan nama ke revisi melalui `hris_ssu_scenarios`.
Arsip mempertahankan riwayat. Kedua tabel diaudit dan tertutup untuk
akses langsung aplikasi. Konflik revisi mengharuskan muat ulang.

Skenario memakai master dan keputusan sesuai hak akses saat dibuka.
Migrasi 30 menyimpan wilayah per pegawai di `hris_ssu_employee_regions`
dan mendukung ambang porsi pokok opsional. Simulasi tidak
menerbitkan kebijakan resmi atau penetapan upah. Uji integrasi lokal
memakai `node tests/hris/ssu-db.mjs` dengan `@electric-sql/pglite`.

### Migrasi 32 — persetujuan kebijakan SSU

Jalankan [32_ssu_policy_approval.sql](32_ssu_policy_approval.sql) setelah 30 dan 31.
Skrip tidak memberikan mandat, mengesahkan skenario, atau mengubah nominal pegawai.

1. Di Pengaturan Mandat, berikan `policy.manage` kepada penyusun dengan akses
   seluruh jabatan dan `policy.decide` kepada Direktur. Keduanya tingkat lembaga.
   `policy.read` dapat melihat kebijakan. `policy.decide` dapat membuka halaman
   keputusan tanpa izin nominal maupun master pegawai.
2. Penyusun melengkapi evaluasi seluruh jabatan dan menyimpan skenario bernama.
   Di **Skenario & data**, pilih **Ajukan ke Direktur**. Pengajuan merujuk
   revisi itu dan menyimpan nama jabatan saat diajukan. Mengubah draf bersama
   tidak mengubah pengajuan. Skenario menunggu dan aktif tidak dapat diarsipkan.
3. Di **Kebijakan aktif & persetujuan**, akun lain dengan `policy.decide`
   memilih **Tinjau** untuk mengesahkan atau mengembalikan dengan alasan.
   Untuk revisi, muat model yang dikembalikan lalu simpan skenario baru.
   Keputusan masuk ke `hris_ssu_policy_requests` dan audit.
4. Pengesahan langsung berlaku pada tanggal keputusan WIB. Versi lembaga
   sebelumnya berstatus `superseded`. Satu versi `wage_structure` lembaga
   di `hris_policy_versions` menjadi acuan. Tanggal simulasi tetap milik draf.
   Data pegawai menampilkan target kebijakan per hari ini, sedangkan rekomendasi
   usulan dihitung server per tanggal mulai yang diminta.
5. Setelah migrasi 32, rekomendasi baru memerlukan kebijakan SSU aktif dan
   wilayah pegawai. Sebelum pengesahan pertama, draf gaji tetap bisa disimpan.
   Usulan yang masih menunggu dengan formula lama atau kebijakan terdahulu
   harus dikembalikan untuk dihitung dan diajukan ulang. Gaji yang sudah disahkan
   tetap berlaku. Penetapan terpisah tetap memerlukan `wage.decide` serta
   `wage.nominal.read` pada cabang terkait.

### Migrasi 33 — evaluasi jabatan sekolah dan pesantren

Jalankan [33_ssu_job_rubric.sql](33_ssu_job_rubric.sql) setelah 32. Pemasangan
tidak mengganti rubrik yang sedang dipakai. Buka **Evaluasi jabatan → Tinjau rubrik HSIBS**.
Pengelola dengan `policy.manage` dapat memilih **Mulai draf baru** setelah
menyimpan parameter awal dan menyelesaikan perubahan lokal. Tinjau semua
jabatan dengan cakupan lembaga. Revisi lama tersedia di **Skenario & data**.
Level lama tidak sepadan dengan faktor baru sehingga draf dimulai tanpa nilai.
Pengaturan UMK, pendidikan individu, step dan batas grade dipertahankan.

#### Dasar usulan

Model lama memberi bobot 40% pada ijazah dan tahun pengalaman. Penggunaan
profil pribadi pada kedua faktor dapat mengulang penghargaan yang sudah ada
di tarif pendidikan dan masa kerja. Rubrik baru menilai keahlian minimum
jabatan berdasarkan pekerjaan yang harus dapat dilakukan. Persyaratan
ijazah atau sertifikat tetap diperiksa pada spesifikasi jabatan.

Bobot berikut adalah usulan internal. Keahlian memperoleh 20% agar jalur
spesialis tetap bernilai tanpa bawahan. Keputusan, hasil dan perlindungan
masing-masing 15% membedakan siapa yang memilih tindakan, siapa yang
bertanggung jawab atas hasil dan siapa yang wajib mengendalikan risiko.
Komunikasi, koordinasi dan upaya masing-masing 10% mengakui pembinaan,
layanan pendukung dan kerja fisik. Kondisi mendapat 5% agar jadwal malam
saja tidak mendominasi grade. Periksa terpisah kompensasi tugas tambahan.

#### Cara menilai dan menguji konsistensi

1. Gunakan uraian jabatan, kewenangan tertulis, SOP penanganan insiden,
   jadwal rutin dan contoh hasil kerja tanpa identitas santri. Tugas sesekali,
   senioritas, prestasi pribadi dan jumlah hafalan pemegang jabatan tidak
   otomatis menaikkan nilai. Keahlian tahfiz dapat dinilai jika tugas memang
   mensyaratkan kemampuan menyimak, mengoreksi dan mengajarkan bacaan.
2. Bandingkan peran pada faktor yang sama. Mengawasi satu kelompok asrama
   serta melakukan respons awal sesuai SOP mendukung level 3 perlindungan.
   Mengatur rujukan dan tindak lanjut lintas layanan dengan mandat formal
   mendukung level 4. Jadwal malam saja masuk ke kondisi kerja. Jangan
   menyimpulkan jam kerja dari penugasan musyrif di HIBRO.
3. Guru dapat bertanggung jawab atas hasil satu kelas tanpa mengelola tim.
   TU dapat mengendalikan akses data sensitif tanpa mengajar. Petugas pangan
   dapat memegang kendali keamanan makanan. Periksa kewenangan nyata setiap
   peran. Semua petugas tetap berkewajiban menjaga keselamatan pada setiap level.
4. Pilih satu level per faktor. Gunakan tuntutan dominan untuk upaya fisik,
   mental atau emosional. Bila bukti belum cukup, tunda penyimpanan nilai.
   Skor adalah jumlah hasil kali level dan bobot, dengan rentang 100–500.
   Semua level 3 menghasilkan 300 poin. Dengan batas awal, 300 termasuk G4
   dan 305 masuk G5. Tinjau ulang bukti bila perubahan satu level dapat
   menggeser grade. Jangan mengubah level demi mengejar nominal tertentu.
5. Sebelum pengajuan, minta dua penilai menilai secara terpisah jabatan
   pembanding dari pengajaran, asrama, TU, layanan operasional dan pimpinan.
   Bahas perbedaan dengan bukti. Periksa distribusi grade serta anggaran.
   Simpan skenario bernama dan ajukan ke Direktur melalui alur migrasi 32.

#### Rubrik usulan v1

**1. Keahlian jabatan · 20%**

1. Menjalankan langkah dasar setelah pengarahan dan demonstrasi.
2. Menguasai prosedur dan alat kerja satu layanan, termasuk pemeriksaan hasil rutin.
3. Menerapkan keahlian bidang secara mandiri, misalnya pedagogi, tajwid, pembinaan asrama, akuntansi atau perawatan teknis.
4. Menangani kasus spesialis dan menjadi rujukan teknis bagi praktisi lain dalam satu bidang.
5. Mengintegrasikan beberapa disiplin untuk merancang dan menguji standar keahlian lintas unit.

**2. Analisis dan keputusan · 15%**

1. Mengikuti instruksi rinci dan melaporkan setiap penyimpangan.
2. Memilih prosedur baku untuk variasi kasus yang sudah dikenal.
3. Menelaah beberapa sumber data dan menyesuaikan metode dalam batas kewenangan sendiri.
4. Memutuskan penanganan kasus baru lintas fungsi saat bukti terbatas atau kebutuhan bertentangan.
5. Menetapkan arah lembaga dalam ketidakpastian tinggi dengan konsekuensi jangka panjang yang sulit dibalik.

**3. Tanggung jawab hasil · 15%**

1. Bertanggung jawab atas satu tugas yang diperiksa sebelum digunakan.
2. Menjamin ketepatan satu keluaran layanan sampai diterima pengguna.
3. Menanggung hasil satu siklus layanan, seperti kemajuan satu kelas, pembinaan kelompok asrama atau penutupan buku unit.
4. Menjamin mutu beberapa kelompok atau proses dalam satu unit dan bertanggung jawab atas perbaikannya.
5. Bertanggung jawab akhir atas hasil pendidikan, pengasuhan atau keberlanjutan layanan lintas unit di tingkat lembaga.

**4. Perlindungan dan keselamatan · 15%**

1. Mematuhi batas interaksi, mengenali bahaya dan segera melapor sesuai prosedur.
2. Melakukan kontrol pencegahan rutin, seperti verifikasi akses, higiene pangan atau pengamanan data santri.
3. Bertanggung jawab langsung atas keselamatan kelompok atau area, melakukan respons awal dan serah terima sesuai prosedur.
4. Mengoordinasikan perlindungan, rujukan dan tindak lanjut insiden lintas petugas atau layanan berdasarkan mandat formal.
5. Memegang tanggung jawab akhir atas sistem perlindungan lembaga, pengendalian risiko dan evaluasi insiden serius.

**5. Komunikasi dan pembinaan · 10%**

1. Bertukar informasi faktual dengan rekan melalui format yang jelas.
2. Menjelaskan prosedur kepada pengguna dan memastikan informasi dipahami.
3. Menyesuaikan komunikasi untuk mengajar, membina adab, melatih keterampilan atau mendampingi perubahan perilaku.
4. Memediasi konflik sensitif atau menyepakati rencana pendampingan dengan santri, wali dan pihak terkait.
5. Merundingkan komitmen lintas lembaga dalam persoalan sensitif dengan kepentingan yang saling bertentangan.

**6. Koordinasi dan sumber daya · 10%**

1. Mengatur pekerjaan sendiri dan menjaga alat yang digunakan.
2. Mengatur serah terima tugas, persediaan atau jadwal bersama sesuai ketentuan.
3. Membagi tugas tim atau mengendalikan penggunaan sumber daya satu program dan memeriksa realisasinya.
4. Menentukan prioritas personel, sarana atau anggaran beberapa program dalam satu unit.
5. Menentukan alokasi sumber daya lintas unit dan mempertanggungjawabkan penggunaannya di tingkat lembaga.

**7. Upaya fisik, mental atau emosional · 10%**

1. Tugas ringan dengan kesempatan sering untuk menjeda dan memulihkan perhatian.
2. Memerlukan konsentrasi atau tenaga berulang dalam sesi pendek dengan jeda teratur.
3. Memerlukan fokus, tenaga fisik atau pengendalian emosi berkelanjutan selama beberapa sesi kerja setiap hari.
4. Menuntut upaya intensif hampir sepanjang tugas dengan sedikit kesempatan pemulihan, seperti pengawasan aktif atau kerja fisik berat.
5. Secara rutin menuntut kewaspadaan atau upaya sangat tinggi tanpa jeda yang dapat dipilih sendiri sampai ada petugas pengganti.

**8. Kondisi dan waktu kerja · 5%**

1. Lingkungan terkendali dan jadwal siang yang dapat diprediksi.
2. Sesekali bekerja di luar ruang, di tempat bising atau di luar jadwal siang sebagai bagian tetap jabatan.
3. Secara terjadwal menghadapi panas, kebisingan, paparan bahan kerja atau pergiliran pagi dan sore.
4. Rutin bertugas malam atau menghadapi paparan lingkungan berat yang memerlukan perlindungan khusus.
5. Pola kerja inti menggabungkan gangguan waktu istirahat berulang dan paparan lingkungan berat meski pengendalian telah diterapkan.

Rujukan metode meliputi [Permenaker 1/2017](https://jdih.kemnaker.go.id/peraturan/detail/1442/peraturan-menteri-ketenagakerjaan-nomor-1-tahun-2017),
[panduan evaluasi jabatan ILO](https://www.ilo.org/sites/default/files/2026-03/9789220430064_INDESIGN_WEB_ENG%20040326.pdf#page=33)
dan [Juknis Perlindungan Santri Kemenag](https://cms2025.kemenag.go.id/storage/files/JUKNIS%20PERLINDUNGAN%20SANTRI.pdf).
Konteks proyek dapat ditelusuri di [pemetaan HIBRO](../../docs/analisis-excel/PEMETAAN-AWAL-HIBRO.md).

### Migrasi 38 · Pengecualian Direktur untuk kebijakan SSU

Pasang [38_ssu_director_exception.sql](38_ssu_director_exception.sql) sekali
setelah 36. Jika versi awal 38 sudah dipasang dan halaman masih meminta
pembaruan, jalankan ulang 38 terbaru. Migrasi ini kompatibel dengan 37 dan
mempertahankan mandat serta keputusan yang ada. Tidak perlu mengisi UID
atau menjalankan SQL untuk setiap aktivasi atau pencabutan.

1. Pemegang `access.manage` tingkat lembaga membuka **Pengaturan Mandat** dan
   memilih akun Direktur. Centang **Kelola Struktur & Skala Upah** (`policy.manage`)
   dan **Pengesahan kebijakan SSU Direktur** (`policy.decide`) jika belum aktif.
2. Centang **Pengecualian Direktur — sahkan usulan kebijakan SSU sendiri**
   (`policy.self_approve`). Klik **Simpan perubahan**, periksa akun penerima dan
   konfirmasi. Ketiganya dapat disimpan sekaligus. Hanya satu akun dapat
   memegang pengecualian ini. Pengelola mandat dapat menunjuk akunnya sendiri.
   Batasi `access.manage` pada pengelola yang dipercaya untuk kewenangan ini.
   RPC `hris_save_ssu_director_access` memeriksa sesi, mandat pengelola, akun
   pegawai aktif dan kedua mandat dasar. Pemberian dan pencabutan tercatat
   dalam audit bersama identitas pengelola.
3. Klik **Muat ulang** di **Kebijakan aktif & persetujuan**. Di **Menunggu Direktur**
   pilih **Tinjau** pada **Usulan Anda**, periksa isinya, isi alasan, lalu pilih
   **Sahkan usulan sendiri** dan konfirmasi. Pengajuan yang sudah menunggu dapat
   digunakan selama bukti konsultasi, jadwal tinjauan, jabatan dan versi masih valid.
   Keputusan langsung berlaku untuk seluruh lembaga. Riwayat menampilkan penanda
   pengecualian. Alasan tersedia untuk pengelola dan pemutus kebijakan. Audit
   mencatat pengaju, pemutus, waktu, alasan, dan ID mandat khusus.
4. Untuk mencabut, hapus centang pengecualian lalu simpan. Mencabut salah satu
   mandat dasar juga mencabut pengecualian. Keputusan terdahulu tetap tercatat.
   Sebelum menunjuk Direktur baru, simpan pencabutan pada akun sebelumnya.

Pengecualian hanya untuk mengesahkan kebijakan SSU. Pengaju tetap tidak dapat
mengembalikan usulan sendiri. Aturan konflik kepentingan gaji individu tetap berlaku.

### Migrasi 37 · Satu input UMK

Jalankan [37_ssu_parameter_minimums.sql](37_ssu_parameter_minimums.sql)
setelah 36. Tidak ada perubahan pada nilai yang sudah tersimpan.
Gunakan **Parameter → Edit parameter** atau **Isi parameter awal**.
Tahun mengikuti tanggal acuan. Isi nominal satu kali. Centang hanya wilayah
yang akan ditetapkan atau dikoreksi dan isi nomor SK serta cakupan sektornya.
Angka resmi disimpan hingga dua desimal. Untuk simulasi, nominal dibulatkan
ke atas ke rupiah penuh. Klik **Simpan ke HRIS** dan periksa ringkasan konfirmasi.
RPC `hris_save_ssu_parameters` menyimpan draf dan semua wilayah pilihan dalam
satu transaksi. Jika revisi draf atau salah satu acuan berubah, muat ulang
sebelum mencoba kembali. Wilayah lain dan riwayat lama tetap tersimpan.
Tanpa centang, penyimpanan draf dan skenario tidak mengubah UMK resmi.
Jika acuan draf berbeda, **Pakai UMK resmi** menyalin nilai resmi ke draf.

### Migrasi 36 · Pengamanan penetapan dan peninjauan

Pasang [36_ssu_governance.sql](36_ssu_governance.sql) sesudah 35 dan rilis klien
yang sesuai. Skrip dapat dijalankan ulang. RPC lama `hris_ssu_salary` ditutup
bagi klien. Gunakan `hris_ssu_salary_checked`. Pemeriksaan instalasi mengikuti
daftar fungsi, tabel dan trigger baru. Instalasi tidak mengisi nilai kebijakan,
mengubah nominal lama atau menetapkan mandat.

1. Di Parameter, pemegang `policy.manage` mencatat minimum resmi tiap wilayah
   dan tahun beserta nomor keputusan dan cakupan sektor yang sudah diperiksa.
   Sistem mendukung satu acuan bulanan yang berlaku untuk HSIBS per wilayah
   dan tahun. Jangan gunakan untuk populasi dengan beberapa batas sektoral
   berbeda di wilayah dan tahun yang sama, pengecualian individual atau upah
   per jam. Koreksi menambah versi. Acuan simulasi G1 tetap terpisah.
2. Saat mengajukan skenario, catat konsultasi, rujukan berita acara dan tanggal
   tinjauan berikutnya. Dokumen asli tetap di arsip lembaga. Pengaju dan pemutus
   harus berbeda. Kembalikan usulan lama yang belum memuat bukti untuk
   dilengkapi dan diajukan kembali. Kebijakan aktif lama tetap berlaku.
3. Di Kebijakan aktif, gunakan Jadwalkan untuk versi lama atau Catat tinjauan
   untuk mencatat hasil dan jadwal selanjutnya. Perubahan dicatat di audit
   HRIS. Pengingat di Ringkasan dan Kebijakan aktif menggunakan tanggal WIB
   saat halaman dibuka, tanpa pengiriman pesan eksternal.
4. Cetak lampiran dari versi aktif. Cetak Surat pribadi dari Data pegawai
   sesuai `wage.nominal.read` cabang. Periksa dokumen, nomor, tanda tangan,
   pelampiran dan bukti penerimaan di luar aplikasi. Fitur tidak membagikan
   berkas secara otomatis.
5. Saat mengusulkan pokok, gunakan tunjangan tetap yang berlaku pada tanggal
   usulan. Jika sudah ada penetapan HRIS, nominal harus cocok. Bila belum ada,
   nyatakan jumlah berdasarkan bukti, termasuk nol eksplisit bila memang tidak
   ada. Nilai verifikasi tidak membuat penetapan tunjangan. Pemutus memeriksa
   bukti. Jumlah pokok dan tunjangan tetap harus mencapai minimum dan porsi
   pokok setidaknya 75%. Tunjangan tidak tetap tidak dihitung. Server mengecek
   kembali saat pengesahan. Bila versi acuan berubah, kembalikan dan ajukan ulang.
   Periksa kembali keputusan yang berlanjut ke tahun berikutnya saat tarif berubah.

Uji lokal dengan `node tests/hris/ssu-db.mjs` dan
`node tests/hris/ssu-governance-browser.mjs` (Chrome headless, lokasi dapat
diatur melalui `CHROME_BIN`). Jangan gunakan profil atau data pegawai produksi.

### Verifikasi teknis SSU

Halaman audit sudah dihapus. Dari sesi HRIS terverifikasi dengan mandat yang
sesuai, panggil `hrisRpc('hris_ssu_system_checks')` untuk memeriksa izin fungsi
SSU, RLS dan akses tabel, trigger audit serta pengaman keputusan.
Pastikan `api`, `rls`, `audit` dan `guard` semuanya bernilai `true`.
Pemeriksaan ini tidak membaca daftar pegawai, tidak menjalankan transaksi uji
dan tidak bergantung pada kelengkapan data internal.

Pasang [34_ssu_readiness.sql](34_ssu_readiness.sql) setelah 32 sebelum merilis
halaman persetujuan baru. Tanpa penanda konflik dari server, tombol keputusan
dinonaktifkan. Migrasi 34 menolak penetapan maupun pengembalian oleh pengusul
atau penerima gaji, menolak usulan gaji pokok kedua yang masih menunggu keputusan
lintas cabang, dan memeriksa alasan kosong. Diperlukan akun pemutus lain dengan
`wage.decide` dan `wage.nominal.read` sesuai cakupan bila ada konflik.
Uji lokal dengan `node tests/hris/ssu-db.mjs` menggunakan basis data sementara.

Jika pemeriksaan izin fungsi dan tabel gagal meski RLS sudah aktif, cek
hak akses langsung dari migrasi lama. [35_ssu_access.sql](35_ssu_access.sql)
memulihkan pembatasan akses SSU dari migrasi 06 dan 08 setelah migrasi 34.
Skrip mencabut hak langsung pada tujuh tabel HRIS dan membatasi eksekusi
fungsi upah lama. Mandat pengguna tetap sama. Setelah pemasangan, ulangi
pemeriksaan keempat kontrol.

Untuk pemeriksaan data internal secara terpisah, RPC `hris_ssu_readiness()`
membaca satu snapshot sesuai mandat. Halaman SSU tidak lagi memanggilnya.

- Mandat master atau upah diperlukan untuk melihat daftar sesuai cakupan.
  Pemeriksaan pegawai tanpa cabang memerlukan mandat lembaga yang membuka
  master. Hasilnya hanya jumlah. Pegawai lintas cabang dihitung sekali.
- Mandat kebijakan diperlukan untuk membaca draf dan kebijakan aktif. Draf
  yang belum selesai tidak membatalkan kebijakan yang sudah disahkan.
- Pemeriksaan nominal mengikuti `wage.nominal.read`. Rekonsiliasi gaji
  seluruh lembaga memerlukan mandat nominal lembaga. Pemeriksaan kombinasi
  mandat hanya tersedia bagi pemegang `access.manage`.
- Tunjangan yang tidak tersedia tidak dianggap nol. Target dan plafon
  kebijakan dihitung hanya jika ada kebijakan aktif. Periksa manfaat,
  perjanjian kerja, upah wilayah, kemampuan anggaran, pengujian pengguna
  dan pemulihan cadangan secara terpisah. Lolos cek otomatis tidak
  mengesahkan kebijakan.

### Mengisi konfigurasi pertama SSU 2026

1. Setelah migrasi 30, jalankan [SQL isian awal](manual/isi_awal_ssu_2026.sql)
   sekali di SQL Editor Supabase proyek HRIS. Skrip memasang fungsi baca.
   Menjalankannya kembali tidak mengubah revisi atau gaji.
2. Di aplikasi yang sudah diperbarui, masuk dengan mandat lembaga
   `policy.manage` dan akses semua jabatan. Buka **Struktur & Skala Upah**
   → **Isi parameter awal**. Formulir otomatis mengambil draf dari HRIS.
   Jika gagal, periksa pesan di formulir lalu coba lagi atau isi manual.
3. Tinjau isian berikut. Buka **Rubrik level 1–5** untuk memeriksa setiap
   faktor. Nilai jabatan tetap kosong sampai dinilai oleh pengelola.
4. Klik **Simpan ke HRIS**, muat ulang dan periksa parameter. Setelah revisi
   pertama gunakan **Edit parameter**. Fungsi isian awal menolak pemakaian ulang.

| Kolom | Isian |
|---|---|
| Tanggal acuan | 18/12/2026 |
| Plafon bulanan dan kenaikan plafon | Rp0 (tanpa plafon), 0% per tahun |
| Ambang porsi pokok | 75% dari pokok ditambah tunjangan tetap, bila berlaku |
| Kab. Purworejo | Rp2.401.962, dibulatkan ke atas dari Rp2.401.961,91 |
| Kab. Sukabumi | Rp3.831.926 |
| Kab. Bekasi | Rp5.938.885 |
| Kota Bekasi | Rp5.999.443 |
| Jarak antar-grade dan lebar rentang | 12% dan 40% |
| Kenaikan per step dan pembulatan | 1% dan Rp1 |
| Jumlah step dan tahun per step | 31 posisi dari tahun 0 sampai 30, 1 tahun per step |
| Kenaikan acuan | 4% per tahun untuk proyeksi saja. Perbarui UMK saat ganti tahun |
| Tambahan pendidikan | ≤ SMA/SMK 0%, D3 2%, S1/D4 4%, S2 6%, S3 8% |
| Batas atas 8 grade | 150, 200, 250, 300, 350, 400, 450, 500 |
| Bobot faktor | Pendidikan 20%, pengalaman 20%, tanggung jawab 25%, kompleksitas 20%, kondisi kerja 15% |

UMK bersumber dari [Kepgub Jateng](https://jdih.jatengprov.go.id/inventarisasi-hukum/download/kepgub_100-3-3-1-505_th_2025#page=5)
dan [Kepgub Jabar](https://jdih.jabarprov.go.id/page/eksekusi_download/32/2025kg00320862.pdf#page=3).
Periksa cakupan upah sektoral sesuai kegiatan dan lokasi kerja.
Per 18 Desember 2026, periksa porsi pokok sesuai [UU 27/2026 Pasal 150](https://jdih.kemnaker.go.id/peraturan/baca_digital/3126)
dan [PP 36/2021 Pasal 7](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724).
Ambang simulasi dapat dikosongkan. Pemeriksaan di aplikasi belum menjamin
kesesuaian nominal akhir dengan seluruh ketentuan upah minimum dan komponen upah.
Angka struktur dan proyeksi mengikuti rancangan internal SSU 30 tahun.
Tinjau kemampuan lembaga, produktivitas, golongan, jabatan, masa kerja,
pendidikan dan kompetensi sesuai [UU 27/2026 Pasal 146 dan 148](https://jdih.kemnaker.go.id/peraturan/baca_digital/3126).
Pertimbangkan saran perwakilan pekerja atau serikat pekerja dan lampirkan SSU dalam
Peraturan Perusahaan atau Perjanjian Kerja Bersama. Periksa pemberitahuan perorangan
sesuai [PP 49/2025 Pasal 21](https://jdih.kemnaker.go.id/peraturan/baca_digital/2802).
Pasal 310 UU 27/2026 mempertahankan aturan pelaksanaan sebelumnya sepanjang tidak
bertentangan dengan UU tersebut.

### Perencanaan & Pemetaan Pegawai

`/dashboard/perencanaan-pegawai` memuat master HIBRO baca saja melalui
`hris_staffing_workspace` — otomatis saat halaman dibuka dan saat tahun ajaran
diganti, tanpa tombol pemuatan. Bila pemuatan gagal, halaman mencoba lagi
otomatis saat jaringan atau tab kembali aktif, dan menyegarkan data basi
saat tab kembali aktif. Tidak diperlukan perubahan pada tabel HIBRO.

Jika `11_staffing_workflow.sql` sudah terpasang, jalankan migrasi yang belum
terpasang secara berurutan: [`14_staffing_academic_year.sql`](14_staffing_academic_year.sql),
lalu [`15_staffing_allocation_changes.sql`](15_staffing_allocation_changes.sql),
lalu [`16_staffing_lembaga_scope.sql`](16_staffing_lembaga_scope.sql) dan
[`17_staffing_parameters.sql`](17_staffing_parameters.sql).
Migrasi `15` menambahkan revisi ke alokasi lama dan RPC koreksi/penghapusan;
migrasi `16` mengubah kolom usulan menjadi boleh NULL dan mengganti dua RPC
perencanaan. Keduanya tidak menghapus data saat pemasangan.

Jika migrasi `16` sudah terpasang, jalankan `17` untuk mengaktifkan **Simpan
parameter**. Skrip 17 aman dijalankan ulang: tabel dibuat bila belum ada dan
fungsi ditimpa dengan definisi terbaru, tanpa mengubah data parameter yang
sudah tersimpan. Perubahan tercatat di audit dan memakai mandat `manpower.manage`
sesuai cakupan jabatan. Untuk jabatan yang belum punya parameter tersimpan,
aplikasi tetap memakai parameter dari usulan terakhir yang disetujui, jika ada.

Pasang [`18_staffing_pattern_allocations.sql`](18_staffing_pattern_allocations.sql)
untuk mengaktifkan **Isi berpola**. Pola satu bulan memakai RPC
`hris_staffing_bulk_allocation` (satu pegawai, cabang, jabatan, dan bulan; maks.
31 tanggal). Tanggal yang sudah berisi alokasi pada cakupan yang sama atau
berkonflik dengan kapasitas harian dilewati dan ditampilkan setelah simpan.
Alokasi lama diubah lewat **Ubah**, yang memeriksa revisi sebelum menyimpan.

Pasang [`20_staffing_cross_month_allocations.sql`](20_staffing_cross_month_allocations.sql)
(aman dijalankan ulang) untuk mengaktifkan pengisian alokasi lintas bulan,
**Isi berpola lintas bulan**, dan **Salin bulan sebelumnya**:
- `hris_staffing_bulk_allocation_range` menerima 1–366 tanggal dalam satu tahun
  ajaran (Juli–Juni) untuk satu pegawai/cabang/jabatan; cakupan bulan di form
  bisa sampai akhir tahun ajaran atau seluruh tahun ajaran. Tanggal yang sudah
  tercatat atau berkonflik kapasitas harian dilewati dan dilaporkan per bulan.
  Pengisian satu bulan tetap memakai RPC lama.
- `hris_staffing_apply_allocation_range` dipakai form **Ubah alokasi harian**
  saat satu nilai diterapkan ke beberapa bulan: baris yang diedit diubah dengan
  cek revisi, sedangkan bulan lain hanya dibuatkan alokasi baru bila belum ada
  (baris lama tidak ditimpa). Tanggal yang sudah tercatat atau berkonflik
  kapasitas dilewati dan dilaporkan.
- `hris_staffing_bulk_delete_allocation_range` menghapus alokasi terpilih
  lintas bulan untuk satu pegawai/jabatan/cabang dalam tahun ajaran. Dipakai
  dialog **Bulan bertugas** (tombol kalender pada baris alokasi harian) yang
  menampilkan seluruh bulan alokasi pegawai tersebut dan menghapus bulan-bulan
  yang dicentang sekaligus. Revisi basi, baris di luar izin/cakupan, atau baris
  di luar tahun ajaran dilewati dan dilaporkan.
- `hris_staffing_copy_month_allocations` menyalin alokasi jabatan/cabang dari
  bulan sebelumnya ke bulan berikutnya dalam tahun ajaran yang sama dengan
  angka tanggal yang sama. Tanggal tujuan yang tidak ada di bulan tujuan, sudah
  tercatat, berkonflik kapasitas, atau di luar mandat dilewati.
- Keempatnya memakai mandat `manpower.manage`, isolasi `read committed`, dan
  urutan advisory lock yang sama dengan RPC Ubah/Isi berpola.

Form **Tambah alokasi harian** dan **Ubah alokasi harian** memiliki pilihan
**Bulan tujuan** berisi 12 bulan tahun ajaran (Juli–Juni). Satu tanggal acuan
(hari ke-N) diterapkan ke setiap bulan terpilih; bulan yang tidak memiliki
tanggal tersebut dilewati. Mode Tambah membuat alokasi di semua bulan terpilih,
sedangkan mode Ubah mengubah baris yang diedit lalu membuat alokasi baru di
bulan lain yang belum punya baris.

Pasang [`21_staffing_allocation_services.sql`](21_staffing_allocation_services.sql)
untuk mengaktifkan **Cabang lain yang dilayani** pada form alokasi. Satu baris
alokasi tetap memiliki satu **Lokasi kerja** dan satu isian jam. Daftar cabang
opsional mengikuti **Isi berpola**, **Bulan tujuan**, dan **Salin bulan
sebelumnya**. Alokasi lama tidak memerlukan pengisian ulang.

Cabang layanan hanya terlihat oleh akun yang berhak membaca lokasi kerja dan
cabang tujuannya. Penyimpanan memerlukan mandat kelola lokasi kerja dan akses
ke tujuan yang dipilih. Cakupan layanan tidak menambah headcount, jam
teralokasi, atau cakupan kehadiran di cabang penerima.

Pasang [`22_staffing_delete_draft_proposal.sql`](22_staffing_delete_draft_proposal.sql)
untuk mengaktifkan tombol **Hapus** pada usulan berstatus draft di tab Usulan.
Pemegang mandat `manpower.manage` pada cakupan cabang usulan dapat menghapus
usulan draft beserta kandidat di dalamnya; usulan yang sudah diajukan, ditinjau,
disetujui, atau dikembalikan tidak dapat dihapus. Penghapusan tercatat di audit
untuk usulan dan tiap kandidat.

Form **Ubah parameter kebutuhan** memiliki tab **Semua bulan** untuk mengisi
proyeksi santri, hari efektif, dan tanggal layanan seluruh bulan tahun ajaran
sekaligus (tanpa migrasi baru; disimpan lewat RPC 17 yang sama). Tanggal layanan
dapat dibentuk dari pola hari sepekan atau tanggal tetap lalu ditinjau per
bulan; validasi akhir bulan berjalan per bulan dan penyimpanan ditolak bila ada
bulan yang tidak valid. Tab **Bulan terpilih** tetap tersedia dengan perilaku
lama.

#### Jabatan lintas cabang (master tanpa cabang)

Jabatan HIBRO tanpa cabang (`jabatan.cabang_id NULL`, mis. Direktur Pendidikan)
tidak diduplikasi per cabang. Di matriks dan tabel kebutuhan, formasi jabatan
itu muncul **dua sisi**: pada cabang lokasi kerja pegawai maupun cabang dalam
cakupan tugasnya (dilayani tanpa penempatan). Nama jabatan pada rincian
matriks dapat diklik untuk membuka dialog rincian jabatan — chip lokasi
kerja/cakupan tugas, jam teralokasi bulan berjalan, rata-rata jam/hari
tercatat, dan tabel alokasi harian ada di sana. Baris total tetap menghitung
jabatan sekali; sebelum ada alokasi, jabatan belum menempel
ke cabang mana pun (label "Belum ada lokasi kerja") dan hanya tercatat di
total. Rincian jabatan menampilkan lokasi kerja dan cabang layanan jarak
jauh bulan terpilih.

Alokasi harian jabatan lintas cabang **tetap dicatat per cabang** (fakta
penugasan tanggal itu) dengan syarat pegawai tertaut ke cabang tersebut
melalui `kepegawaian_cabang` di HIBRO. Tautkan pegawai ke setiap cabang
tempat ia bertugas supaya bisa dialokasikan di sana; pengaman kapasitas
harian lintas cabang tetap berlaku, dan pegawai dihitung unik saat
dijumlahkan antarcabang.

Untuk proyek uji, gunakan mandat `manpower.manage` bagi penyusun,
`manpower.review` bagi peninjau, `manpower.approve` bagi penyetuju, dan
`manpower.read` bagi pembaca; semuanya dapat dibatasi per cabang. Penyusun
tidak dapat meninjau atau menyetujui usulannya sendiri. Pencatatan alokasi dan
penautan kandidat juga memerlukan `manpower.manage`. Tombol **Ubah** dan **Hapus**
alokasi di rincian jabatan memakai mandat yang sama, termasuk untuk akun admin
dan superadmin. Penghapusan meminta konfirmasi, mengeluarkan alokasi dari
perhitungan, dan menyimpan data sebelumnya di audit HRIS. Di UI
`/dashboard/perencanaan-pegawai`, kontrol tulis hanya dirender bagi pemegang
mandat terkait (tombol/aksi yang tidak menjadi hak akun disembunyikan, kolom
Tindakan/Aksi kosong tidak ditampilkan); akun tanpa mandat tulis apa pun
mendapat chip **Hanya lihat**. RPC tetap memeriksa mandat di server sebagai
penjaga akhir.

#### Aktifkan Pengaturan Mandat

Pasang `11` untuk pemuatan data HIBRO, lalu `12` dan `13` untuk menu **Pengaturan →
Pengaturan Mandat**. Pastikan `hris` tercantum di *Exposed schemas*. Saat
pemasangan, operator yang berwenang menetapkan akun pengelola melalui SQL
Editor **satu kali**. Ganti `UID_AKUN_PENGELOLA` dengan UID yang telah
diverifikasi di **Authentication → Users**:

```sql
insert into hris.hris_access_grants (user_id, permission, reason)
values ('UID_AKUN_PENGELOLA'::uuid, 'access.manage', 'Pengelola mandat HRIS')
on conflict (user_id, permission, cabang_id, bidang_id) where revoked_at is null
do nothing;
```

Masuk sebagai pengelola, buka **Pengaturan Mandat**. Pilih pegawai lewat
**Pilih pegawai** (tidak seluruh pegawai ditampilkan); daftar izin pegawai
tersebut muncul sebagai daftar centang. Pilih **Cakupan cabang**
(`Semua cabang` atau satu cabang); izin bertanda **Semua cabang**
(`policy.read`, `policy.manage`, `policy.decide`, `policy.self_approve`, `wage.decide`) selalu berlaku untuk semua
cabang dan tidak bergantung pada pilihan cakupan. Centang beberapa izin
sekaligus, lalu klik **Simpan perubahan**. Perubahan yang belum disimpan tetap
ditahan saat cakupan diganti; mengganti akun meminta konfirmasi untuk
membatalkannya. Daftar mandat yang sudah ada ditampilkan sebagai tabel di
bawah form, dengan tombol **Atur** untuk membuka akun tersebut.
Pasang [`31_staffing_access_bulk.sql`](31_staffing_access_bulk.sql) agar seluruh
tambah/cabut diproses sekaligus dalam satu transaksi melalui
`hris_save_staffing_access_bulk`. RPC lama tetap tersedia. Akun tanpa data
pegawai aktif hanya dapat dilihat dan dicabut mandatnya, bukan diberi mandat
baru. Perubahan tercatat di audit HRIS.
`access.manage` membuka pengaturan. Setelah memasang migrasi 25, pilih
**Tambah mandat** untuk memberikan **Kelola Struktur & Skala Upah**
(`policy.manage`) atau **Lihat Struktur & Skala Upah** (`policy.read`).
Keduanya berlaku untuk semua cabang. Tambahkan mandat terpisah agar
izin Perencanaan Pegawai yang sudah ada tetap berlaku. Untuk pengelola SSU,
pastikan akses master mencakup semua cabang, misalnya melalui `manpower.read`
untuk semua cabang.

Setelah migrasi 26, pemegang `access.manage` tingkat lembaga dapat mencentang
**Lihat nominal gaji pegawai** (`wage.nominal.read`) pada daftar izin pegawai.
Pilih cabang secara eksplisit. **Semua cabang** memberikan akses lembaga,
termasuk cabang baru. Gunakan Tambah untuk mempertahankan izin lain.
Edit mengubah mandat yang dipilih. Cabut menonaktifkan satu mandat saja,
jadi periksa juga mandat lain yang mencakup cabang tersebut. RPC memeriksa
akses pada setiap permintaan. Muat ulang halaman SSU untuk memperbarui data
yang sudah dibuka. Mandat ini tidak memberikan hak menyusun atau menetapkan
upah. Migrasi 25 dan 26 tidak mengubah mandat yang ada.

Setelah migrasi 27, centang **Input dan revisi usulan gaji pokok**
(`wage.draft`) pada cakupan yang diinginkan. Pertahankan mandat `wage.nominal.read`
secara terpisah untuk cabang yang sama. Hanya cabang yang dicakup kedua izin
dapat digunakan untuk menghitung dan mengajukan nominal lewat RPC 08.
Migrasi 27 tidak memberi izin otomatis, menambah form input di SSU, atau
membuka pemberian `wage.decide`. Revisi mengacu ke keputusan sebelumnya,
memerlukan kalkulasi resmi dan baru berlaku setelah penetapan Direktur.

#### Form gaji pokok di Data Pegawai SSU

Jalankan 28 setelah 27. Di **Struktur & Skala Upah → Data Pegawai**, buka
**Input gaji** atau **Edit gaji** di kolom Pokok disetujui. Kedua mandat
harus aktif di cabang penugasan yang sama. Untuk pegawai lintas cabang,
pilih cabang penetapan. Form memuat data terbaru lewat `hris_ssu_salary`.

- **Simpan draf** menyimpan nominal, tanggal mulai dan catatan. Satu draf
  bersama per pegawai dan cabang, dengan cek revisi dan audit perubahan.
  Buka kembali form untuk melanjutkan. Draf tidak memengaruhi simulasi
  atau nominal yang sudah disahkan.
- **Periksa rekomendasi** sejak migrasi 32 memakai kebijakan SSU lembaga,
  wilayah pegawai, evaluasi jabatan, rentang grade, pendidikan dan tanggal masuk.
  Jika data belum lengkap, draf tetap bisa disimpan.
- **Ajukan ke Direktur** memeriksa ulang rekomendasi, meminta alasan jika
  nominal berbeda, dan mengirim usulan ke alur persetujuan 08. Tanggal revisi
  harus setelah awal keputusan sebelumnya. Usulan terkunci saat ditinjau.
  Jika dikembalikan, form menampilkan alasan dan nominal untuk diperbaiki.
  Setelah persetujuan, muat ulang SSU dan pilih tanggal acuan yang sesuai.

Form hanya untuk gaji pokok. Akses langsung ke tabel draf ditutup.

#### Riwayat gaji per pegawai

Di **Data Pegawai → Pokok disetujui → Riwayat gaji**, aplikasi memanggil
`hris_get_wage_history` dari migrasi 08 dengan UUID pegawai dan cabang.
Cukup dengan `wage.nominal.read`. Filter Semua cabang menyertakan cabang
lama yang masih dapat dibaca. Filter satu cabang membatasi riwayat ke cabang
tersebut. Status periode mengikuti tanggal acuan SSU. Selisih rupiah dan
persentase hanya dihitung untuk dua periode berurutan tanpa jeda.
Draf, usulan yang belum disahkan dan tunjangan tidak masuk riwayat ini.

#### Persetujuan gaji Direktur

Pasang 29 setelah 28. Pengelola dengan `access.manage` tingkat lembaga
mencentang **Penetapan gaji pokok Direktur** pada baris akun pegawai aktif
yang ditunjuk di **Pengaturan Mandat** dan mengonfirmasi penunjukan tersebut. Mandat `wage.decide`
hanya berlaku di tingkat lembaga. Penunjukan dilakukan oleh pengelola HRIS.
Sistem tidak menentukan Direktur dari nama jabatan atau role HIBRO.
Berikan juga `wage.nominal.read` untuk cabang yang ditinjau melalui mandat
terpisah. Migrasi tidak memberikan izin kepada akun mana pun.

Di **Struktur & Skala Upah → Persetujuan gaji** (`?tab=approval`),
Direktur dapat memfilter usulan menurut cabang dan mencari pegawai atau jabatan.
RPC `hris_ssu_review_queue` hanya memuat usulan gaji pokok berstatus
`proposed` di cabang yang dapat dibaca. **Tinjau** menampilkan nominal lama
untuk revisi, rekomendasi, usulan, selisih, tanggal berlaku dan alasan.
**Setujui dan tetapkan** memakai `hris_approve_wage_decision` yang memeriksa
ulang input resmi. **Kembalikan** memerlukan alasan melalui
`hris_reject_wage_decision`. Pengusul dapat membuka kembali form gaji di
Data Pegawai untuk memperbaiki usulan. Kedua tindakan memeriksa ulang mandat
di server dan dicatat di audit. Keputusan HRIS tidak menjalankan payroll.

Uji integrasi memakai `node tests/hris/ssu-db.mjs` pada database lokal sementara.

Populasi aktif HIBRO hanya menjadi acuan untuk bulan berjalan dalam WIB.
Untuk bulan lain, masukkan proyeksi. Keanggotaan cabang bukan penugasan
efektif: catat jam kontrak efektif, alokasi, dan sumber per tanggal di rincian
jabatan. Alokasi harian lintas cabang/jabatan tidak dapat melampaui jam
kapasitas pegawai pada tanggal itu. Beban kerja membandingkan jam FT/PT
secara terpisah; cakupan rasio/formasi memakai tanggal layanan yang diisi,
atau Basis selisih **Ketersediaan bulanan** (selisih = kebutuhan − pegawai
unik teralokasi bulan itu) untuk jabatan tanpa jadwal dinas per tanggal,
mis. direktur lintas cabang. Versi formula staffing-v2; jalankan ulang
migrasi 17 setelah memperbarui berkasnya agar kunci `coverageBasis` sah.
Alur ini belum mengambil kalender, kontrak efektif, atau shift secara
otomatis dari HIBRO. Horizon perencanaan adalah satu Tahun Ajaran (Juli–Juni).

Sebelum penerapan di Supabase, periksa `00_preflight.sql` dan hasil Q1–Q15 dari
[`VERIFIKASI-SQL.sql`](../../docs/analisis-excel/verifikasi-schema/VERIFIKASI-SQL.sql).
Keduanya berisi query baca. Bagian D preflight harus mengembalikan nol baris:
instalasi hanya untuk schema baru. Jika `hris` sudah ada, hentikan instalasi
dan tinjau isinya. Bagian E menampilkan event trigger global yang perlu diperiksa
karena dapat dijalankan oleh DDL, termasuk DDL pada schema baru.

Jika fondasi `01`–`06` sudah terpasang, tinjau objek yang ada lalu pasang
migrasi modul yang belum ada (`08`, `09`, `10`) sesuai urutan. Migrasi `09`
membuat tabel jam mengajar jika belum ada dan mempertahankan datanya jika
tabel sudah dibuat oleh versi lama migrasi `04`.

Instalasi `01`–`06` hanya membuat objek di `hris`. Skrip tidak berisi `DROP`,
`TRUNCATE`, atau perintah penghapusan baris. Seluruh foreign key menunjuk ke
tabel HRIS, dengan `ON DELETE RESTRICT`. Nama tabel, tipe, fungsi, index,
trigger, dan constraint memakai awalan `hris_`; schema bernama `hris`.

Untuk proyek produksi, jalankan `01`–`06` sebagai **satu transaksi**, supaya
kesalahan atau benturan nama membatalkan seluruh instalasi. Dari root proyek
di PowerShell, siapkan teks SQL untuk satu kali Run di SQL Editor:

```powershell
$files = Get-ChildItem db/hris -Filter '*.sql' | Where-Object Name -Match '^0[1-6]_' | Sort-Object Name
if ($files.Count -ne 6) { throw 'Diperlukan enam berkas DDL (01–06).' }
$body = foreach ($file in $files) {
  (Get-Content -Raw -Encoding UTF8 -LiteralPath $file.FullName) -replace '(?m)^(begin|commit);[ \t]*\r?$', ''
}
("BEGIN;`n" + ($body -join "`n") + "`nCOMMIT;") | Set-Clipboard
```

Perintah PowerShell ini hanya menyalin teks SQL ke clipboard. `07_seed_contoh.sql`
terpisah untuk basis data pengembangan.

Prasyarat server: PostgreSQL 15+ karena memakai `NULLS NOT DISTINCT`.

## Uji integrasi Supabase

Uji pada proyek Supabase non-produksi dengan master HIBRO tiruan. Jalankan
preflight dan migrasi 01-06, lalu 08-10. Fungsi upah dan manpower memerlukan akses baca dari
owner migrasi ke `auth.mfa_factors`; akun dengan faktor terverifikasi harus
memakai sesi `aal2`. Tambahkan `hris` ke *Exposed schemas* pada API Settings
proyek uji agar Supabase JS dapat memanggil `.schema('hris')`.

Jalankan aplikasi dengan Node.js 22+ dan isi `VITE_SUPABASE_URL` serta
`VITE_SUPABASE_ANON_KEY` untuk proyek **uji**. Siapkan akun uji admin dan
Direktur dengan mandat berbeda, serta satu pegawai, jabatan, dan kebijakan
uji cabang. Jalankan alur pengajuan, tinjauan, pengembalian, penetapan, dan
revisi dari `/dashboard/upah`. Uji juga akun tanpa mandat, cabang lain, anon,
dan akun MFA sebelum/sesudah verifikasi. Uji lokal dengan data tiruan
terpisah dari validasi Auth, RLS, dan PostgREST proyek Supabase.

Pengecekan read-only pada target HIBRO yang saat ini ada di `.env`:
Auth merespons HTTP 200 dan login email diaktifkan. PostgREST mengembalikan
`PGRST106` untuk schema `hris` dengan role anon, sehingga schema tersebut belum
tersedia melalui API untuk role itu. Ini belum membuktikan status instalasi
schema di database atau hasil login/MFA dengan akun sungguhan.

Setelah login, `/dashboard` menampilkan menu tanpa memanggil RPC HRIS.
`/dashboard/simulasi-upah` menghitung skala berbasis workbook di browser,
tanpa menyimpan data. Menu penetapan resmi dan beban guru tetap memerlukan
API skema `hris`.

Untuk beban guru, buka `/dashboard/manpower`. Mandat `manpower.manage` per
cabang mengizinkan pembuatan skenario 12 bulan dan input jam efektif di
skenario draft. Mandat `manpower.read` mengizinkan pembacaan. Jam 0 yang
sengaja disimpan berbeda dari baris yang belum diisi. Salah cabang, di luar
horizon, dan perubahan pada skenario non-draft ditolak di server.

Halaman yang sama menampilkan proyeksi kebutuhan bulanan dan gap memakai
`src/lib/hris/calc/gap.js`. Parameter D15/D19 disimpan pada
`hris_planning_scenarios.assumptions.manpower`; alokasi FTE per guru per bulan
disimpan ke `hris_employee_capacity` dan `hris_allocations`; hasil per bulan
disimpan ke `hris_staffing_results`. RPC `hris_save_teacher_projection`
(`10_manpower_projection_rpc.sql`) menyimpan semuanya dalam satu transaksi.
Input FTE 0 tetap tersimpan di skenario. Perubahan jam mengajar menandai
hasil berbasis jam tercatat sebagai basi.
Sumber kebutuhan dapat berupa jam yang sudah dicatat, jam manual, atau JP manual
yang dikonversi memakai durasi JP. Hasil merupakan proyeksi dari beban dan
kapasitas rencana yang diisi di HRIS, dengan parameter awal berlabel CONTOH.
Kapasitas per guru disimpan per bulan tanpa `scenario_id`. Skenario yang
beririsan dapat memakai kapasitas yang sama; penyimpanan menolak asumsi
berbeda ketika kapasitas tersebut masih dipakai oleh alokasi lain.
Migrasi dan RPC diuji dengan PostgreSQL lokal (PGlite) dan master tiruan,
termasuk pembacaan ulang FTE 0, rollback, hasil basi, dan pembatasan akses.
Validasi melalui PostgREST Supabase dengan akun uji masih diperlukan.

## Hak akses

Seluruh tabel mengaktifkan RLS saat dibuat. Setelah 08, `authenticated`
mendapat `USAGE` skema dan `EXECUTE` hanya untuk RPC yang tercantum di bawah.
Mandat HRIS diikat ke `auth.uid()`;
role, status, dan tautan pegawai dari HIBRO tidak memberi izin HRIS.

Rencana permission (disimpan di `hris.hris_access_grants`):

`policy.read`, `policy.manage`, `manpower.read`, `manpower.manage`,
`wage.draft`, `wage.nominal.read`, `wage.decide`,
`budget.read`, `budget.manage`, `audit.read`, `access.manage`.

Aturan:

- `cabang_id NULL` pada grant = berlaku untuk semua cabang.
- Tanpa grant = ditolak (fail-closed), termasuk bila UI menyembunyikan menu.
- Nominal individu memerlukan `wage.nominal.read`; menetapkan upah memerlukan
  `wage.decide` (D11: Direktur).
- Admin upah yang ditunjuk memakai `wage.draft`, bukan `wage.decide`.

Untuk pengujian, operator database menyiapkan mandat khusus akun uji langsung
di `hris_access_grants`. Fungsi rilis ini mendukung scope cabang/lembaga;
mandat dengan `bidang_id` belum aktif. Penetap perlu `wage.decide` lingkup
lembaga dan `wage.nominal.read` untuk cabang yang ditangani.

## Alur API upah pokok

1. `hris_get_access()` mengembalikan mandat aktif akun sendiri.
   `hris_get_wage_branches()` hanya mengembalikan cabang yang diizinkan.
2. `hris_get_wage_employees(cabang)` menampilkan data minimum pegawai aktif
   dalam cabang untuk pemegang `wage.draft`; tanpa nominal.
3. `hris_calculate_wage(pegawai, cabang, tanggal_berlaku)` menyimpan
   rekomendasi dari kebijakan upah aktif cabang, evaluasi jabatan, dan
   rentang grade. Perlu `wage.draft` dan `wage.nominal.read`. Siapkan ketiga
   data kebijakan dahulu di lingkungan uji. Pendidikan/tarif yang belum
   lengkap menghentikan perhitungan.
4. `hris_submit_wage_decision(id_usulan, id_kalkulasi, nominal, alasan, id_digantikan)`
   menyimpan usulan. Gunakan UUID usulan yang sama saat mengulang permintaan
   yang sama. Alasan wajib bila nominal berbeda dari rekomendasi.
5. Direktur meninjau `hris_get_wage_proposals(cabang)` lalu memanggil
   `hris_approve_wage_decision(id_usulan)`. Input dibaca ulang; draft yang
   berubah harus dihitung ulang. Revisi mengakhiri periode lama sehari
   sebelum penetapan baru dalam transaksi yang sama. Perubahan diaudit.
   Direktur juga dapat mengembalikan usulan dengan alasan melalui
   `hris_reject_wage_decision`. Penyusun melihat status dan alasan pada
   `hris_get_my_wage_proposals`; pemegang mandat nominal dapat melihat
   keputusan resmi melalui `hris_get_wage_history`.

## Pemetaan keputusan → objek

| Keputusan | Objek |
|---|---|
| D1/D2 proyek + schema | schema `hris`, seluruh tabel |
| D3 upah dulu | Fondasi upah di `02`–`03`; audit lintas modul terpasang di `06` |
| D4 angka contoh | `hris_policy_versions.is_example`; contoh tidak boleh `active` |
| D5 UMK per cabang | `hris_policy_versions.cabang_id` + `parameters.umk`; `hris_grade_ranges` |
| D6 jarak/lebar | `parameters.grade_gap`, `parameters.range_width` |
| D7 masa kerja | `hris_wage_calculations.service_basis_date`, `years_of_service` |
| D8 pendidikan | `parameters.education_rates`, `education_level`, `education_rate` |
| D9 satu jabatan | `hris_wage_calculations.jabatan_id` |
| D10 di atas maksimum | `salary_status` (`DI ATAS RENTANG`), tidak memotong nominal |
| D11 penetap | `wage.decide` + `hris_wage_decisions.decided_by` |
| D12/D13 guru | `service_key = 'guru'`, `requirement_kind = 'workload'` |
| D14 shift | `hris_shifts`, `hris_shift_assignments`, `min_staff` per shift |
| D15 kapasitas | `hris_employee_capacity`, `parameters` kapasitas |
| D16 JP | `parameters.jp_duration_source = 'akademik_setting_jp.durasi_menit'` |
| D17 kalender | Entri `tipe='libur'` HIBRO kandidat pembanding pertemuan; pemetaan tanggal dan scope perlu validasi |
| D18 pooling | `hris_staffing_rules.pool_keys`, `hris_allocations.competency_key` |
| D19 horizon/lead time | `hris_planning_scenarios.horizon_*`, `recruit_start_month` |
| D20 proyeksi | `hris_population_snapshots` + `hris_population_forecasts` |
| D21 gap | `hris_employee_capacity`, `hris_allocations`, `hris_staffing_results` |
| D22 komponen | `hris_budget_lines` (pokok, tunjangan, THR, iuran, rekrut) |
| D23 tarif lowongan | `source = 'vacancy_assumption'`, `vacancy_ref` |
| D24 prorata | `proration_days` |
| D25 beban guru manual | `hris_teacher_monthly_workloads`: jam efektif per guru/cabang/bulan/skenario; perubahan diaudit. RPC harus memvalidasi scope, master, dan horizon skenario |

## Yang sengaja belum ada

- Tabel tandingan pegawai/santri. Master tetap HIBRO.
- Angka rasio, UMK, jam, shift, dan bobot yang di-hardcode. Semua parameter.
- RPC pengelolaan tunjangan,
  `hris_calculate_staffing_scenario`, dan `hris_get_budget_projection`.
  Proyeksi guru dihitung dengan mesin JS dan disimpan lewat
  `hris_save_teacher_projection`.
- Integrasi `pengajuan_cuti`: Q13 hanya mengidentifikasi tabel. Kapasitas
   tetap diisi manual sampai struktur, isi, dan pemetaan cuti terverifikasi.
- Validasi cakupan shift per kejadian, pemetaan JP ke sesi kalender, dan
  pemeriksaan bentrok penugasan.
- Bukti sumber per field. Kalkulasi menyimpan snapshot, versi formula, dan
  hash input yang diperiksa ulang saat penetapan.
