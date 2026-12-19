# DDL schema `hris` — HRIS HSIBoardingSchool

Migrasi bertahap untuk schema `hris` di proyek Supabase HIBRO (keputusan D1, D2).
Semua tabel, view, fungsi, index, constraint, dan tipe berawalan `hris_`.

**Status pemasangan** mengikuti laporan pengguna di [AGENTS.md](../../AGENTS.md).
Pengguna sudah memasang 59. Migrasi 60–66 diuji lokal dan belum diterapkan oleh agen di Supabase.
ID HIBRO disimpan sebagai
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

### Migrasi 66 · Periode kontrak efektif pegawai

Jalankan [66_staffing_contracts.sql](66_staffing_contracts.sql) setelah 65.
Skrip dapat diulang. Jangan ulangi 64 sesudahnya karena akan mengganti
RPC anggaran yang sudah memeriksa kontrak. Tidak ada perubahan pada HIBRO.

1. **Man Power Planning → Kebutuhan → rincian jabatan** menampilkan periode
   pada alokasi dan formulir. RPC `hris_staffing_workspace_with_contracts`
   mengikuti cakupan manpower. Hanya status dan tanggal yang digunakan.
   Jam kapasitas FT/PT tetap diisi TU. Nominal kontrak HIBRO tidak dibaca.
2. Pegawai harus berstatus `active`. Periode mulai paling cepat pada tanggal
   masuk jika tersedia. Tanggal awal dan akhir inklusif. Kontrak `aktif`
   boleh tanpa akhir. `selesai` dan `diperpanjang` harus punya akhir.
   Periode bersambung atau bertumpuk digabung. Jeda tetap kosong.
   Draf, pembatalan, kontrak diputus dan rentang rusak tidak memberi
   hak alokasi. Periksa riwayat pemutusan dengan TU karena tanggal putus
   aktual belum dapat dipastikan dari periode rencana.
3. Hanya jika tidak ada satu pun baris kontrak, tanggal masuk menjadi
   acuan sementara. Tanpa kedua sumber, alokasi ditolak. Server memeriksa
   setiap baris termasuk salin bulan dan pola massal dalam transaksi.
   Setelah perubahan sumber, muat ulang perencanaan. Alokasi lama yang
   tidak berlaku tetap terlihat untuk koreksi atau penghapusan, tetapi
   dikeluarkan dari jam, jumlah pegawai dan pembagian biaya.
4. **Anggaran Upah** membagi biaya menurut jam yang memenuhi periode.
   Estimasi pokok dan tunjangan tetap yang tarifnya berlaku sebulan penuh
   mengikuti D24, dikalikan hari kalender tercakup dibagi hari dalam bulan.
   Proyeksi payroll sah atau terkunci tidak diprorata lagi. Bila ada
   alokasi sementara atau dikecualikan, periksa subtotal dan penyebabnya
   sebelum memakai total. Tidak ada perubahan keputusan atau riwayat payroll.

Uji lokal melalui `npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/staffing-calendar-browser.mjs`.

### Migrasi 65 · Kalender efektif guru

Jalankan [65_staffing_calendar.sql](65_staffing_calendar.sql) setelah 64,
termasuk prasyarat manpower 17 dan 21. Skrip dapat diulang. Fungsi dan
trigger hanya dibuat di HRIS. Kalender, tahun ajaran, hari KBM, kelas,
rombel dan cabang HIBRO dibaca tanpa perubahan.

1. Di **Man Power Planning → Kebutuhan**, pilih tahun ajaran, klik nama
   jabatan lalu **Ubah parameter → Beban kerja → Sumber hari efektif**.
   Sesuai D17, pertahankan manual untuk non-guru. Untuk guru pilih satu
   kalender acuan. Nama jabatan tidak dipakai untuk menebak jadwal.
   Pilihan berlaku untuk setahun. **Semua bulan** memperlihatkan jumlah
   efektif dan tanggal KBM yang dikecualikan. Tinjau sebelum menyimpan.
   Beralih kembali ke manual memulihkan angka standar dan isian bulanan.
2. RPC `hris_staffing_calendar(p_year)` memeriksa sesi dan mandat
   manpower. Tahun ajaran harus cocok dengan label tahun awal/akhir
   Juli–Juni dan tidak ganda. Pengaturan hari aktif HIBRO kategori KBM
   atau tanpa kategori memakai Senin=1 sampai Minggu=7. Perhitungan
   dibatasi tanggal mulai dan selesai tahun ajaran. Bulan tanpa entri
   khusus memakai pola pekanan bila kalender cakupan tersedia.
3. Rentang kegiatan aktif inklusif. Tanggal selesai kosong berarti satu
   hari. Libur eksplisit (`tipe='libur'`, `is_libur` atau
   `is_libur_nasional`) mengurangi hari KBM. Untuk kegiatan lain,
   ikuti aturan non-KBM HIBRO di `sql/audit_hari_efektif.sql` dan
   Jadwal Grid. Kegiatan bertanda efektif atau berwarna KBM
   `#22c55e` tidak mengurangi hari. Tanggal bertumpuk dihitung sekali.
   Periksa kategori dan warna kegiatan di sumber bila hasil berbeda.
4. Cakupan umum memakai kegiatan umum lembaga dan cabang. Kelas
   menambah kegiatan khusus kelas melalui `kelas_ids` atau
   `target_kelas`. Rombel juga memasukkan `target_rombel` dan perlu
   satu kecocokan nama kelas aktif di cabang yang sama. Tidak ada
   penjumlahan hari antarkelas. Untuk jabatan lembaga pilih satu
   acuan. Usulan cabang membutuhkan cakupan kalender yang sesuai.
5. Kalender memengaruhi pembagi kapasitas FT/PT saja. Frekuensi
   aktivitas dan jam mengajar masih diisi TU sesuai D25. Kalender
   tidak membuat alokasi, absensi atau jadwal dan tidak mengubah upah.
   Sumber yang gagal dibaca, tanpa hari KBM atau tanpa entri aktif
   dalam cakupan tidak diganti angka standar secara diam-diam.
   Bila ada beban dan kapasitas nol, bulan itu belum dapat dihitung.
6. Parameter aktif membaca ulang kalender bersama pemuatan otomatis
   perencanaan. Usulan menyimpan ID tahun ajaran, cakupan dan hitungan
   bulanan di `policy.teacherCalendar`. Server memeriksa angka terhadap
   sumber saat menyimpan parameter atau mengambil snapshot baru.
   Perubahan HIBRO tidak menulis ulang usulan lama. Untuk memperbarui
   draf pilih **Gunakan parameter terkini dari tab Kebutuhan**.

Uji lokal dengan `npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/staffing-calendar-browser.mjs`. Cocokkan dulu
kalender satu cabang dan rombel dengan data produksi sebelum penerapan luas.

### Migrasi 64 · Anggaran upah manpower

Jalankan [64_staffing_budget.sql](64_staffing_budget.sql) setelah migrasi
manpower sampai 21 dan payroll sampai 63. Skrip dapat diulang.
Di **Man Power Planning → Anggaran Upah**, pilih tahun ajaran awal
2024–2099 dan cakupan. Tautan juga tersedia di Anggaran Biaya Lembaga.

1. RPC `hris_staffing_budget(p_year)` memerlukan sesi terverifikasi,
   akses manpower (baca, kelola, tinjau atau setujui) dan
   `wage.nominal.read` pada cakupan yang sama. Akses nominal juga harus
   mencakup cabang sumber gaji. Usulan lembaga memerlukan kedua mandat
   tingkat lembaga. Usulan itu tampil sekali, terpisah dari cabang.
2. Biaya pegawai mencakup alokasi harian HRIS di lokasi kerja dari Juli
   sampai Juni. Setiap pegawai dihitung sekali per bulan. Pembagian
   proporsional berdasarkan jam per cabang dan jabatan memakai seluruh
   alokasi sebelum filter. Pembulatan kumulatif ke sen menjaga total.
   Cabang layanan tambahan tidak menggandakan biaya. Pegawai tanpa
   alokasi tidak masuk rekap ini. Untuk total cabang penggajian gunakan
   SQL 62. Jangan menjumlahkan kedua rekap.
3. Biaya mengikuti rumus SQL 62 dari THP terkunci atau THP disetujui
   yang masih sesuai sumber tanpa revisi terbuka. Jika belum ada THP
   yang layak, tampilkan subtotal keputusan pokok dan tunjangan tetap
   yang mencakup sebulan penuh. Subtotal ini belum lengkap. Perubahan
   tengah bulan mengikuti keputusan prorata dan THP di payroll. Tanpa
   keputusan atau mandat sumber, nominal tidak ditampilkan.
4. Tambahan tenaga mengikuti setiap usulan disetujui, bulan efektif,
   awal, akhir dan intervalnya. Jadwal lama memakai tahun kalender.
   Gap yang belum diusulkan tidak otomatis menjadi lowongan. Kandidat
   tanpa tautan pegawai termasuk dalam posisi usulan. Tautan pegawai
   mengurangi posisi di seluruh jadwal sesuai mesin manpower. Pegawai
   hasil konversi yang belum dialokasikan ditandai. Periksa usulan
   tumpang tindih dan tautan kandidat sebelum memakai proyeksi.
5. Gunakan **Isi asumsi** per usulan. RPC `hris_save_staffing_budget`
   memerlukan `manpower.manage`, `wage.nominal.read` dan `wage.draft`.
   Wilayah mengikuti pilihan TU. Pokok per orang memakai titik tengah
   grade jabatan dari kebijakan SSU disahkan yang berlaku pada awal
   bulan. Tanpa grade atau kebijakan, tarif tetap belum tersedia.
   Masukkan tunjangan dan BPJS lembaga bulanan per orang, THR dan bulan
   THR, biaya rekrut per orang serta dasar asumsi. Isi nol hanya untuk
   nihil terkonfirmasi. Lowongan memakai bulan penuh mengikuti jadwal
   bulanan. THR hanya pada bulan yang dipilih jika jadwal berlaku.
   Rekrut hanya pada bulan berlaku pertama, termasuk jadwal berselang.
6. Asumsi berlaku untuk seluruh usulan dan disimpan sebagai revisi
   baru dengan audit. Hasil merupakan simulasi dinamis dari alokasi,
   kandidat, keputusan dan kebijakan terkini. Perubahan asumsi tidak
   menetapkan gaji dan tidak mengubah snapshot payroll. Total proyeksi
   memerlukan data lengkap. Tanpa alokasi, biaya tambahan yang diketahui
   masih dapat dilihat terpisah dari biaya eksisting.

Uji lokal dengan `npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs`.

### Migrasi 63 · Laporan Rincian Proyeksi Payroll

Jalankan [63_payroll_report.sql](63_payroll_report.sql) setelah 62.
Skrip dapat diulang. RPC baca `hris_payroll_report(p_month date,p_branch uuid)`
memerlukan sesi terverifikasi dan mandat `wage.nominal.read` di cabang
yang dipilih. Data mengikuti keputusan terkunci 61, termasuk nama saat
persetujuan dan pembanding bulan lalu. Jumlah pegawai, THP dan biaya
lembaga harus cocok dengan rekap 62. Tidak ada pengambilan ulang master
pegawai atau penambahan keputusan baru.

1. Buka **Payroll → Laporan Rincian Proyeksi Payroll**. Pilih bulan
   dan satu cabang. Cabang tanpa penguncian belum memiliki laporan.
2. Cari pegawai dan pilih nama untuk meninjau keputusan sumber yang
   sudah disaring oleh RPC cetak 61. Pencarian hanya menyaring tabel.
   Ringkasan tetap mencakup seluruh pegawai cabang. Penggantian dinas
   yang muncul terbatas pada cabang penggajian dan terpisah dari THP.
3. Hapus pencarian, pilih **Cetak laporan resmi** lalu **Cetak A4 / PDF**.
   Saat membuka pratinjau, aplikasi memeriksa ulang akses dan memuat
   seluruh cabang terpilih. Gunakan A4 tegak dan matikan header/footer
   bawaan browser. Jaga kerahasiaan hasil cetak. Laporan proyeksi tidak
   membuktikan pembayaran dan tidak memuat tanda tangan otomatis.

Template Word asli disalin ke
[`Contoh_doc_A4.docx`](../../docs/contoh%20template%20dokumen%20kop%20resmi/Contoh_doc_A4.docx).
Gambar header dan footer diambil langsung dari template untuk cetakan
resmi. Layar kerja dan cetakan THP individual 61 tetap tanpa kop.

### Migrasi 62 · Rekap anggaran biaya lembaga per cabang

Jalankan [62_payroll_budget.sql](62_payroll_budget.sql) setelah 61.
Skrip 62 dapat diulang. RPC baca `hris_payroll_budget(p_month date)`
memerlukan sesi terverifikasi dan mandat `wage.nominal.read` untuk
setiap cabang yang masuk rekap, termasuk saat hanya ada satu pegawai.
RPC mengembalikan agregat tanpa identitas pegawai atau catatan TU.

1. Buka **Payroll → Anggaran Biaya Lembaga** dan pilih bulan. Daftar
   cabang dan ringkasan mengikuti mandat. Klik nama cabang untuk melihat
   komponen biayanya. Angka berasal dari keputusan yang dibekukan oleh 61.
   Pegawai lintas cabang dihitung sekali di cabang penggajian. Rekap ini
   belum membagi biaya ke unit kerja menurut alokasi FTE.
2. Biaya payroll = bruto tunai setelah penyesuaian + BPJS porsi lembaga
   + biaya fasilitas nonkas. Bruto sudah mencakup tunjangan pajak dan
   selisih prorata, rapel serta koreksi. Gunakan biaya fasilitas yang
   dialokasikan, bukan nilai manfaat atau nilai kena pajak. THP bersih
   hanya pembanding. Potongan pegawai dan pengembalian pajak tidak
   ditambahkan ke bruto. Biaya dinas ditinjau terpisah di modul 57.
   Biaya rekrutmen dan asumsi lowongan belum masuk rekap payroll ini.
3. Cabang yang belum dikunci atau memiliki snapshot tidak lengkap tampil
   dengan tanda pisah. Jika baru sebagian cabang tersedia, ringkasan
   menampilkan subtotal beserta cakupannya. Selisih terhadap bulan lalu
   hanya ditampilkan bila semua cabang dalam pilihan memiliki data
   lengkap di kedua bulan. Pilih satu cabang untuk membandingkannya
   secara terpisah.

### Migrasi 61 · Kunci periode dan cetak rincian THP

Jalankan [61_thp_period_locks.sql](61_thp_period_locks.sql) setelah 60.
Skrip 61 dapat diulang. Jangan mengulang 49–60 karena dapat memulihkan
daftar mandat atau fungsi lama yang belum membaca penguncian.

1. Buka **Payroll → Proyeksi Take Home Pay**, pilih bulan dan satu cabang.
   Periksa daftar pegawai aktif dan cabang penggajian pada 59. Selesaikan
   draf, usulan, validasi dan koreksi. Setiap pegawai harus memiliki satu
   THP disetujui yang masih sesuai sumber. Periksa pegawai yang pindah
   atau nonaktif sebelum finalisasi. Cabang kosong atau keputusan di
   luar daftar pegawai cabang menghalangi penguncian.
2. Direktur dengan mandat `wage.decide` dan `wage.nominal.read` untuk
   cabang memilih **Kunci periode**. Periksa jumlah pegawai dan total
   seluruh cabang, termasuk yang tidak terlihat karena pencarian. Isi
   dasar dan konfirmasi. Server mencocokkan ulang ID keputusan dan
   sumber, lalu mencatat waktu, akun, dasar dan daftar keputusan dalam
   satu transaksi. Penguncian tidak memberikan persetujuan individual.
3. **Penguncian permanen.** Tidak tersedia pembukaan ulang. Jadwal,
   validasi dan THP bulan itu tidak dapat direvisi. Keputusan THP yang
   dibekukan menyimpan nama pegawai saat persetujuan, sumber, nominal
   dan versi rumus. Pembanding bulan lalu dan nama cabang disimpan saat
   penguncian. Perubahan master atau komponen sumber selanjutnya tidak
   mengubah hasil final. Bila perlu penyesuaian, tinjau lewat prosedur
   koreksi di periode terbuka sesuai keputusan TU dan Direktur.
4. Di tab **Pegawai**, pilih **Cetak rincian → Pratinjau cetak → Cetak / PDF**.
   Server memeriksa ulang mandat nominal cabang dan hanya mengirim
   rincian satu pegawai tanpa catatan persetujuan internal. Jaga
   kerahasiaan hasil cetak. Dokumen ini proyeksi, bukan bukti pembayaran.

Uji lokal memakai `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs` dengan data tiruan.

### Migrasi 60 · Mesin perhitungan dan proyeksi Take Home Pay

Jalankan [60_thp_projections.sql](60_thp_projections.sql) setelah 59.
Migrasi dapat diulang. Jangan ulangi 49–59 setelah 60 karena daftar
mandat lama tidak mencakup persetujuan THP pribadi.

1. Di **Periode Rencana Payroll** selesaikan pemeriksaan dan persetujuan
   15 kelompok untuk pegawai terkait. Buka **Payroll → Proyeksi Take Home
   Pay** dan pilih bulan. Cabang, cakupan nominal, pegawai aktif HIBRO
   dan aturan satu pegawai per bulan mengikuti 59. Periksa juga perubahan
   hak tengah bulan serta keputusan prorata dari modul 53.
2. Jika validasi belum disetujui, sedang direvisi atau sumber berubah,
   gunakan **Lihat kendala**. Jika ada jadwal, tampilkan subtotal sumber
   pendapatan yang diketahui sebelum tunjangan pajak, koreksi dan
   potongan. Proyeksi yang belum lengkap tidak diberi nilai THP nol.
   Nihil eksplisit dibedakan dari tidak berlaku di rincian sumber.
3. Periksa perhitungan `thp-v1` dari keputusan yang masih berlaku.
   - Bruto tunai = pokok + tunjangan tetap pada tanggal acuan 59 +
     tunjangan tidak tetap + honorarium + lembur + THR bulan rencana
     bayar + insentif dan bonus + tunjangan pajak + selisih bersih dari
     modul 53. Nilai target prorata atau rapel tidak ditambahkan ulang.
   - Potongan = BPJS Kesehatan dan Ketenagakerjaan bagian pegawai +
     PPh 21 positif + potongan lain. THP = bruto tunai − potongan +
     pengembalian PPh 21. PPh negatif dari modul pajak diasumsikan
     dikembalikan pada bulan proyeksi tersebut. TU memeriksa waktu
     pengembaliannya sesuai [PMK 168/2023](https://pajak.go.id/id/peraturan/wj1rkowdL2-168-tahun-2023).
   - Biaya BPJS lembaga, nilai manfaat dan biaya nonkas ditampilkan
     terpisah. Nilai manfaat kena pajak sudah diproses melalui 58 dan
     55. Reimbursement cabang penggajian menambah dana termasuk
     penggantian biaya saja. Tinjau penggantian cabang lain di modul 57.
4. Perbandingan memakai THP bulan sebelumnya yang telah disetujui,
   masih sesuai sumber dan berada di cabang sama. Tanpa pembanding,
   selisih ditampilkan sebagai tanda pisah. Subtotal proyeksi mengikuti
   filter dan hanya menjumlahkan hasil lengkap nonnegatif. Subtotal
   disetujui memakai keputusan aktif yang belum usang.
5. Pilih **Buat usulan**, konfirmasi, hitung ulang di server dan catat
   dasar pemeriksaan. THP negatif hanya dapat disimpan sebagai draf.
   Koreksi nominal dilakukan di modul sumber, disusul validasi ulang 59
   dan usulan koreksi THP dengan alasan. RPC memeriksa sumber lagi saat
   menyimpan, mengajukan dan memutuskan. Riwayat lama tetap tersimpan.
6. Mandat baca nominal, draf cabang dan keputusan Direktur mengikuti 59.
   Untuk pengusul yang juga menerima sendiri, centang **Persetujuan
   Proyeksi THP pribadi Direktur** (`wage.personal_thp`) bagi akun
   Direktur aktif yang memiliki seluruh mandat prasyarat seperti 59.
   Pilih Menunggu Direktur → Tinjau usulan Anda → Setujui THP pribadi.
   Alasan, mandat dan identitas pemutus diaudit. Hak ini tidak memberi
   izin menyetujui komponen atau validasi periode secara otomatis.

Persetujuan berlaku per pegawai dan bulan. Penguncian akhir periode,
pencetakan slip aktual dan transfer tidak dijalankan oleh migrasi ini.

### Migrasi 59 · Periode Rencana Payroll & Validasi Kelengkapan

Jalankan [59_payroll_periods.sql](59_payroll_periods.sql) setelah 58.
Skrip dapat diulang. Jangan ulangi 49–58 sesudahnya karena daftar
mandat lama tidak mencakup validasi periode.

1. Buka **Payroll → Periode Rencana Payroll** dan pilih bulan. Dengan
   mandat baca nominal dan draf cabang, atur batas penerimaan data,
   tanggal rencana bayar dan dasar jadwal. Asumsi operasional saat ini
   satu pembayaran per cabang per bulan, kedua tanggal dalam bulan itu.
   Batas data menjadi acuan pemeriksaan TU. Modul sumber tetap dapat
   diperbarui. Revisi jadwal membutuhkan alasan dan membuat pemeriksaan
   sebelumnya perlu ditinjau ulang.
2. Pegawai aktif yang terhubung ke cabang HIBRO muncul sekali per bulan.
   Prioritasnya cabang validasi berjalan, cabang gaji pokok disetujui,
   lalu penempatan utama. Jika masih seri digunakan urutan ID cabang.
   Pemilihan terjadi sebelum filter mandat. Nominal cabang lain tidak
   dikirim. Rekonsiliasi sumber lintas cabang terlebih dahulu. Klaim
   penggantian biaya hanya ditinjau di cabang yang ditampilkan. TU
   memeriksa klaim lain di cabang penanggung masing-masing.
3. Klik angka kelengkapan untuk melihat rincian. **Periksa** membuka
   formulir. Tautan komponen membuka modul sumber, pilih periode terkait
   di sana. Ada 15 kelompok pemeriksaan.
   - Gaji pokok dan tunjangan tetap pada tanggal acuan PPh 21, atau
     tanggal rencana bayar selama PPh 21 belum tersedia. Nilai nol
     tunjangan tetap tetap membutuhkan keputusan. Jika terjadi perubahan
     tengah bulan, TU memeriksa rincian sumber dan kebutuhan prorata.
   - Tunjangan tidak tetap, honorarium, lembur, THR menurut bulan
     rencana bayar, insentif dan bonus, serta prorata, rapel dan koreksi.
   - BPJS Kesehatan dan Ketenagakerjaan terpisah untuk porsi pegawai dan
     lembaga. Keduanya perlu keputusan termasuk untuk ketidakikutsertaan.
   - Profil pajak tahun berjalan dan PPh 21 bulan tersebut termasuk
     tunjangan pajak. Berlaku untuk cakupan pegawai modul 55. PTKP
     tahunan tidak dihitung sebagai penghasilan.
   - Potongan lain, penggantian biaya dinas dan manfaat nonkas. Bila ada
     saldo lanjutan, keputusan potongan wajib. Penggantian biaya dan
     manfaat nonkas disajikan terpisah dari THP.
4. Untuk komponen tambahan yang belum memiliki keputusan, pilih Nihil
   atau Tidak berlaku secara eksplisit sesuai bukti. Keputusan wajib,
   konflik cabang, sumber usang dan pekerjaan terbuka tidak bisa dilewati
   melalui pernyataan ini. TU memeriksa transaksi rangkap lintas jenis,
   kelayakan, bukti, dan perubahan setelah batas data. Simpan draf jika
   belum lengkap. Konfirmasi, validasi, catat dasar usulan dan ajukan.
5. Direktur memeriksa per pegawai di **Menunggu Direktur**. Pengecualian
   Direktur berlaku untuk usulan sendiri bagi pegawai lain. Untuk diri
   sendiri centang **Persetujuan Periode Rencana Payroll pribadi Direktur**
   (`wage.personal_period`) di Pengaturan Mandat pada akun HIBRO aktif.
   Wajib mandat kelola dan penetapan kebijakan, Pengecualian Direktur,
   penetapan gaji, baca nominal dan draf cabang. Pilih Tinjau usulan Anda
   → Setujui validasi pribadi, isi alasan dan konfirmasi. Keputusan dan
   alasan diaudit. Hak ini tidak memberikan izin menyetujui komponen sumber.
6. Perubahan sumber atau jadwal mengharuskan validasi ulang. Pengusul
   dapat menarik usulan yang masih menunggu dengan alasan. Setelah
   disetujui gunakan Koreksi untuk membuat versi baru. Persetujuan hanya
   menyimpan hasil pemeriksaan, jadwal, ID sumber dan nominal relevan.
   Nilai `total` di `hris_period_plans` adalah jumlah kelompok lengkap,
   bukan uang. Untuk proyeksi berikutnya periksa lagi keputusan aktif,
   cakupan, status usang dan pekerjaan terbuka. Penguncian akhir,
   penghitungan THP dan pembayaran belum dijalankan oleh modul ini.

### Migrasi 58 · Fasilitas & Manfaat Nonkas

Jalankan [58_non_cash_benefits.sql](58_non_cash_benefits.sql) setelah
57. Skrip dapat diulang. Jangan ulangi 49–57 setelah 58 karena daftar
mandat lama belum mencakup manfaat nonkas dan 55 akan menimpa integrasi pajak.

1. Simpan master **Fasilitas nonkas** dengan frekuensi Bulanan atau Sekali
   bayar dan metode Nominal, Per hari, Per kegiatan atau Aturan khusus.
   Prakisi makan, mes, kendaraan, komunikasi dan pendidikan anak tidak
   menetapkan hak atau tarif. Pilih aturan rangkap serta perlakuan pajak.
   Server memeriksa versi terakhir yang berlaku di bulan manfaat dan
   tanggal mulai. Rangkap satu kode hanya tersedia jika diizinkan master.
2. Di Payroll → Fasilitas & Manfaat Nonkas pilih bulan dan cabang penggajian.
   Satu paket per pegawai dan bulan lintas cabang. Catat tanggal, uraian,
   bukti hak dan penilaian. Untuk periode panjang, buat rincian tiap bulan.
   Nominal yang dimasukkan sudah untuk periode pemanfaatan pada bulan itu.
   Tidak ada prorata otomatis atau pembacaan absensi. Dokumen asli tetap di TU.
3. Untuk natura, isi biaya lembaga dan nilai barang secara terpisah. Untuk
   kenikmatan individual gunakan biaya periode tersebut. Gunakan ID pemberian
   unik per bulan. Untuk fasilitas bersama gunakan satu ID bersama dengan
   kode, biaya total, satuan dan total pemakaian yang konsisten. Alokasi =
   biaya total × pemakaian pegawai / total pemakaian. Pemakaian dalam
   satuan bulat. Hasil dibulatkan ke bawah per pegawai. TU mencocokkan
   sisa pembulatan dan memastikan semua penerima sudah masuk. Server
   memeriksa batas total pada usulan dan keputusan aktif, termasuk cabang
   lain. Draf belum memesan porsi. Bila dasar bersama berubah, selesaikan
   usulan terkait dan koreksi alokasi lama sebelum mengganti dasar.
4. TU memverifikasi nilai, waktu pengenaan, pengecualian dan batas kumulatif
   sesuai bukti serta aturan yang berlaku. Lihat [PMK 66 Tahun 2023 terutama
   Pasal 22–23](https://jdih.kemenkeu.go.id/api/download/dce5daf1-d4e5-4bd1-bc4e-2c086ae33c04/2023pmkeuangan066.pdf).
   Wajib isi bagian kena pajak dan dasarnya. Master Ya memerlukan bagian
   positif, Tidak atau Tidak relevan memerlukan nol, Perlu ditinjau
   mengikuti nilai yang diverifikasi TU. Tidak ada penentuan pengecualian
   otomatis. Hanya bagian kena pajak dari keputusan aktif masuk bruto
   PPh 21 bulan tersebut. Nilai manfaat tidak menambah kas. Setelah
   perubahan, periksa ulang keputusan pajak dan rekonsiliasi masa terakhir.
5. Hitung, periksa, isi dasar usulan dan ajukan. Mandat cabang, keputusan
   Direktur dan pengecualian pengusul mengikuti 57. Di Pengaturan Mandat
   centang **Persetujuan Fasilitas & Manfaat Nonkas pribadi Direktur**
   (`wage.personal_benefit`) untuk akun aktif Direktur yang juga mengajukan
   dan menerima. Tetap wajib mandat kelola dan penetapan kebijakan,
   Pengecualian Direktur, penetapan gaji, baca nominal dan draf cabang.
   Di Menunggu Direktur pilih Tinjau usulan Anda → Setujui manfaat pribadi,
   isi alasan dan konfirmasi. Mandat dan alasan diaudit.
6. Rekap manfaat hanya memuat keputusan berlaku yang sumbernya masih sesuai.
   Total pada daftar pegawai adalah alokasi biaya lembaga. Koreksi mengganti
   satu paket dengan alasan dan riwayat. Gunakan nihil eksplisit jika tidak
   ada manfaat. Modul tidak membayarkan uang atau menjalankan payroll.

### Migrasi 57 · Penggantian Biaya Dinas (Reimbursement)

Jalankan [57_reimbursements.sql](57_reimbursements.sql) setelah 56.
Migrasi dapat diulang. Jangan ulangi 49–56 setelah 57 karena daftar
mandat lama belum mencakup penggantian biaya.

1. Simpan definisi **Penggantian biaya** di Master Komponen Payroll.
   Contoh prakisi meliputi `DINAS_TRANSPORT`, `DINAS_INAP` dan
   `DINAS_OPERASIONAL`. Gunakan Sekali bayar atau Bulanan dan metode
   Nominal, Per kegiatan atau Aturan khusus. TU menentukan nilai yang
   diakui sesuai bukti, kelayakan dan ketentuan HSIBS. Tidak ada plafon
   atau tarif bawaan. Server memilih revisi terakhir yang berlaku pada
   bulan rencana dan memeriksa tanggal bukti terhadap tanggal berlakunya.
2. Buka Payroll → Penggantian Biaya Dinas. Pilih bulan rencana, cabang
   penanggung biaya dan pegawai aktif. Satu paket per pegawai, cabang
   dan bulan. Masukkan satu baris per bukti. Gunakan nomor register
   HSIBS yang unik di seluruh cabang dan pegawai. Huruf kecil dan besar
   disamakan dan spasi diabaikan. Nomor terkunci saat diusulkan dan
   selama keputusan masih berlaku. Draf belum memesan nomor bukti.
   Catat rujukan penugasan, penyedia dan keperluan. Dokumen asli
   disimpan di luar HRIS. TU memeriksa keaslian serta klaim lain yang
   memakai nomor berbeda atau sudah dibayar langsung oleh lembaga.
3. Isi nilai bukti, biaya diakui dan panjar yang dialokasikan ke bukti
   tersebut dalam rupiah. Isi 0 bila tanpa panjar. Wajib catat alasan
   bila biaya yang diakui lebih kecil serta rujukan bila ada panjar.
   Alokasikan panjar bersama sekali saja sesuai rincian. TU mencocokkan
   total alokasi dengan buku panjar secara manual. Penggantian per bukti
   sebesar biaya diakui dikurangi panjar, minimum nol. Sisa panjar
   ditindaklanjuti terpisah tanpa dipotong dari gaji atau klaim lain.
4. Hitung, periksa hasil dan isi dasar usulan. Simpan draf atau ajukan.
   Mandat nominal, draf cabang, keputusan Direktur dan pengecualian
   pengusul mengikuti modul sebelumnya. Untuk Direktur yang mengajukan
   penggantian bagi dirinya, aktifkan **Persetujuan Penggantian Biaya
   Dinas pribadi Direktur** (`wage.personal_refund`) di Pengaturan Mandat.
   Syaratnya akun HIBRO pegawai aktif, mandat kelola dan penetapan kebijakan,
   Pengecualian Direktur, penetapan gaji serta akses nominal dan draf
   cabang. Di Menunggu Direktur pilih Tinjau usulan Anda, Setujui
   penggantian pribadi, isi alasan dan konfirmasi. Keputusan diaudit.
5. **Rekap bukti** hanya menghitung keputusan aktif dengan sumber yang
   masih sesuai. Koreksi mengganti satu paket dengan alasan dan riwayat.
   Pertahankan bukti yang masih berlaku atau konfirmasi nihil untuk
   membatalkan seluruh rencana melalui koreksi yang disetujui.

Hasil berupa rencana di luar THP. TU meninjau perlakuan pajak secara
terpisah. Modul ini tidak mengubah PPh 21, mengeksekusi transfer,
memotong gaji atau membukukan pelunasan panjar.

### Migrasi 56 · Potongan Lain

Jalankan [56_deductions.sql](56_deductions.sql) setelah 55. Skrip dapat
diulang. Jangan ulangi 49–55 karena daftar mandat lama lebih sempit.

1. Di Master Komponen Payroll, simpan definisi kategori **Potongan lain**
   dengan metode nominal atau aturan. Pilih bulanan untuk kewajiban berulang.
   Contoh `KASBON` untuk utang ke HSIBS, `ANGSURAN` untuk cicilan internal,
   `KOPERASI` untuk iuran atau pinjaman pihak ketiga, `TITIPAN` untuk
   titipan sukarela, `UANG_MUKA` dan `LEBIH_BAYAR` untuk pemulihan sekali.
   Gunakan kode tersendiri untuk sewa, denda dan ganti rugi.
2. Di Payroll → Potongan Lain, gabungkan kewajiban pegawai di satu cabang
   untuk satu pembayaran upah per bulan. TU mengisi upah sesuai bukti dan
   dana tersedia setelah kewajiban lain termasuk BPJS dan PPh. Server
   membatasi upah dengan pokok dan tunjangan tetap disetujui pada tanggal
   tersebut ditambah tunjangan tidak tetap yang sudah disetujui bulan itu.
   Verifikasi manual diperlukan untuk prorata, kelengkapan dan dana bersih.
3. Periksa [PP 36/2021 Pasal 63–65](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724)
   beserta [perubahannya](https://jdih.kemnaker.go.id/peraturan/detail/2802).
   Denda, ganti rugi dan uang muka mengikuti PK, PP atau PKB. Sewa dan
   utang memerlukan kesepakatan tertulis. Dokumentasikan rekonsiliasi
   lebih bayar. Batas 50% berlaku gabungan kelompok Pasal 63. Pihak ketiga
   dipisahkan dan memerlukan kuasa tertulis yang dapat dicabut. Periksa
   keabsahan setiap dokumen di luar HRIS dan catat referensinya.
4. Hitung, periksa, lalu ajukan. Mandat nominal dan draf cabang serta
   penetapan Direktur mengikuti modul sebelumnya. Pastikan mandat kelola
   dan penetapan kebijakan, Pengecualian Direktur serta penetapan gaji
   aktif sebelum memberikan mandat pribadi. Untuk usulan Direktur
   bagi dirinya, aktifkan **Persetujuan Potongan Lain pribadi Direktur**
   (`wage.personal_deduction`) di Pengaturan Mandat pada akun HIBRO
   yang terhubung ke pegawai aktif. Di Menunggu Direktur pilih Tinjau
   usulan Anda, Setujui potongan pribadi, isi alasan dan konfirmasi.
   Persetujuan untuk pegawai lain oleh pengusul memakai pengecualian 38.
5. Periksa **Saldo dan jadwal**. Gunakan referensi unik per kewajiban.
   Saldo keputusan berlaku diteruskan ke bulan berikutnya di cabang sama.
   Angsuran terakhir dibatasi sisa saldo. Tunda atau hentikan dengan bukti,
   termasuk bila kuasa dicabut. Penghentian tidak menghapus utang. Bila
   syarat berubah, hentikan perjanjian lama dan catat penggantinya dengan
   referensi baru. Koreksi dari bulan paling awal dan tinjau ulang bulan
   terdampak secara berurutan. Periksa kewajiban berjalan sebelum mengarsipkan
   master karena perubahan retroaktif dapat membuat keputusan lama usang.

Saldo adalah proyeksi. Modul tidak mencairkan kasbon, memindahkan dana,
mencatat pelunasan aktual atau menjalankan payroll.

### Migrasi 55 · Profil Pajak dan PPh 21

Jalankan [55_tax_pph21.sql](55_tax_pph21.sql) setelah 54. Migrasi dapat
diulang. Jangan ulangi 49–54 setelah 55 karena daftar mandat lama tidak
mencakup kedua mandat pajak.

#### Persiapan dan alur TU

1. Di **Master Komponen Payroll → Tambah komponen**, simpan contoh
   `PPH21` dengan kategori Pajak. Untuk metode tunjangan, simpan juga
   `T_PAJAK` dengan kategori Tunjangan tidak tetap dan **Objek PPh 21 → Ya**.
   Gunakan frekuensi Bulanan dan metode Aturan khusus untuk keduanya.
   Jangan ajukan T_PAJAK lagi di Tunjangan Tidak Tetap. Modul pajak
   menghitungnya langsung. Prakisi contoh tidak otomatis menetapkan aturan.
2. Di **Payroll → Profil Pajak**, pilih tahun, cabang dan pegawai aktif.
   Periksa status PTKP beserta dokumen. Hindari NIK atau NPWP di catatan.
   Pilih pemotongan dari pegawai, tunjangan nominal per bulan atau gross-up.
   Tetapkan bulan awal bekerja pada tahun tersebut, bulan pertama rencana
   HRIS dan masa terakhir (Desember atau bulan berhenti). Tanggal 1 Januari
   merupakan kunci penyimpanan profil tahunan.
3. Jika HRIS dimulai setelah bulan awal kerja, catat akumulasi HSIBS hingga
   akhir bulan sebelumnya. Masukkan bruto kena pajak termasuk tunjangan,
   pengurang yang memenuhi syarat di luar biaya jabatan, serta pajak
   sebelumnya. Ketiganya wajib diisi, termasuk nol eksplisit. Cantumkan
   rujukan rekap. Jangan memasukkan penghasilan dari pemberi kerja lain.
4. Periksa dan ajukan profil untuk keputusan Direktur. Di **Payroll → PPh 21**
   pilih bulan dan tanggal acuan keputusan. Gaji pokok, paket tetap termasuk
   nihil, serta kedua keputusan BPJS harus tersedia. Periksa seluruh
   penghasilan tambahan, THR, bonus dan penyesuaian. Konfirmasi hanya jika
   komponen tambahan tanpa keputusan memang nihil. Periksa objek pajak
   pada versi master yang terikat ke keputusan asal. Status belum ditinjau
   atau tidak relevan perlu diselesaikan untuk penghasilan terkait.
5. Isi zakat wajib yang memenuhi syarat melalui HSIBS atau nol eksplisit.
   Nilai ini hanya untuk pengurang pajak. Catat bukti dan tunjangan nominal
   bila berlaku. Pilih **Hitung PPh 21**. Periksa sumber dan hasil sebelum
   menyimpan atau mengajukan. Server menghitung ulang setiap keputusan.
   Revisi profil mengharuskan pemeriksaan ulang seluruh bulan terkait.
   Perubahan sumber atau keputusan bulan terdahulu menandai hasil terkait
   dan mengeluarkannya dari rekap sampai direvisi.
6. Di **Pengaturan Mandat → Atur**, centang **Persetujuan Profil Pajak
   pribadi Direktur** (`wage.personal_tax_profile`) dan **Persetujuan PPh 21
   pribadi Direktur** (`wage.personal_pph21`) sesuai kebutuhan. Mandat
   dasar sama dengan migrasi 53. Buka **Menunggu Direktur → Tinjau usulan
   Anda → Setujui pajak pribadi**. Direktur harus menjadi pengusul sekaligus
   wajib pajak pada akun pegawai aktif. Konfirmasi dan alasan wajib diaudit.

#### Cara perhitungan dan batas penggunaan

Perencanaan sejak 2024 untuk pegawai tetap dalam negeri dengan kewajiban
subjektif sepanjang tahun, satu pemberi kerja dan satu cabang pajak.
Skema khusus, fasilitas pajak, pegawai nonaktif, pindah pemberi kerja
dan penghasilan lintas cabang memerlukan pemeriksaan terpisah. Sistem
tidak menerbitkan bukti potong atau melaporkan, membayar maupun
mengembalikan pajak aktual.

- Bruto meliputi pokok, komponen berstatus objek pajak, selisih terkait
  dan bagian lembaga JKN, JKK serta JKM. JHT dan JP pegawai menjadi
  pengurang saat rekonsiliasi. Lihat [panduan A1 DJP](https://pajak.go.id/sites/default/files/2025-12/Pembuatan%20Bukti%20Pemotongan%20PPh%20Pasal%2021-Tahunan%20A1%20%20%281%29.pdf).
- Masa biasa memakai kategori TER A, B atau C berdasarkan PTKP serta
  lapisan bruto [PP 58/2023](https://www.jdih.kemenkeu.go.id/dok/pp-58-tahun-2023).
  Proyeksi membuang pecahan rupiah pada potongan bulanan. Tunjangan
  masuk bruto. Gross-up dihitung berulang mulai dari nol hingga tunjangan
  sama dengan potongan positif. Pengembalian tidak menghasilkan tunjangan negatif.
- Masa terakhir memerlukan keputusan mutakhir semua bulan sebelumnya
  sejak bulan pertama HRIS. Biaya jabatan 5% dari bruto, maksimal Rp500.000
  per bulan kerja. Kurangi iuran, zakat yang memenuhi syarat dan PTKP.
  Bulatkan PKP ke bawah ke ribuan rupiah, hitung pajak progresif Pasal 17,
  lalu kurangi pajak sebelumnya. Lihat [PMK 168/2023](https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023/view).
- Untuk proyeksi THP, gunakan `items.allowance` sekali sebagai tambahan
  dan kurangi `total` keputusan `pph21` sekali. Total negatif berarti
  rencana pengembalian. Total profil tahunan adalah PTKP dan tidak
  memengaruhi THP secara langsung.

Uji integrasi di `tests/hris/tax-db.mjs` dijalankan melalui
`node tests/hris/ssu-db.mjs`. Uji antarmuka memakai RPC tiruan di
`tests/hris/payroll-components-browser.mjs`.

### Migrasi 54 · BPJS Kesehatan dan BPJS Ketenagakerjaan

Jalankan [54_bpjs.sql](54_bpjs.sql) setelah 53. Migrasi bisa diulang sebelum 55.
Jangan jalankan ulang 49–53 setelah memasang 54 karena batasan lama
tidak mengenal dua mandat pribadi BPJS.

#### Menyiapkan Master Komponen Payroll

Di **Tambah komponen**, pilih contoh yang diperlukan dan simpan setiap
kode dengan kategori sesuai kolom, frekuensi **Bulanan** dan metode
**Aturan khusus**. Kode dipakai untuk menghubungkan program ke penanggung.
Nama tampilan dapat disesuaikan. SQL tidak memasukkan contoh secara otomatis.

| Program | Iuran pegawai | Iuran lembaga |
|---|---|---|
| JKN | `JKN_PEG` 1% | `JKN_HSIBS` 4% |
| JHT | `JHT_PEG` 2% | `JHT_HSIBS` 3,7% |
| JP | `JP_PEG` 1% | `JP_HSIBS` 2% |
| JKK | — | `JKK_HSIBS` sesuai kelas risiko |
| JKM | — | `JKM_HSIBS` 0,3% |

Rujukan tarif umum PPU swasta untuk formula `bpjs-ppu-v1` meliputi
[Perpres 64/2020](https://peraturan.bpk.go.id/Details/136650/perpres-no-64-tahun-2020),
[penjelasan batas upah JKN dari Kementerian Keuangan](https://anggaran.kemenkeu.go.id/in/post/perpres-64-2020-upaya-pemerintah-perbaiki-sistem-jaminan-kesehatan-nasional)
dan [iuran penerima upah BPJS Ketenagakerjaan](https://www.bpjsketenagakerjaan.go.id/penerima-upah.html).
JKP dicatat sebagai status. Tidak ada tambahan tagihan pada kedua porsi
karena sumber pendanaannya mencakup pemerintah dan rekomposisi JKK
sesuai [PP 6/2025](https://www.bpjsketenagakerjaan.go.id/assets/uploads/peraturan/PP_Nomor_6_Tahun_2025.pdf).

#### Alur TU dan Direktur

1. Pilih **Payroll → BPJS Kesehatan** atau **BPJS Ketenagakerjaan**.
   Satu rencana per skema, pegawai dan bulan, termasuk lintas cabang.
   Pilih cabang keputusan gaji dan tanggal acuan dalam bulan iuran.
2. Tentukan status tiap program secara eksplisit. Masukkan rujukan
   kepesertaan, edaran, alasan pengecualian dan hasil verifikasi TU.
   Hindari NIK dan nomor kartu. Tidak ikut seluruh program menghasilkan
   keputusan nihil yang tetap memerlukan bukti dan persetujuan.
3. Untuk peserta aktif, server mengambil pokok dan tunjangan tetap
   disetujui pada tanggal acuan. Jika tidak ada tunjangan, tetapkan
   paket Rp0. Versi master tiap tunjangan tetap harus berstatus **Ya**
   untuk dasar BPJS terkait. Jika ada ketidaksesuaian, periksa kebijakan
   dan keputusan asal. Mengubah master saja tidak mengubah keputusan lama.
4. JKN memakai minimum wilayah SSU tahun iuran dan plafon Rp12 juta.
   Pastikan wilayah dan nilai minimum cocok dengan dasar JKN pekerja.
   Untuk JP, isi plafon upah sesuai edaran bulan tersebut. Untuk JKK,
   pilih kelas terdaftar dari sangat rendah hingga sangat tinggi
   (0,24%, 0,54%, 0,89%, 1,27% atau 1,74%). Tidak ada pilihan risiko
   atau plafon JP bawaan. TU memeriksa kesesuaian antarskema dan
   persyaratan kepesertaan tiap program, termasuk JKP.
5. Klik **Hitung iuran**. Periksa dasar, tarif, revisi komponen dan
   kedua porsi. Pembulatan per baris hingga dua desimal untuk proyeksi.
   Simpan draf atau ajukan. Saat persetujuan, server menghitung ulang.
   Sumber berubah memerlukan pemeriksaan ulang. Keputusan yang sudah
   disetujui dengan sumber berubah ditandai dan dikeluarkan dari subtotal.
   Revisi memerlukan alasan dan menggantikan seluruh versi pada bulan itu.
6. Di **Pengaturan Mandat → Atur**, aktifkan secara terpisah
   **Persetujuan BPJS Kesehatan pribadi Direktur** (`wage.personal_health`)
   dan **Persetujuan BPJS Ketenagakerjaan pribadi Direktur**
   (`wage.personal_employment`). Prasyarat sama dengan 53. Direktur
   harus menjadi pengusul dan peserta dengan akun aktif. Pilih
   **Menunggu Direktur → Tinjau usulan Anda → Setujui iuran pribadi**,
   tulis alasan lalu konfirmasi. Mandat, waktu, alasan dan akun diaudit.

Untuk proyeksi THP gunakan hanya `items.employee` sebagai potongan.
Tambahkan hanya `items.employer` ke biaya lembaga. Kolom `total` adalah
jumlah keduanya. Periksa tarif untuk periode terkait sebelum digunakan.
Modul mencakup rencana bulanan standar tanpa tambahan keluarga JKN,
keringanan khusus, perubahan otomatis di tengah bulan, pelaporan,
pendaftaran maupun pembayaran. Uji integrasi di `tests/hris/bpjs-db.mjs`
dijalankan melalui `node tests/hris/ssu-db.mjs`.

### Migrasi 53 · Prorata, Rapel & Koreksi

Jalankan [53_payroll_adjustments.sql](53_payroll_adjustments.sql) setelah 52.
Migrasi 53 bisa diulang sebelum memasang 54. Sesudah 53 jangan ulangi migrasi 49–52 karena
daftar mandat lama tidak mencakup `wage.personal_adjustment`.

1. Buka **Payroll → Prorata, Rapel & Koreksi**. Pilih bulan rencana,
   cabang dan pegawai aktif. Klik **Buat usulan**. Untuk setiap baris,
   tentukan jenis, bulan asal dan komponen. Bulan asal tidak boleh
   melampaui bulan rencana. Beberapa bulan rapel dapat diajukan sekaligus.
2. Sumber hanya keputusan HRIS yang disetujui di cabang pegawai tersebut.
   Gaji pokok memakai SSU (`@SSU`). Tunjangan tetap memakai rincian
   keputusan yang berlaku. Deklarasi SSU atau total lama tanpa rincian
   tidak cukup. Tunjangan tidak tetap, honorarium, lembur dan insentif
   atau bonus memakai keputusan bulan hak. THR memakai bulan rencana
   bayar. Kegiatan dengan kode yang sama dijumlahkan per keputusan.
   Versi Master Komponen Payroll mengikuti keputusan asal, termasuk
   versi historis yang kemudian diarsipkan.
3. **Prorata** tersedia untuk pokok dengan dasar kebijakan terdokumentasi,
   serta tunjangan, honor dan bonus bulanan jika semua versi terkait
   memiliki **Dihitung prorata → Ya**. Periksa agar hak berbasis volume
   belum dikurangi menurut hari. THR dan lembur dihitung di modul asal.
   Pilih hari kalender (pembagi aktual bulan asal) atau hari kerja
   (pembagi diisi TU). Masukkan hari hak tiap masa berlaku, termasuk
   nol bila sudah dipastikan. Untuk pergantian tugas, pilih nominal
   pembanding yang sudah diperhitungkan. Jumlahkan nominal bulanan
   dikali hari hak tiap bagian, bagi dengan pembagi, lalu bulatkan
   sekali hingga dua desimal. TU memeriksa jumlah hari dan dokumen.
   HRIS tidak menarik jadwal atau absensi HIBRO.
4. **Rapel** menambah kekurangan bulan terdahulu. **Koreksi** dapat
   menambah atau mengurangi hak. Masukkan hak akhir sesuai dokumen,
   minimal nol. Semua jenis memakai selisih hak akhir dikurangi
   pembanding. Isi alasan serta rujukan bukti tiap baris dan dasar
   usulan. TU perlu memeriksa dasar pengurangan, aturan rangkap dan
   penyesuaian yang mungkin sudah diperhitungkan di modul lain.
5. Simpan draf atau ajukan. Revisi mengganti seluruh keputusan bulan
   rencana setelah disetujui dan memerlukan alasan tersendiri. Satu kode
   dan bulan asal hanya boleh masuk sekali per pegawai lintas cabang
   dan bulan rencana. Jika perlu membatalkan semua baris, ajukan revisi
   dengan konfirmasi tanpa penyesuaian. Total bersih nol juga dapat
   berasal dari beberapa baris yang saling menutup.
6. Untuk persetujuan pribadi, di **Pengaturan Mandat → Atur**, centang
   **Persetujuan Prorata, Rapel & Koreksi pribadi Direktur** untuk akun
   Direktur dan simpan. Mandat baru tidak diberikan otomatis. Diperlukan
   `policy.manage`, `policy.decide`, `policy.self_approve` dan `wage.decide`
   di lembaga serta `wage.nominal.read` dan `wage.draft` untuk cabang.
   Buka **Menunggu Direktur → Tinjau usulan Anda → Setujui penghasilan pribadi**.
   Isi alasan lalu pilih **Konfirmasi persetujuan pribadi**. Server
   memeriksa akun pegawai aktif, pengusul sekaligus penerima, ID mandat,
   revisi dan keputusan asal. Audit mencatat pelaku, waktu, mandat dan
   alasan. Untuk pegawai lain berlaku pengecualian Direktur dari 46.
   Pengusul tidak dapat mengembalikan usulannya sendiri.

Rekap berisi selisih keputusan aktif per bulan rencana. Jika sumber berubah
sebelum persetujuan, pemutus lain harus mengembalikan usulan untuk diperiksa.
Jika berubah setelah persetujuan, keputusan ditandai dan dikeluarkan dari
subtotal sampai direvisi. Riwayat menyimpan bukti asal. Saat membuat proyeksi
THP kelak, gunakan selisih sekali saja dan petakan ke komponen asal.
Perubahan permanen mengikuti modul asal. Penguncian periode, perhitungan
pajak, iuran, validasi gabungan potongan dan pembayaran belum termasuk.

Uji lokal menggunakan `npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs` dengan data tiruan.

### Migrasi 52 · Persetujuan insentif dan bonus pribadi Direktur

Jalankan [52_personal_bonus.sql](52_personal_bonus.sql) setelah 48 dan 51.
Jika 51 sudah terpasang dan 48 belum, pasang 48 lalu 52. Migrasi 52 dapat
diulang. Jangan ulangi 49–51 sesudahnya karena batasan lama tidak mengenal
mandat ini. Jika sudah memasang 53, jangan ulangi 48 atau 52.

1. Di **Pengaturan Mandat → Atur**, pengelola memilih akun Direktur,
   mencentang **Persetujuan Insentif & Bonus pribadi Direktur**, menyimpan
   dan mengonfirmasi. Mandat `wage.personal_bonus` awalnya nonaktif.
   Mandat dasar Direktur dan izin gaji cabang tetap diperlukan.
2. Buka **Insentif & Bonus → Menunggu Direktur → Tinjau usulan Anda**.
   Periksa seluruh rincian insentif dan bonus untuk pegawai, cabang dan
   bulan tersebut. Keputusan berlaku untuk seluruh usulan. Pilih
   **Setujui penghasilan pribadi**, isi alasan, lalu pilih
   **Konfirmasi persetujuan pribadi**.
3. Tindakan `approve_personal` mengirim ID mandat melalui `p_items`
   berbentuk `{"grantId":"<uuid>"}`. Server memeriksa tautan pegawai
   aktif, pengusul sekaligus penerima, izin, revisi dan rincian tersimpan.
   Audit mencatat akun, waktu, mandat dan alasan persetujuan. Alasan
   koreksi tersimpan terpisah.

### Migrasi 51 · Persetujuan lembur dan THR pribadi Direktur

Jalankan [51_personal_overtime_thr.sql](51_personal_overtime_thr.sql)
sesudah 47 dan 50. Migrasi ini bisa diulang dan tidak bergantung pada 48.
Jangan ulangi 49 atau 50 setelah 51 karena cakupan mandat sudah bertambah.
Jika 47 dijalankan ulang, ulangi 51 terakhir.

1. Di **Pengaturan Mandat → Atur**, pilih akun Direktur. Centang
   **Persetujuan lembur pribadi Direktur** atau **Persetujuan THR Keagamaan
   pribadi Direktur** sesuai kebutuhan. Simpan dan konfirmasi. Masing-masing
   nonaktif secara bawaan. Mandat dasar dari 47 tetap diperlukan.
2. Muat ulang periode terkait. Pilih **Menunggu Direktur → Tinjau usulan Anda
   → Setujui penghasilan pribadi**. Periksa nominal dan bukti, isi alasan
   lalu pilih **Konfirmasi persetujuan pribadi**.
3. Server memeriksa bahwa akun aktif adalah pengusul sekaligus penerima.
   Untuk tindakan `approve_personal`, ID mandat dikirim sebagai
   `{"grantId":"<uuid>"}` pada `p_items` untuk lembur atau `p_input`
   untuk THR. Server menghitung ulang dari rincian usulan terkunci.
   Audit menyimpan ID mandat, alasan persetujuan, akun dan waktu keputusan.
   Alasan koreksi tetap terpisah.

### Migrasi 50 · Persetujuan tunjangan dan honorarium pribadi Direktur

Jalankan [50_personal_payroll.sql](50_personal_payroll.sql) setelah 46 dan
49. Migrasi ini bisa diulang dan tidak bergantung pada 48. Setelah memasang
50, jangan jalankan ulang 49 karena batasan lama hanya mengenal gaji pokok.

1. Di **Pengaturan Mandat → Atur**, pengelola dengan `access.manage` memilih
   akun Direktur dan mencentang komponen pribadi sesuai kebutuhan.
   Tunjangan tetap memakai `wage.personal_fixed`, tunjangan tidak tetap
   `wage.personal_variable`, dan honorarium `wage.personal_honor`.
   Semuanya nonaktif secara bawaan. Mandat dasar migrasi 46 tetap diperlukan.
   Mandat pribadi gaji pokok terpisah. Simpan perubahan dan konfirmasi.
2. Muat ulang modul terkait. Di **Menunggu Direktur**, pilih **Tinjau usulan
   Anda → Setujui penghasilan pribadi**. Periksa nominal dan bukti, masukkan
   alasan lalu pilih **Konfirmasi persetujuan pribadi**. Pengusul harus
   sekaligus menjadi penerima dengan tautan HIBRO aktif.
3. Tindakan `approve_personal` hanya menerima ID mandat melalui
   `p_items` berbentuk `{"grantId":"<uuid>"}`. Rincian nominal diambil dari
   usulan yang dikunci. Audit menyimpan ID mandat, alasan, akun dan waktu
   keputusan. Pencabutan `policy.self_approve` atau `wage.decide` juga
   mencabut mandat pribadi. Lembur, THR, insentif dan bonus tetap terpisah.

### Migrasi 49 · Persetujuan gaji pokok pribadi Direktur

Jalankan [49_ssu_personal_salary.sql](49_ssu_personal_salary.sql) sesudah
45. Migrasi tidak bergantung pada 48. Hanya ulangi sebelum memasang 50.

1. Pengelola dengan `access.manage` membuka **Pengaturan Mandat → Atur**.
   Pada akun Direktur dengan mandat migrasi 45, centang **Persetujuan gaji
   pokok pribadi Direktur**, simpan dan konfirmasi. Mandat ini nonaktif
   secara bawaan. Pengelola yang juga Direktur bisa memilih akunnya sendiri.
2. Buka **Persetujuan Gaji Pokok → Tinjau usulan Anda**. Hanya usulan
   Direktur untuk gaji pokoknya sendiri yang memenuhi syarat. Periksa nominal,
   isi alasan persetujuan terpisah dari alasan selisih, lalu pilih
   **Setujui gaji pribadi** dan konfirmasi. Validasi penetapan tetap berlaku.
3. RPC `hris_ssu_approve_personal_salary` memeriksa ID mandat aktif, akun
   HIBRO dan pegawai aktif, pengusul, penerima dan izin cabang. Audit
   `hris_ssu_salary_exceptions` menyimpan `personal=true`, keputusan, aktor,
   mandat, waktu dan alasan. Mencabut `wage.decide` atau `policy.self_approve`
   ikut mencabut `wage.personal_approve`. Komponen payroll lain tetap terpisah.

### Migrasi 48 · Insentif & Bonus

Jalankan [48_incentives_bonuses.sql](48_incentives_bonuses.sql) sesudah
47. Migrasi dapat diulang. Tidak ada penambahan mandat, tarif atau hak
pegawai secara otomatis.

1. Di **Master Komponen Payroll**, pilih kategori **Insentif dan bonus**
   (`bonus`). Gunakan kode terpisah untuk tiap program. Contoh pembinaan
   santri, mutu layanan dan bonus tahunan hanya mengisi sebagian formulir.
   Tetapkan frekuensi, metode, syarat penerima, sumber dan izin rangkap
   sesuai kebijakan HSIBS.
2. Buka **Payroll → Insentif & Bonus**, pilih bulan hak dan cabang, cari
   pegawai lalu pilih **Buat usulan**. Gunakan tanggal acuan dalam bulan
   hak setelah periode penilaian selesai atau tepat pada hari terakhirnya.
   Periode penilaian boleh melintasi bulan dan tahun. Gunakan komponen
   aktif yang berlaku pada tanggal acuan.
3. Pilih jenis penghasilan per baris. Untuk **Insentif**, catat rujukan
   kebijakan, jabatan atau pekerjaan, kriteria, hasil dan bukti capaian.
   Untuk **Bonus** atas keuntungan, periksa dahulu kesesuaian bagi lembaga
   dan penerima. Pilih perjanjian kerja, peraturan perusahaan atau
   perjanjian kerja bersama. Cantumkan nomor dokumen, kriteria dan
   rujukan bukti keuangan. Penentuan jenis dilakukan oleh TU karena
   master menggabungkan keduanya. Jangan sertakan data pribadi santri.
   TU memeriksa substansi bukti serta potensi pembayaran ganda melalui
   tunjangan, honorarium, lembur atau THR. Tidak ada penarikan OKR,
   absensi, jadwal atau upah berjalan HIBRO.
4. Nominal dan aturan khusus memakai hasil sesuai dokumen. Metode satuan
   memakai kuantitas × tarif. Persentase memakai pokok yang sudah
   disetujui pada tanggal acuan di cabang itu. Perhitungan dibulatkan ke
   dua desimal per baris dan diulang di server. Konfirmasi tanpa insentif
   dan bonus hanya untuk Rp0 yang sudah diperiksa.
5. Kontrol aplikasi berlaku per pegawai lintas cabang. Satu kode bulanan
   hanya sekali per bulan hak, tahunan sekali per tahun kalender hak,
   sekali bayar per referensi unik. Untuk kode berulang, rentang penilaian
   yang sama persis tidak dapat dipakai kembali di bulan lain. Gunakan
   referensi konsisten. Pada bulan hak atau periode penilaian yang sama,
   referensi sama memerlukan kode dan kriteria berbeda serta izin rangkap
   **Ya** pada kedua komponen. Untuk sekali bayar, pemeriksaan referensi
   berlaku lintas waktu. Pemeriksaan mencakup usulan menunggu keputusan
   dan keputusan aktif. Periode yang hanya beririsan perlu diperiksa TU.
6. Simpan draf atau ajukan. Di **Menunggu Direktur**, pemutus dapat
   menyetujui atau mengembalikan dengan alasan. Direktur yang mengajukan
   untuk pegawai lain memakai **Tinjau usulan Anda → Setujui usulan
   sendiri**, isi alasan lalu konfirmasi. Mandat dan pengaman mengikuti
   migrasi 45–46. Untuk penghasilan pribadi Direktur lihat migrasi 52.
   Alasan persetujuan dan koreksi dicatat terpisah dalam audit. Koreksi
   mengganti paket pegawai per cabang dan bulan setelah disetujui.
   **Rekap disetujui** menampilkan rincian serta subtotal per jenis sesuai
   filter. Modul tidak menghitung pajak, THP atau menjalankan transfer.

RPC `hris_bonus_workspace` dan `hris_bonus_action` mengakses
`hris_bonus_plans` dengan pemeriksaan sesi, mandat dan cabang. RLS aktif.
Klien tidak memiliki akses langsung ke tabel, view dan fungsi hitung.
Uji lokal melalui `npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs`.

Dasar pembedaan jenis mengacu pada [PP 36/2021 Pasal 8, 10 dan 11](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724)
beserta perubahannya. Aturan frekuensi dan pemeriksaan duplikasi di atas
adalah kontrol aplikasi. Tidak ada asumsi bahwa HSIBS memiliki keuntungan
atau program bonus yang sudah disahkan.

### Migrasi 47 · Pengecualian Direktur untuk Lembur dan THR Keagamaan

Jalankan [47_overtime_thr_director_exception.sql](47_overtime_thr_director_exception.sql)
setelah 43–46 tersedia. Jika sudah menjalankan 45 dan 46 langsung setelah
42, pasang [43_overtime.sql](43_overtime.sql) dan [44_thr.sql](44_thr.sql)
terlebih dahulu jika belum ada. Tidak perlu mengulang 45 dan 46. Migrasi
47 dapat diulang. Jika menjalankan ulang 43 atau 44, ulangi 47 setelahnya
karena definisi RPC lama akan menggantikan perubahan di 47.

1. Di **Lembur** atau **THR Keagamaan**, pilih periode dan muat ulang.
   Buka **Menunggu Direktur → Tinjau usulan Anda → Setujui usulan sendiri**.
   Periksa rincian, isi alasan dan pilih **Konfirmasi persetujuan sendiri**.
   Usulan yang masih menunggu tetap bisa ditinjau.
2. Mandat sama seperti migrasi 45–46. Tindakan `approve_self` memeriksa
   pengusul, penerima, mandat aktif dan revisi. Pengusul tidak boleh
   mengembalikan usulannya. Untuk penghasilan pribadi Direktur gunakan
   mandat khusus migrasi 51. Jalur biasa tetap digunakan untuk usulan orang lain.
3. Server menghitung ulang dari rincian tersimpan. Pemeriksaan batas jam
   lintas periode, dasar upah, H-7, masa kerja dan kelayakan THR tetap
   berlaku. Alasan persetujuan, identitas Direktur dan ID mandat ikut
   tercatat dalam audit tanpa menimpa alasan koreksi.

Uji lokal dengan `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs`.

### Migrasi 46 · Pengecualian Direktur untuk tunjangan dan honorarium

Jalankan [46_payroll_director_exception.sql](46_payroll_director_exception.sql)
setelah 40–42 dan 45. Tidak memerlukan 43–44. Migrasi dapat diulang dan
tidak memberikan mandat baru. Kombinasi mandat Direktur yang sudah aktif
pada migrasi 45 kini juga berlaku di **Tunjangan Tetap**, **Tunjangan Tidak
Tetap** dan **Honorarium & Penghasilan Tambahan**.

1. Di modul terkait, muat ulang dan buka **Menunggu Direktur**. Pilih
   **Tinjau usulan Anda**, periksa rincian, klik **Setujui usulan sendiri**,
   isi alasan, lalu pilih **Konfirmasi persetujuan sendiri**. Usulan lama
   yang masih menunggu dapat diproses jika data acuannya masih valid.
2. Tindakan `approve_self` pada RPC masing-masing mengunci usulan dan
   mandat, memeriksa pengusul, identitas penerima, cakupan cabang, revisi
   dan perhitungan. Mandat yang dibutuhkan sama seperti migrasi 45.
   Pengusul tidak dapat mengembalikan usulan sendiri. Untuk penghasilan
   pribadi Direktur gunakan jalur terpisah di migrasi 50.
3. Alasan khusus dan ID mandat disimpan pada keputusan dan ikut dalam
   audit. Riwayat menandai persetujuan oleh pengusul. Alasan terlihat
   bagi pemegang mandat keputusan atau akun yang menyetujui selama
   memiliki akses nominal cabang. Alasan koreksi tetap disimpan terpisah.
   Lihat migrasi 47 untuk Lembur dan THR Keagamaan.

Uji lokal melalui `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs`.

### Migrasi 45 · Persetujuan gaji pokok yang diajukan Direktur

Jalankan [45_ssu_salary_exception.sql](45_ssu_salary_exception.sql)
langsung setelah 42 atau sesudah 43–44. Migrasi dapat diulang dan tidak
memberikan mandat baru. Migrasi 43 dan 44 tetap dapat dipasang belakangan.

1. Periksa **Pengaturan Mandat → Pengecualian Direktur** dari migrasi 38.
   Satu akun dengan `policy.manage`, `policy.decide` dan `policy.self_approve`
   juga perlu `wage.decide`, `wage.nominal.read` dan `wage.draft` untuk
   cabang usulan. Setelah migrasi 45, kombinasi mandat yang sudah aktif
   tersebut juga berlaku bagi persetujuan khusus ini.
2. Buka **Struktur & Skala Upah → Persetujuan Gaji Pokok**, muat ulang,
   pilih **Tinjau usulan Anda**. Periksa nominal dan dasar upah, isi alasan,
   pilih **Setujui usulan sendiri** dan konfirmasi. Usulan yang sudah
   menunggu dapat dipakai selama acuannya masih sah.
3. RPC `hris_ssu_approve_own_salary` mencatat alasan, aktor, waktu dan ID
   mandat di `hris_ssu_salary_exceptions` dan audit. RPC penetapan lama
   memeriksa kembali kebijakan, minimum, tunjangan dan histori. Kegagalan
   membatalkan transaksi. Pengusul tetap tidak bisa mengembalikan usulan
   sendiri. Untuk gaji pribadi Direktur lihat mandat terpisah di migrasi 49.
   Lihat migrasi 46 untuk pengecualian pada tunjangan dan honorarium.

### Migrasi 44 · THR Keagamaan

Jalankan [44_thr.sql](44_thr.sql) setelah 43. Migrasi dapat diulang.
Tidak ada tarif, kalender, agama, penerima atau keputusan bawaan.

1. Gunakan komponen tahunan kategori `thr` di **Master Komponen Payroll**.
   Prakisi **THR keagamaan** memakai metode aturan khusus. Semua komponen
   kategori ini memakai perhitungan THR di server. Pilih versi aktif yang
   berlaku pada hari raya.
2. Buka **Payroll → THR Keagamaan**. Tahun mengikuti tanggal hari raya.
   Pilih cabang dan pegawai. Pastikan hari raya yang sesuai atau kesepakatan
   tertulis, tanggal resmi, dasar usulan dan rencana bayar penuh paling
   lambat H-7 kalender. Jadwal setelah H-7 hanya dapat disimpan sebagai
   draf untuk ditindaklanjuti. H-7 yang sudah lewat ditandai, tanpa
   menyimpulkan apakah pegawai sudah dibayar. Rekap keputusan mengikuti
   bulan rencana bayar, termasuk lintas tahun, untuk kejadian yang dipilih.
3. Tanggal awal dari `kepegawaian.tanggal_awal_masuk` HIBRO harus
   dikonfirmasi sebagai awal kerja berkelanjutan. Jika berbeda atau
   kosong, cantumkan bukti. Periksa mutasi, masa kerja yang berlanjut
   dan apakah THR sudah diterima dari pemberi kerja sebelumnya.
   HRIS memblokir usulan ganda lintas kode dan cabang. Pilih kejadian
   **Kedua** hanya jika hari raya yang sama jatuh dua kali pada tahun itu,
   sesudah keputusan pertama dan dengan rujukan resmi. Pengelola perlu
   mandat baca nominal di cabang keputusan pertama. Hari kedua dalam
   satu perayaan tidak termasuk. TU dan Direktur memverifikasi kalender.
4. PKWTT yang mengalami PHK oleh pemberi kerja sejak H-30 dalam tahun
   yang sama memerlukan tanggal dan bukti PHK. PKWT berakhir sebelum
   hari raya, kasus PHK lainnya dan masa kerja di bawah sebulan perlu
   ditinjau terpisah. Tidak dibuat penetapan nol otomatis. Pegawai
   nonaktif hanya muncul jika masih memiliki relasi cabang HIBRO dan
   riwayat keputusan pokok HRIS yang beririsan dengan periode pemeriksaan.
   Periksa terpisah pegawai yang tidak terjangkau daftar ini.
5. Tanggal acuan untuk masa kerja dan keputusan upah bulanan adalah
   hari raya atau tanggal PHK yang lebih awal. HRIS memakai pokok dan
   tunjangan tetap disetujui di cabang itu, termasuk penetapan eksplisit
   Rp0 bila tanpa tunjangan. Untuk harian lepas, masukkan rata-rata upah
   12 bulan terakhir sebelum hari raya atau selama masa kerja bila lebih
   singkat. Untuk satuan hasil gunakan rata-rata 12 bulan terakhir.
   Riwayat satuan hasil kurang dari 12 bulan memerlukan tinjauan tersendiri.
   TU memeriksa rekap, memasukkan rata-rata dan menyebutkan dokumen sumber.
   Tidak ada pembacaan upah berjalan atau absensi HIBRO.
6. **Hitung THR** memanggil server. Hak dasar untuk 12 bulan atau lebih
   adalah satu bulan upah. Mulai satu bulan sampai sebelum 12 bulan,
   HRIS menghitung masa kerja dalam bulan ÷ 12 × upah sebulan. Sebagai
   asumsi perencanaan, hitung bulan kalender dari tanggal awal, gunakan
   hari terakhir bila tanggal tersebut tidak ada, lalu tambahkan sisa
   hari dibagi jarak hari menuju ulang bulan berikutnya. Pembulatan dua
   desimal dilakukan di akhir. Metode pecahan bulan dan tanggal acuan
   perlu dicocokkan dengan kebijakan HSIBS. Masukkan selisih positif
   beserta dasar tertulis bila perjanjian, peraturan atau kebiasaan
   lembaga lebih menguntungkan.
7. Simpan draf atau ajukan. Direktur dapat mengembalikan dengan alasan
   atau menetapkan. Koreksi memerlukan alasan dan menjaga riwayat.
   Perubahan sumber setelah persetujuan memerlukan koreksi manual.
   Nominal merupakan THR bruto. Penetapan tidak memproses pajak,
   transfer, konfirmasi pembayaran atau THP.

RPC `hris_thr_workspace` dan `hris_thr_action` memeriksa sesi dan mandat
`wage.nominal.read` sesuai cabang, `wage.draft` untuk pengelola dan
`wage.decide` untuk Direktur tanpa konflik kepentingan. Perhitungan
diulang saat menyimpan, mengajukan dan menyetujui. Tabel, view dan
fungsi internal ditutup dari akses langsung klien. Uji dengan `npm test`,
`node tests/hris/ssu-db.mjs` dan `node tests/hris/payroll-components-browser.mjs`.

Rujukan [UU 27/2026 Pasal 134 dan 310](https://jdih.kemnaker.go.id/peraturan/detail/3126),
[PP 36/2021 Pasal 8–9](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724)
beserta perubahannya dan [Permenaker 6/2016 Pasal 2–8](https://jdih.kemnaker.go.id/peraturan/detail/1207/peraturan-menteri-ketenagakerjaan-nomor-6-tahun-2016).
[SE THR 2026](https://jdih.kemnaker.go.id/asset/data_puu/2026senaker003.pdf)
adalah panduan pelaksanaan tahun 2026. Periksa edaran tahun terkait,
terutama sebelum memakai dasar rata-rata satuan hasil di tahun lain.

### Migrasi 43 · Lembur

Jalankan [43_overtime.sql](43_overtime.sql) setelah 42. Migrasi dapat diulang.
Tidak ada tarif, mandat, penetapan atau contoh yang langsung diaktifkan.

1. Di **Master Komponen Payroll**, gunakan contoh **Upah lembur** atau
   komponen aktif kategori `overtime` per jam atau aturan khusus, bulanan
   atau sekali bayar. Keduanya memakai rumus di bawah. Periksa tanggal
   berlaku, syarat penerima dan ketentuan rangkap pada master.
2. Buka **Payroll → Lembur**, pilih bulan hak dan cabang, lalu **Buat usulan**.
   Gunakan untuk pegawai bulanan dengan pola umum 40 jam per minggu, mulai
   28 Oktober 2026. Periksa jadwal, kelayakan dan bukti secara manual.
   Tambahan JP, piket, jaga malam asrama atau kegiatan santri bisa termasuk
   tugas rutin atau honor. TU perlu memeriksa hak dan mencegah pencatatan
   ganda dengan komponen lain. Tidak ada penarikan jadwal atau absensi HIBRO.
3. Pilih pola 5 atau 6 hari dan jenis hari berdasarkan jadwal pegawai.
   Periksa kalender dan dasar kerja hari libur resmi sesuai Pasal 125.
   Catat semua rentang lembur bersih berurutan dalam satu tanggal. Pisahkan
   waktu istirahat dan pecah tugas lintas tanggal pada 24:00 / 00:00.
   Isi tugas, rujukan perintah tertulis/digital dan bukti persetujuan
   pegawai. HRIS menyimpan referensi, tanpa menerbitkan atau menandatangani
   surat. Verifikasi jeda 30 menit setelah 4 jam kerja terus-menerus termasuk
   jam normal. Periksa perlindungan kerja malam dan konsumsi minimal
   1.400 kkal saat lembur mencapai 4 jam, tanpa penggantian uang.
4. Upah satu jam memakai (pokok + tunjangan tetap) ÷ 173 dari keputusan
   HRIS di cabang pada tanggal tugas. Tunjangan tetap Rp0 juga harus
   disetujui. Tarif dihitung per menit dengan pembulatan ke dua desimal
   sekali per tanggal. Pratinjau juga menampilkan tarif sejam yang dibulatkan.

   | Jenis hari | Pengali |
   | --- | --- |
   | Kerja biasa | Jam pertama ×1,5 lalu ×2 |
   | Istirahat atau libur, 5 hari | Jam 1–8 ×2, jam 9 ×3, jam 10–12 ×4 |
   | Istirahat atau libur, 6 hari | Jam 1–7 ×2, jam 8 ×3, jam 9–11 ×4 |
   | Libur resmi pada hari terpendek, 6 hari | Jam 1–5 ×2, jam 6 ×3, jam 7–9 ×4 |

5. Pengajuan dan persetujuan memakai batas umum 4 jam per hari dan
   18 jam per minggu. Senin–Minggu adalah pengelompokan teknis. Penjelasan
   Pasal 116 ayat (1) huruf c mencakup hari istirahat dan libur, sedangkan
   PP 35/2021 Pasal 26 ayat (2) mengecualikannya. Sebagai kontrol konservatif
   atas rencana, HRIS memasukkan semua hari dalam batas umum. Simpan draf
   untuk meninjau durasi berlebih tanpa memangkas estimasi. Jam di luar
   jenjang tarif libur dan pekerjaan dengan aturan khusus memerlukan
   penanganan tersendiri. Jangan gunakan batas ini untuk mengurangi hak
   pembayaran atas kerja aktual.
6. Server memeriksa tanggal ganda dan total minggu pegawai lintas cabang
   dan bulan, termasuk usulan menunggu Direktur. Koreksi yang masih menunggu
   dan keputusan lama dihitung dengan mengambil durasi mingguan terbesar
   dari keduanya. Koreksi mengganti seluruh bulan di cabang itu setelah
   disetujui. Pilih Rp0 secara eksplisit jika dipastikan tanpa lembur.
   Riwayat menyimpan rincian dan versi rumus `uu27-2026-v1`. Perubahan
   retroaktif dasar upah setelah persetujuan memerlukan koreksi manual.
   Modul ini tidak menjalankan pembayaran atau menghitung THP.

RPC `hris_overtime_workspace` dan `hris_overtime_action` memerlukan sesi
terverifikasi dan `wage.nominal.read`. Pengelola perlu `wage.draft` sesuai
cabang, Direktur perlu `wage.decide` dan bebas konflik. RLS aktif dan
akses langsung klien ke tabel, view dan fungsi hitung ditutup. Jalankan
`npm test`, `node tests/hris/ssu-db.mjs` dan
`node tests/hris/payroll-components-browser.mjs` untuk uji lokal.

Rujukan [UU 27/2026](https://jdih.kemnaker.go.id/peraturan/detail/3126)
Pasal 114–118, 125, 310 dan 313 berikut penjelasan Pasal 116, serta
[PP 35/2021](https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf)
Pasal 26, 28 dan 29 sepanjang masih sesuai.

### Migrasi 42 · Honorarium & Penghasilan Tambahan

Jalankan [42_honoraria.sql](42_honoraria.sql) setelah 41. Migrasi dapat
diulang dan tidak menambahkan tarif, mandat atau penetapan contoh. Halaman
**Payroll → Honorarium & Penghasilan Tambahan** menggunakan kategori master
`honor`. Kode lama untuk honorarium tetap dapat digunakan. Lembur, bonus,
THR dan tunjangan memiliki kategori terpisah.

1. Pengelola memilih atau membuat komponen di Master Komponen Payroll.
   Contoh prakisi meliputi kelebihan JP, guru pengganti, pembimbing dan
   penguji tahfidz, kepanitiaan serta pendamping kegiatan santri. Periksa
   metode, frekuensi, syarat dan izin rangkap sesuai kebijakan HSIBS.
2. Pilih bulan hak dan cabang, cari pegawai lalu klik **Buat usulan**.
   Setiap baris memerlukan komponen yang berlaku pada tanggal penugasan,
   referensi kegiatan dan uraian tugas. Gunakan referensi konsisten di
   semua cabang. Masukkan dasar penugasan dan tarif untuk paket bulan ini.
   TU memeriksa bukti, syarat penerima, bagian tugas yang sudah dibayar
   melalui komponen lain dan jumlah JP di luar beban reguler. HRIS tidak
   menarik absensi atau jadwal HIBRO.
3. Gunakan kuantitas × tarif untuk JP, jam, kegiatan, hari atau shift.
   Persentase mengacu pada gaji pokok disetujui pada tanggal penugasan di
   cabang tersebut. Nominal dan aturan khusus memakai hasil akhir dari
   dokumen. Tiap baris dibulatkan ke dua desimal. Tidak ada penyalinan
   otomatis ke bulan berikutnya. Konfirmasi Rp0 hanya jika tidak ada honor.
4. Dalam satu bulan, satu pegawai tidak bisa memperoleh kode atau tugas
   yang sama dua kali untuk referensi yang sama, termasuk lintas cabang.
   Dua peran pada referensi yang sama memerlukan kode dan uraian tugas
   berbeda dengan izin rangkap **Ya** pada kedua versi master. Untuk
   kegiatan sekali bayar, pemeriksaan referensi juga mencakup bulan lain.
   Kode tahunan hanya dapat disetujui sekali per pegawai per tahun kalender.
5. Mandat `wage.nominal.read` diperlukan di cabang terkait. Pengusul juga
   memerlukan `wage.draft`, pemutus memerlukan `wage.decide` tingkat lembaga.
   **Menunggu Direktur** menampilkan paket usulan. Pengusul dan penerima
   tidak dapat memutuskan melalui alur biasa. Lihat pengecualian pengusul
   pada migrasi 46. Pengembalian dan koreksi memerlukan alasan.
   Koreksi memuat seluruh rincian pengganti untuk pegawai, cabang dan bulan
   tersebut. Keputusan sebelumnya berlaku sampai koreksi disetujui.
6. **Penugasan disetujui** memuat rincian, subtotal dan pencarian kegiatan.
   Klik nominal untuk membuka bukti dan versi komponen. **Riwayat** memuat
   keputusan lama termasuk yang digantikan. Belum ada transfer, perhitungan
   pajak, atau THP. Honor tidak mengubah pemeriksaan minimum SSU.

RPC `hris_honor_workspace` dan `hris_honor_action` mengakses
`hris_honoraria` sesuai mandat. Akses langsung klien ke tabel, view dan
fungsi hitung internal ditutup. Uji lokal dengan `npm test`,
`node tests/hris/ssu-db.mjs` dan `node tests/hris/payroll-components-browser.mjs`.
Lihat [riset alur payroll](../../docs/RISET-PAYROLL-INDONESIA.md).

### Migrasi 41 · Tunjangan Tidak Tetap

Jalankan [41_variable_allowances.sql](41_variable_allowances.sql) setelah
40. Skrip dapat diulang, tidak memberi mandat atau menambah tarif. Buka
**Payroll → Tunjangan Tidak Tetap**. Modul ini memakai [riset payroll
Indonesia](../../docs/RISET-PAYROLL-INDONESIA.md) untuk memisahkan data
per bulan, komponen sekali bayar dan koreksi.

1. Di Master Komponen Payroll, simpan komponen kategori **Tunjangan tidak
   tetap**. Contoh prakisi tersedia untuk uang makan harian dan piket asrama.
   Gunakan metode, syarat, frekuensi dan rujukan HSIBS yang sesuai.
2. Pilih bulan hak dan cabang, cari pegawai lalu klik **Buat usulan**.
   Isikan semua komponen untuk pegawai dan cabang itu pada bulan tersebut.
   Tanggal acuan setiap baris harus di bulan hak dan memenuhi tanggal
   berlaku versi master. Isikan rujukan untuk memeriksa kelayakan dan tarif.
   Jumlah hari, jam, JP, shift atau kegiatan diisi di HRIS sebagai rencana.
   Tidak ada penarikan data absensi atau jadwal dari HIBRO.
3. Metode per unit memakai kuantitas × tarif. Persentase memakai pokok
   yang sudah disetujui di cabang tersebut pada tanggal acuan. Perubahan
   keputusan pokok sebelum persetujuan memerlukan pemeriksaan ulang.
   Metode nominal dan aturan khusus memakai nominal akhir dari dokumen.
   Setiap hasil dibulatkan ke dua desimal sebelum penjumlahan.
4. Satu kode bulanan direkap sekali per pegawai lintas cabang dalam bulan
   hak. Kode tahunan berlaku sekali per tahun kalender. Untuk sekali bayar,
   bedakan kegiatan dengan referensi unik per pegawai dan kode, termasuk
   lintas bulan. Server memeriksa usulan menunggu dan keputusan berlaku.
   Angka belum diisi tidak dianggap nol. Konfirmasi Rp0 secara eksplisit
   bila seluruh tunjangan tidak tetap bulan tersebut nihil.
5. Gunakan **Simpan draf** atau **Ajukan ke Direktur**. Mandat
   `wage.nominal.read` diperlukan pada cabang terkait, ditambah `wage.draft`
   untuk pengusul atau `wage.decide` lembaga untuk pemutus. Pemutus membuka
   **Menunggu Direktur**, memeriksa rincian lalu menyetujui atau mengembalikan
   dengan alasan. Pengusul dan penerima tidak dapat memutuskan melalui
   alur biasa. Lihat pengecualian pengusul pada migrasi 46.
6. Subtotal hanya memakai keputusan yang disetujui sesuai filter. Bulan lalu
   menjadi pembanding tanpa menyalin kuantitas dan tarif. **Koreksi** harus
   memuat alasan dan seluruh rincian pengganti. Keputusan lama tetap berlaku
   sampai koreksi disetujui, lalu ditandai **Digantikan** dalam riwayat.

RPC `hris_variable_workspace` dan `hris_variable_action` membaca dan menyimpan
data bulanan. Tabel `hris_variable_allowances` dan view internal tertutup dari
akses langsung browser. Uji lokal dengan `node tests/hris/ssu-db.mjs`,
`node tests/hris/payroll-components-browser.mjs` dan `npm test`. Penetapan
tidak memengaruhi pemeriksaan minimum atau porsi pokok SSU, tidak menghitung
THP dan tidak melakukan pembayaran.

### Migrasi 40 · Tunjangan Tetap

Jalankan [40_fixed_allowances.sql](40_fixed_allowances.sql) setelah 39
dan rangkaian SSU sampai 38. Skrip dapat diulang. Migrasi mengganti fungsi
pemeriksaan komponen dari 36 dan pembacaan data SSU dari 30. Bila kedua
migrasi lama tersebut dijalankan ulang, terapkan kembali 40 di akhir.
Tidak ada perubahan master atau pemberian mandat otomatis.

1. Di **Payroll → Master Komponen Payroll**, pengelola menyiapkan komponen
   kategori Tunjangan tetap. Versi terakhir harus tersedia, belum diarsipkan
   dan sudah berlaku pada tanggal usulan. Perubahan master tidak mengubah
   rincian pada penetapan yang telah disahkan.
2. Di **Payroll → Tunjangan Tetap**, pilih cabang dan tanggal acuan, cari
   pegawai, lalu **Buat usulan**. Satu usulan memuat seluruh komponen tetap
   bulanan pegawai. Periksa syarat penerima dan rujukan dari master.
   Masukkan nominal akhir setiap komponen, termasuk bila metode master
   persentase atau aturan khusus. Kelayakan dan rumus khusus belum dihitung
   otomatis. Cantumkan dasar penetapan. Untuk Rp0, centang konfirmasi
   tanpa tunjangan. Simpan draf atau ajukan kepada Direktur.
3. Mandat `wage.nominal.read` wajib di cabang terkait. Penyusunan juga
   membutuhkan `wage.draft` pada cabang tersebut. Direktur dengan
   `wage.decide` tingkat lembaga dan akses nominal cabang meninjau di
   **Menunggu Direktur**. Pengusul dan penerima tidak dapat memutuskan
   melalui alur biasa. Lihat pengecualian pengusul pada migrasi 46.
   Pengembalian memerlukan alasan.
4. Setiap revisi berlaku setelah awal penetapan terakhir dan mengakhiri
   keputusan sebelumnya sehari sebelum tanggal baru. Persetujuan mencatat
   total per pegawai hanya sekali. Jika pokok sudah disetujui, pengajuan
   dan persetujuan memeriksa minimum dan porsi pokok pada setiap awal
   periode yang beririsan. Jika belum ada pokok, pemeriksaan dilakukan
   ketika pokok diajukan dan disetujui. Pengesahan tetap terpisah.
5. Buka **Struktur & Skala Upah → Data pegawai → Gaji pokok**. Form
   memuat keputusan cabang itu sesuai tanggal mulai berlaku. Total,
   rincian dan rujukan bersifat hanya baca. Tanpa keputusan yang berlaku,
   simpan draf dan tetapkan tunjangan di Payroll terlebih dahulu (SQL 67).
   Buka kembali form setelah menyetujui tunjangan dari tab lain.

RPC `hris_fixed_workspace`, `hris_fixed_action` dan `hris_ssu_salary_form`
memeriksa sesi dan mandat di server. Tabel dan view internal tidak dapat
dibaca langsung oleh klien. Simpan keputusan di `hris_fixed_allowances`.
View `hris_fixed_approved` juga membaca penetapan lama bertipe
`fixed_allowance`. Gunakan `node tests/hris/ssu-db.mjs` untuk uji lokal
dan `node tests/hris/payroll-components-browser.mjs` untuk tampilan tiruan.

### Migrasi 39 · Master Komponen Payroll

Jalankan [39_payroll_components.sql](39_payroll_components.sql) setelah 38
di schema HRIS. Skrip dapat dijalankan ulang. Migrasi menggunakan pemeriksaan
sesi dan mandat HRIS serta trigger audit yang sudah ada. Tidak ada pemberian
mandat otomatis maupun pengisian katalog contoh.

Di **Payroll → Master Komponen Payroll** (`/dashboard/master-komponen-payroll`),
gunakan mandat tingkat lembaga yang juga dipakai SSU. Pemegang `policy.read`
dapat membaca katalog dan riwayat melalui `hris_payroll_catalog()`.
Pemegang `policy.manage` juga dapat menyimpan, mengarsipkan dan memulihkan
lewat `hris_save_payroll_component`. Pemberian mandat ini sekaligus memberi
akses kebijakan SSU. Jangan memberikannya untuk akses nominal pegawai.

- Kode bersifat permanen dan unik untuk seluruh lembaga, termasuk arsip.
  Setiap perubahan menambah satu versi. RPC menolak nomor revisi lama.
  Bila ada konflik, muat ulang daftar dan periksa versi terbaru sebelum mengubah.
- **Tambah komponen** menyediakan contoh yang dapat disunting. Periksa klasifikasi,
  kriteria penerima, frekuensi, cara hitung dan sumber kebijakan sebelum menyimpan.
  Jangan masukkan data pribadi, tarif, atau nominal di kolom teks.
- Status **Perlu ditinjau** menandai aturan yang belum diputuskan. Tanggal
  berlaku mengacu pada dokumen kebijakan. Katalog selalu menunjukkan revisi
  terakhir. Perubahan tidak menjadwalkan pembayaran atau menetapkan hak.
  Definisi tunjangan tetap tidak menggantikan bukti verifikasi gaji pokok SSU.
- Verifikasi lokal menggunakan `node tests/hris/ssu-db.mjs` (PGlite) serta
  `node tests/hris/payroll-components-browser.mjs` (Chrome dengan RPC tiruan).
  Rujukan desain ada di [riset payroll](../../docs/RISET-PAYROLL-INDONESIA.md).

### Migrasi 38 · Pengecualian Direktur untuk kebijakan SSU

Pasang [38_ssu_director_exception.sql](38_ssu_director_exception.sql) sekali
setelah 36. Jika versi awal 38 sudah dipasang dan halaman masih meminta
pembaruan, jalankan ulang 38 terbaru. Migrasi ini kompatibel dengan 37 dan
mempertahankan mandat serta keputusan yang ada. Tidak perlu mengisi UID
atau menjalankan SQL untuk setiap aktivasi atau pencabutan.

1. Pemegang `access.manage` tingkat lembaga membuka **Pengaturan Mandat** dan
   memilih akun Direktur. Centang **Kelola Struktur & Skala Upah** (`policy.manage`)
   dan **Pengesahan kebijakan SSU Direktur** (`policy.decide`) jika belum aktif.
2. Centang **Pengecualian Direktur**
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

Migrasi 38 sendiri berlaku untuk kebijakan SSU. Lihat migrasi 45 untuk
perluasan pada gaji pegawai lain dengan pemeriksaan mandat gaji.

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

### Migrasi 67 · Tunjangan tetap untuk Gaji Pokok

Pasang [67_ssu_payroll_allowances.sql](67_ssu_payroll_allowances.sql) setelah 66
bersama pembaruan form. RPC baru `hris_ssu_salary_from_payroll` menerima ID
keputusan saat pengajuan. Server membaca nominal dan bukti sesuai pegawai,
cabang dan tanggal berlaku. RPC 36 menjadi internal. Usulan lama tanpa ID
penetapan harus dikembalikan dan diajukan ulang. Keputusan yang sudah disetujui
tetap tersimpan. Draf lama dapat dibuka tanpa memakai deklarasi manual.

### Migrasi 36 · Pengamanan penetapan dan peninjauan

Pasang [36_ssu_governance.sql](36_ssu_governance.sql) sesudah 35 dan rilis klien
yang sesuai. Skrip dapat dijalankan ulang. RPC lama `hris_ssu_salary` ditutup
bagi klien. Setelah 67 gunakan `hris_ssu_salary_from_payroll`. Pemeriksaan instalasi mengikuti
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
   usulan. Sejak 67, keputusan Payroll wajib tersedia, termasuk keputusan
   Rp0 jika tidak ada tunjangan tetap. Pemutus memeriksa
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
Migrasi 65 dan 66 menambahkan kalender guru dan periode kontrak efektif.
Shift tetap direncanakan di HRIS untuk satu Tahun Ajaran (Juli–Juni).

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
- RPC `hris_calculate_staffing_scenario` dan `hris_get_budget_projection`.
  Proyeksi guru dihitung dengan mesin JS dan disimpan lewat
  `hris_save_teacher_projection`.
- Integrasi `pengajuan_cuti`: Q13 hanya mengidentifikasi tabel. Kapasitas
   tetap diisi manual sampai struktur, isi, dan pemetaan cuti terverifikasi.
- Validasi cakupan shift per kejadian, pemetaan JP ke sesi kalender, dan
  pemeriksaan bentrok penugasan.
- Bukti sumber per field. Kalkulasi menyimpan snapshot, versi formula, dan
  hash input yang diperiksa ulang saat penetapan.
