# Spesifikasi implementasi HRIS HSI Boarding School

## 1. Tujuan dan cara memakai spesifikasi

Bangun dua fitur dalam HRIS HSIBS. **Perencanaan & Pemetaan Pegawai** menjawab berapa tenaga yang dibutuhkan tiap bulan dan siapa yang mengisi. **Struktur & Skala Upah** menentukan golongan jabatan, rentang upah, posisi gaji pegawai, dan dampak perubahan UMK terhadap anggaran.

Untuk AI coding, baca seluruh dokumen sebelum mengubah aplikasi. Gunakan struktur proyek, komponen, autentikasi, dan basis data yang sudah tersedia. Jadikan bagian **Rumus Excel** sebagai acuan kesetaraan perhitungan. Bagian **Aturan aplikasi HSIBS** menjelaskan perilaku tambahan yang perlu dibangun. Gunakan HTML terlampir sebagai referensi tampilan dan navigasi. Nilai dummy, tombol contoh, dan grafik statis di HTML perlu diganti dengan perilaku dan data dari spesifikasi ini.

### Sumber kerja

| Sumber | Acuan |
|---|---|
| Formulir Perhitungan Manpower 2027 | Sheet `Formulir Manpower 2027` dan `Proyeksi Bulanan 2027` |
| Upah-Yayasan-Pendidikan-Struktur-Skala.xlsx | `Input Perusahaan`, `Bobot Faktor`, `Evaluasi Jabatan`, `Job Grading`, `Struktur Upah`, `Skala Upah`, `Input Karyawan`, `Cek Posisi Gaji`, `Simulasi UMK`, dan `Dashboard` |
| Panduan Struktur & Skala Upah | Urutan pengisian dan penjelasan istilah |
| pemetaan-pegawai-hsibS.html | Dua menu HRIS dan contoh tampilan |

Nominal UMK, rasio santri, penugasan, bobot, dan jumlah pegawai yang muncul dalam contoh adalah data simulasi. Simpan pengaturan operasional per periode dan sesuai cakupan. UMK yang berlaku diisi oleh admin berdasarkan wilayah dan tahun. Gunakan WIB untuk tanggal efektif dan periode laporan.

## 2. Data bersama dan kewenangan

| Data | Kolom minimum dan hubungan |
|---|---|
| Kampus, divisi, jabatan | ID stabil, nama, status aktif. Cakupan kebutuhan ditentukan oleh kampus, divisi, jabatan, tipe kerja, dan kelompok layanan bila relevan. Kampus awal Purworejo, Bekasi, dan Sukabumi. |
| Pegawai | ID, kode pegawai unik, nama sesuai hak akses, pendidikan aktual, kompetensi, tanggal mulai masa kerja yang diakui. |
| Kontrak | ID pegawai, tipe kerja, tanggal mulai dan akhir, jam efektif atau jadwal kerja untuk menghitung kapasitas. |
| Penugasan | ID pegawai, kampus, divisi, jabatan, tanggal mulai/akhir, kapasitas yang dialokasikan, dan kelompok layanan bila diperlukan. |
| Kandidat | ID, posisi dan kampus tujuan, tahap seleksi, tanggal mulai rencana, alokasi yang disetujui, serta ID pegawai ketika resmi bergabung. |
| Kalender | Kampus, periode, hari atau jadwal kerja efektif. Simpan koreksi kalender yang berlaku untuk periode terkait. |
| Rencana kebutuhan | Periode, cakupan posisi, metode hitung, rincian parameter sesuai metode, status, dan jejak persetujuan. |
| Parameter upah | Periode efektif, lokasi atau cakupan, UMK, jarak antargolongan, lebar rentang, kenaikan masa kerja, bobot, tambahan pendidikan, dan versi. |
| Evaluasi jabatan dan riwayat upah | Versi pengaturan, jabatan, lima level faktor, skor dan golongan. Gaji pokok aktual per pegawai serta tanggal berlakunya disimpan dalam riwayat tersendiri. |
| Skenario UMK | Wilayah, periode, UMK lama dan baru, versi struktur, jumlah orang per golongan, dan hasil ringkasan. |

Gunakan ID sebagai penghubung antarfitur. Jabatan dipakai bersama oleh penugasan, rencana kebutuhan, dan evaluasi jabatan. Bedakan kompetensi yang dibutuhkan posisi, pendidikan yang dipersyaratkan jabatan, dan pendidikan aktual pegawai.

Kepala divisi mengusulkan kebutuhan dalam cakupannya. TU & Kepegawaian memeriksa rencana, kontrak, kompetensi, dan ketersediaan. Pimpinan berwenang menyetujui berdasarkan aturan organisasi yang dikonfigurasi. Akses gaji per pegawai, pengaturan upah, dan ekspor data upah diberikan khusus kepada peran berwenang dan diperiksa di server. Simpan perubahan material beserta waktu, pengguna, dan versi yang berlaku. Gunakan entri baru untuk perubahan yang berlaku ke depan supaya penugasan dan upah historis dapat ditelusuri.

## 3. Perencanaan & Pemetaan Pegawai

### 3.1 Rumus Excel untuk beban kerja

Pada `Formulir Manpower 2027!C15:S30`, kolom C menyimpan nama aktivitas, D jenis aktivitas, E tipe kerja, F level produktivitas, G pilihan cadangan, H durasi per siklus, I frekuensi, J bulan mulai, K bulan selesai, dan L interval bulan. Kolom M–S menghitung jam dasar, faktor, jam disesuaikan, jam setelah cadangan, kapasitas standar, kebutuhan eksak, dan kebutuhan bulat.

```text
jamDasar = jamPerSiklus × frekuensiPadaBulanAktif
jamDisesuaikan = jamDasar / faktorProduktivitas
jamKebutuhan = jamDisesuaikan × (1 + persentaseCadangan) jika pakaiCadangan
jamKebutuhan = jamDisesuaikan jika cadangan tidak dipakai

aktifDalamBulan = bulan >= mulai DAN bulan <= selesai
                  DAN (bulan - mulai) MOD interval = 0

kapasitasPerOrang = jamKerjaPerHariTipe × hariKerjaEfektifBulan
                    × targetPemakaianJam
kebutuhanEksak = jumlahJamKebutuhanKelompok / kapasitasPerOrang
kebutuhanBulat = CEIL(kebutuhanEksak)
```

Faktor template Senior/Specialist **1,00**, Junior/Supporting **0,60**, Operator/New **0,30**. Persentase disimpan sebagai pecahan. Jenis aktivitas Kontinu, Temporer, dan Periodik adalah label. Bulan aktif ditentukan oleh jadwal. Bulan mulai dan selesai inklusif. Contoh periode Februari–Agustus dengan interval tiga bulan menghasilkan Februari, Mei, Agustus. Excel memakai frekuensi yang sama di setiap bulan aktif. Web app boleh menerima penyesuaian frekuensi bulanan yang tercatat. Untuk periode lintas tahun, hitung selisih bulan memakai indeks tahun dan bulan, bukan angka bulan 1–12 saja.

`Proyeksi Bulanan 2027!D7:O9` mengambil kalender dan kapasitas per tipe kerja. `D13:O28` memetakan jam aktivitas, dan `D33:O39` menjumlahkan jam full-time dan part-time secara terpisah sebelum pembulatan. Rekap `Formulir Manpower 2027!S31` menjumlahkan pembulatan tiap aktivitas dan merupakan simulasi semua aktivitas berjalan bersamaan. Dashboard bulanan menggunakan pola sheet Proyeksi. Gabungkan aktivitas hanya jika satu orang dengan kompetensi dan jadwal sesuai bisa menangani aktivitas itu.

### 3.2 Aturan aplikasi HSIBS untuk berbagai jabatan

| Metode | Input | Hasil |
|---|---|---|
| **Rasio santri** | Jumlah santri aktif per bulan dan kelompok layanan, rasio santri maksimal per pegawai, kampus, jabatan | `CEIL(jumlahSantri / rasio)`. Contoh musyrif ikhwan dan musyrifah akhwat punya kelompok masing-masing. |
| **Beban kerja** | Aktivitas, jadwal, tipe kerja, faktor produktivitas, kalender, cadangan | Kebutuhan jam dan kebutuhan orang seperti rumus proyeksi. Contoh guru dan administrasi PKBM. |
| **Posisi struktural** | Jumlah posisi yang ditetapkan untuk cakupan dan periode efektif | Kebutuhan orang sesuai formasi. Contoh Wakasis atau Wakakur bila formasi sudah ditetapkan. |

Pilih metode sesuai jabatan dan periode. Apabila satu jabatan punya beberapa dasar kebutuhan, tampilkan perhitungannya dan minta aturan penggabungan yang dikonfigurasi sebelum menghasilkan satu angka. Jumlah kebutuhan per shift atau kelompok hanya boleh digabung jika benar-benar mewakili orang atau penugasan terpisah. Rasio yang belum diisi, kapasitas nol pada beban positif, dan parameter wajib yang kosong menghasilkan status **Parameter belum lengkap**. Beban nol yang valid menampilkan nol. Validasi durasi dan frekuensi nonnegatif, faktor dan kapasitas yang dipakai positif, rasio positif, serta interval bilangan bulat minimal 1.

### 3.3 Kapasitas aktual, proyeksi, dan kekurangan

1. Ambil irisan bulan laporan, kontrak, penugasan, dan jadwal kerja efektif. Pegawai yang mulai atau berhenti di tengah bulan menyumbang kapasitas hanya pada hari atau slot yang aktif. Mutasi membagi kapasitas sesuai tanggal efektif.
2. Hanya hitung alokasi untuk lokasi, jabatan, kompetensi, dan slot tugas yang cocok. Satu pegawai dapat memiliki beberapa alokasi. Total lintas penugasan per periode atau slot tidak boleh melebihi kapasitasnya. Catat kelebihan sebagai konflik yang harus diselesaikan. Deduplikasi ID pegawai pada KPI jumlah orang unik.
3. Untuk metode beban kerja, gunakan jam teralokasi sebagai pembanding. Untuk rasio atau posisi struktural, bandingkan kebutuhan orang dengan penugasan yang memenuhi cakupan. Bila penugasan hanya mencakup sebagian bulan atau sebagian shift, tampilkan cakupan yang belum terisi. Jumlah nama saja tidak menunjukkan cakupan penuh.
4. Hitung kekurangan dengan `MAX(0, kebutuhan - alokasi)` untuk tiap kelompok dalam satuan yang sama. Agregasikan kekurangan dari setiap kelompok. Kelebihan di satu kampus tidak otomatis menutup kekurangan di kampus lain. Bila kekurangan jam dikonversi ke orang, beri label **estimasi tambahan** dan tunjukkan kapasitas pembaginya.
5. Tampilkan kandidat dalam seleksi sebagai pipeline. Tambahkan kandidat ke proyeksi hanya jika rencana disetujui, tanggal mulai tersedia, dan alokasi cocok. Kapasitas aktual berasal dari kontrak dan penugasan efektif. Ketika kandidat dikonversi menjadi pegawai, keluarkan alokasi kandidat dari proyeksi yang sudah terwakili pegawai agar kapasitas tidak dihitung dua kali.
6. Tampilkan alokasi aktual dan proyeksi pada kolom berbeda. Kurangi kekurangan hanya dengan tambahan yang valid pada kelompok dan periode yang sama. Alur rencana adalah draf, diajukan, ditinjau, lalu disetujui atau dikembalikan. Simpan alasan, penanggung jawab, dan tanggal efektif tindak lanjut.

## 4. Struktur & Skala Upah

### 4.1 Parameter dan golongan jabatan

Acuan `Input Perusahaan!C8:C12`, `Bobot Faktor!D6:D11`, `Evaluasi Jabatan!D6:J25`, dan tabel di `Job Grading`. Bawaan contoh workbook adalah UMK Rp5.000.000, jarak 20%, rentang 40%, kenaikan masa kerja 4% per tahun. Simpan persentase sebagai pecahan. Rubrik level 1–5 mengikuti uraian tiap faktor pada sheet Bobot Faktor.

| Faktor | Bobot |
|---|---:|
| Pendidikan yang dipersyaratkan jabatan | 20% |
| Pengalaman yang dipersyaratkan | 20% |
| Tanggung jawab | 25% |
| Kompleksitas | 20% |
| Kondisi kerja | 15% |

```text
skor = ROUND(100 × SUM(level[i] × bobot[i]), 0)
```

| Golongan | Skor inklusif |
|---|---|
| I | 100–180 |
| II | 181–260 |
| III | 261–340 |
| IV | 341–420 |
| V | 421–500 |

Wajibkan lima level berupa bilangan bulat 1–5 dan total bobot 100% sebelum menerbitkan evaluasi. Excel menandai bobot melalui `ROUND(total, 4) = 1` dan menandai skor di luar 100–500. Golongan dihubungkan dari jabatan ke pegawai. Status data belum lengkap atau jabatan belum dievaluasi perlu ditampilkan tanpa memberi golongan default.

### 4.2 Pembulatan dan posisi gaji

Rujuk `Struktur Upah!C6:E10`, `Skala Upah!C6:C8`, dan `Cek Posisi Gaji!H6:K205`. Gunakan operasi desimal serta pembulatan Excel `ROUND(...,0)` ke rupiah terdekat dengan setengah dibulatkan naik untuk angka positif. Terapkan pembulatan pada setiap langkah di bawah, termasuk minimum sebelum dipakai pada golongan berikutnya.

```text
minimum[I] = UMK
minimum[g] = ROUND(minimum[g-1] × (1 + jarak), 0) untuk II–V
maksimum[g] = ROUND(minimum[g] × (1 + lebar), 0)
nilaiTengah[g] = ROUND((minimum[g] + maksimum[g]) / 2, 0)
lebarRupiah[g] = maksimum[g] - minimum[g]

tambahan bawaan = SMA 0%, D3 5%, S1 10%
skala = MIN(maksimum[g],
           ROUND(minimum[g] × (1 + tarifMasaKerja × tahunMasaKerja
                                 + tambahanPendidikan), 0))
```

Masa kerja di Excel berupa input angka tahun. Untuk fitur yang menghitungnya otomatis, gunakan tahun penuh dari tanggal masa kerja yang diakui sampai tanggal acuan yang ditampilkan pada layar. Tambahan pendidikan adalah persentase dari minimum golongan, seperti tarif masa kerja. Workbook memakai nilai SMA sebagai fallback untuk jenjang selain D3 dan S1. Web app perlu menandai jenjang yang belum dipetakan sebelum menetapkan angka pada data operasional. Simulasi yang memerlukan kesetaraan workbook dapat menyediakan fallback SMA secara eksplisit.

| Kondisi | Hasil |
|---|---|
| Gaji pokok aktual < skala | Di bawah skala |
| Gaji pokok aktual > maksimum | Di atas rentang |
| Skala ≤ gaji pokok aktual ≤ maksimum | Sesuai |
| Input wajib atau golongan kosong | Data belum lengkap |

Rasio posisi gaji terhadap nilai tengah adalah `gajiPokokAktual / nilaiTengah[g]`. Dashboard golongan berisi jumlah pegawai, midpoint, dan jumlah per status. Jaga presisi perhitungan sebelum format tampilan rupiah atau persen. Perhitungan ini memakai gaji pokok sesuai kolom workbook.

### 4.3 Simulasi perubahan UMK

Rujuk `Simulasi UMK!C6:J20`. Bentuk dua tabel golongan dengan prosedur pembulatan yang sama, masing-masing dari UMK lama dan baru. Gunakan jumlah pegawai per golongan untuk kedua skenario. Excel memakai input jumlah manual. Di aplikasi, jumlah dapat diambil dari data HRIS yang dipilih atau diisi manual untuk skenario. Tampilkan sumber jumlah dan tandai selisih dengan total referensi jika ada.

```text
kenaikanUMK = (UMKBaru - UMKLama) / UMKLama
totalLama[g] = jumlahPegawai[g] × nilaiTengahLama[g]
totalBaru[g] = jumlahPegawai[g] × nilaiTengahBaru[g]
anggaranBulananLama = SUM(totalLama[g])
anggaranBulananBaru = SUM(totalBaru[g])
selisihBulanan = anggaranBulananBaru - anggaranBulananLama
anggaranTahunan = anggaranBulanan × 12
```

Pemeriksaan individu mengikuti `Input Karyawan!H6:J205` dan `Simulasi UMK!C23:F42`. Jika gaji pokok aktual tersedia dan lebih kecil dari UMK baru, tampilkan kode, jabatan, gaji pokok, dan kekurangan `UMKBaru - gajiPokokAktual`. Gunakan seluruh pegawai yang relevan dan paginasi bila perlu. Excel merender daftar contoh sampai 20 baris. Total kekurangan dari gaji aktual adalah metrik tersendiri. Perbandingan anggaran lama dan baru tetap menggunakan dua nilai tengah. Simulasi tidak mengubah riwayat gaji, kontrak, atau struktur upah aktif.

## 5. Layar dan alur pengguna

| Menu | Perilaku wajib |
|---|---|
| **Perencanaan & Pemetaan Pegawai** | Filter bulan, tahun, kampus, divisi, dan jabatan. Ringkasan kebutuhan, penugasan tersedia, kekurangan, proyeksi dan santri dalam cakupan. Grafik dan tabel memakai sumber hitung yang sama. Klik jabatan untuk melihat input metode, rumus, pegawai yang mengisi, dan kandidat yang relevan. |
| **Rencana Kebutuhan** | Tambah/edit usulan, pilih metode, isi jadwal serta parameter, lihat hasil per bulan, dan ajukan untuk ditinjau. Tampilkan alasan untuk nilai kosong atau konflik. |
| **Pegawai, Penugasan, dan Rekrutmen** | Pakai master HRIS yang sama. Tautkan kontrak, alokasi, mutasi, dan kandidat ke kampus serta jabatan dengan tanggal efektif. |
| **Struktur & Skala Upah** | Pengaturan, rubrik dan evaluasi jabatan, tabel rentang, pemeriksaan posisi gaji, dan simulasi UMK. Perubahan input skenario menghitung ulang hasil tanpa mengubah konfigurasi yang sudah berlaku. |
| **Laporan** | Ekspor memakai filter aktif, tanggal acuan, versi parameter, satuan, dan hak akses yang sama dengan layar. |

Perhitungan sebaiknya berupa fungsi domain yang sama untuk layar dan ekspor. Pisahkan input sumber dari hasil turunan. Simpan versi bila rencana disetujui atau laporan perlu direproduksi. Terapkan validasi di server dan gunakan transaksi ketika perubahan menyentuh beberapa data terkait.

## 6. Kasus penerimaan

| Kasus | Input | Hasil yang diharapkan |
|---|---|---|
| Jadwal berulang | Februari–Agustus, interval 3 | Aktif Februari, Mei, Agustus |
| Beban kerja | 2 jam × 12 siklus, produktivitas 60%, cadangan 10% | 24 jam dasar, 40 jam disesuaikan, 44 jam kebutuhan |
| Pembulatan kebutuhan bulanan | Dua aktivitas yang dapat ditangani orang yang sama, masing-masing 0,4 kapasitas | 0,8 eksak dan 1 orang |
| Rasio santri | 70 santri ikhwan, 1 musyrif per 14 santri | 5 musyrif pada kelompok itu |
| Kekurangan jam | Kebutuhan 180 jam, alokasi pegawai 120 jam, kandidat disetujui 60 jam | Kekurangan aktual 60 jam dan proyeksi 0 jam |
| Batas kapasitas | Pegawai tersedia 120 jam, sudah teralokasi 80 jam | Tambahan yang tersedia 40 jam pada jadwal yang sesuai |
| Batas skor | 180, 181, 260, 261, 340, 341, 420, 421, 500 | I, II, II, III, III, IV, IV, V, V |
| Pembulatan berantai | UMK Rp5.000.003, jarak 20% | Minimum II Rp6.000.004 dan minimum III Rp7.200.005 |
| Pendidikan dan masa kerja | Golongan III, UMK Rp5.000.000, jarak 20%, masa kerja 2 tahun, kenaikan 4%, pendidikan D3 | Minimum Rp7.200.000 dan skala Rp8.136.000 |
| Batas maksimum | Golongan I, UMK Rp5.000.000, rentang 40%, masa kerja 10 tahun, kenaikan 4%, S1 | Skala dibatasi Rp7.000.000 |
| Simulasi Excel | UMK lama Rp5.000.000, baru Rp5.325.000, jarak 20%, lebar 40%, komposisi I–V 70/30/12/6/2 | Total 120. Bulanan lama Rp826.771.200 dan baru Rp880.511.328. Selisih Rp53.740.128. Tahunan lama Rp9.921.254.400 dan baru Rp10.566.135.936. |
| Pemeriksaan UMK individu | Gaji aktual Rp5.000.000, UMK baru Rp5.325.000 | Masuk daftar dengan kekurangan Rp325.000 |
| Data kosong dan duplikasi | Kapasitas kosong, pegawai mutasi, kandidat sudah dikonversi | Beban positif ditandai belum lengkap. Penempatan mengikuti tanggal efektif. Kandidat terkonversi tidak dihitung ganda. |

Sebelum fitur siap digunakan, cocokkan skenario simulasi dengan hasil sel workbook, periksa batas pembulatan dan tanggal efektif, lalu pastikan perubahan input memperbarui ringkasan, rincian, serta ekspor secara konsisten.

