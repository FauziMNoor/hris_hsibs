# Analisis aplikasi Excel HR — hasil pemeriksaan

## Kesimpulan

Dokumen lanjutan: [keputusan bisnis](KEPUTUSAN-BISNIS.md),
[pemetaan awal HIBRO](PEMETAAN-AWAL-HIBRO.md),
[blueprint integrasi HRIS, manpower bulanan dan anggaran](BLUEPRINT-INTEGRASI-HRIS.md), dan
[verifikasi schema HIBRO live](verifikasi-schema/VERIFIKASI-SCHEMA.md).

Kedua workbook dapat dijadikan dasar fitur HRIS, tetapi belum merupakan sistem
penetapan resmi yang siap dipindahkan apa adanya. Rumus upah, model grading,
simulasi UMK, perhitungan beban kerja dan proyeksi bulanan sudah dipetakan.
Ada perilaku yang perlu diputuskan sebelum menjadi aturan resmi, terutama
pembulatan/alokasi manpower, input tidak lengkap, dan perbedaan antara
skala rekomendasi dengan gaji yang ditetapkan.

Status pekerjaan: inventaris statis semua sheet dan formula selesai; baseline
dihitung ulang dengan Microsoft Excel 16.0; 43 pemeriksaan skenario lulus sesuai
perilaku yang diprediksi. Ini bukan pembuktian bahwa semua kebijakan dalam template
benar atau seluruh kemungkinan input sudah diuji.

## 1. Metode dan bukti

1. REA `inspect_artifact` terhadap direktori bahan dan masing-masing workbook.
2. Parsing OOXML dan openpyxl: seluruh sheet, sel berisi data/rumus, hasil cache,
   proteksi, input kosong berformat, validasi, conditional formatting, grafik,
   relasi paket, nama terdefinisi, serta dependensi referensi sel eksplisit.
3. Pembacaan empat halaman PDF dan isi kedua DOCX.
4. Pemeriksaan drawing XML dan gambar logo manpower; drawing tidak seluruhnya
   direpresentasikan oleh openpyxl.
5. Excel COM: buka sumber read-only, matikan macro/event dan pembaruan link,
   `CalculateFullRebuild`, rekam baseline, ubah input dalam memori untuk probe,
   tutup tanpa menyimpan.
6. SHA-256 kedua sumber sesudah pengujian sama dengan sebelum pengujian.

### Bukti REA

Disimpan dalam `rea-evidence-bundle.json` (9 record).

| Target | Parent Evidence ID |
|---|---|
| Direktori bahan | `ev_ce6d30b1ca3c9b6af643301c4135f804ca9e15965e24f3d31f39dd33d706398a` |
| Workbook upah | `ev_3df86d25dbe4b504ae7c6e85edbb07fff6f5e450de5c6ab22596cd0bca55a848` |
| Workbook manpower | `ev_327272a4925721c38c4c5e828549f157338c64a5dbac30722a4dcb9354777167` |

REA membuktikan identitas/inventaris container, bukan makna rumus ataupun hasil
eksekusi Excel. Kesimpulan sel dan rumus di bawah berasal dari parser OOXML;
kesimpulan runtime berasal dari Excel COM, bukan dari REA.

SHA-256:
- Upah: `ca8d1c1337ff2975485ba1d52f3291848b25cca8f6846e84f7f66951ec132427`
- Manpower: `64942cfdac3ead7e1d6308a4988df0a43ec65dbefd527c6fb913691b1b4f244a`

## 2. Cakupan inventaris

| Workbook | Sheet | Formula | Grafik |
|---|---:|---:|---:|
| Upah | 12, semua visible | 2.994 | 2 |
| Manpower | 3, termasuk 1 hidden | 529 | 1 |
| Total | 15 | 3.523 | 3 |

Tidak ditemukan VBA project, macro sheet, ActiveX, objek OLE, koneksi data,
external workbook link, pivot table atau Excel table pada paket kedua workbook
yang diperiksa. Tidak ada defined name. Tidak ada baris/kolom hidden menurut
metadata sheet; satu sheet manpower berstatus hidden.

Semua 3.523 formula dapat ditokenisasi. Referensi sel eksplisit: 73.963 pada upah,
3.762 pada manpower. Tidak ditemukan referensi eksplisit yang gagal dipetakan
atau siklus dependensi sel eksplisit. Hasil dinamis OFFSET tidak diperluas
menjadi graph; fungsi tersebut diuji di Excel.

### Semua sheet upah

| Sheet | Formula | Peran |
|---|---:|---|
| Petunjuk | 0 | Panduan, legenda, definisi dan rujukan |
| Input Perusahaan | 0 | Identitas, UMK, jumlah pembanding, parameter |
| Bobot Faktor | 2 | Bobot lima faktor dan pemeriksaan jumlah |
| Evaluasi Jabatan | 40 | Dua puluh slot jabatan, skor dan golongan |
| Job Grading | 85 | Batas golongan, hitung jabatan, daftar hasil |
| Struktur Upah | 20 | Minimum, maksimum, midpoint dan lebar nominal |
| Skala Upah | 165 | Lima golongan × 11 tahun × tiga pendidikan |
| Input Karyawan | 600 | Dua ratus slot pegawai dan kolom bantu |
| Simulasi UMK | 126 | Anggaran midpoint, struktur baru, daftar bawah UMK |
| Cek Posisi Gaji | 1.800 | Skala individual, status dan compa-ratio |
| Dashboard | 30 | Ringkasan jumlah/status per golongan |
| Contoh Kasus | 126 | Tiga simulasi mandiri dengan parameter sendiri |

Seluruh sheet upah diproteksi tanpa password yang tercatat; semua sel formula
terkunci. Sebagian sel kosong/label juga unlocked, sehingga unlocked tidak identik
dengan input bisnis. Validasi: level integer 1–5, daftar jabatan, pendidikan
SMA/D3/S1. Parameter nominal, persentase dan masa kerja tidak memiliki validasi
numerik setara. Conditional formatting mewarnai tiga status posisi gaji.

### Semua sheet manpower

| Sheet | Formula | Peran |
|---|---:|---|
| Formulir Manpower 2027 | 137 | Parameter, 16 aktivitas, ringkasan kategori/level |
| Sheet1 (hidden) | 1 | Daftar divisi/posisi, percobaan dropdown dependent |
| Proyeksi Bulanan 2027 | 391 | Hari kerja, jam bulanan, headcount dan puncak |

Tidak ada proteksi sheet aktif. Lima validasi pada formulir: divisi, jenis
aktivitas, tipe kerja, level, dan cadangan. Dua validasi pada hidden sheet J4/J5.
Tidak ada validasi bulan, interval, jam, availability atau angka produktivitas.
Dropdown aktivitas mengizinkan blank dan `showErrorMessage=0`.
Conditional formatting menandai kebutuhan eksak bulanan yang sama dengan puncak.

## 3. Model struktur dan skala upah

### 3.1 Input dan alur data

`Input Perusahaan → Struktur Upah → Skala Upah/Cek Posisi Gaji/Simulasi UMK`

`Bobot Faktor → Evaluasi Jabatan → Job Grading/Input Karyawan → Cek Posisi Gaji → Dashboard`

`Simulasi UMK!C7 → Input Karyawan kolom I/J → daftar bawah UMK di Simulasi UMK`

Hubungan terakhir bolak-balik antar-sheet, tetapi tidak membentuk siklus sel.

Input utama:
- Perusahaan `C6:C12`: nama, wilayah, UMK, jumlah pegawai pembanding, jarak
  golongan, lebar rentang, kenaikan masa kerja.
- Bobot `D6:D10`: pendidikan 20%, pengalaman 20%, tanggung jawab 25%,
  kompleksitas 20%, kondisi kerja 15%. Deskripsi level 1–5 ada pada `E6:I10`.
- Jabatan `C6:H25`: nama dan lima level. Lima contoh jabatan terisi.
- Pendidikan `Skala Upah!C6:C8`: SMA 0%, D3 5%, S1 10%.
- Pegawai `Input Karyawan!C6:H205`: kode, jabatan, grade otomatis, masa kerja,
  pendidikan dan gaji pokok. Empat contoh pegawai terisi.
- Simulasi `C7` dan `C12:C16`: UMK baru dan jumlah pegawai per grade manual.

### 3.2 Rumus yang benar-benar ditemukan

**Skor jabatan** (`Evaluasi Jabatan!I6:I25`):

`ROUND(100 × Σ(level_faktor × bobot_faktor), 0)`

Jika lima level numerik belum lengkap, hasil kosong. Skor bukan penilaian
kinerja pegawai/OKR. Grade melalui LOOKUP batas bawah setelah pemeriksaan
skor 100–500:

| Grade | Rentang skor |
|---|---|
| I | 100–180 |
| II | 181–260 |
| III | 261–340 |
| IV | 341–420 |
| V | 421–500 |

Kolom batas maksimum pada Job Grading bersifat penyajian: rumus LOOKUP memakai
batas minimum. Mengubah batas maksimum saja tidak mengubah hasil klasifikasi.

**Struktur upah** (`Struktur Upah!C6:F10`):
- Minimum I = UMK.
- Minimum berikutnya = `ROUND(minimum sebelumnya × (1 + jarak), 0)`.
- Maksimum = `ROUND(minimum × (1 + lebar), 0)`.
- Midpoint = `ROUND((minimum + maksimum) / 2, 0)`.
- Lebar nominal = maksimum − minimum.

Pembulatan dilakukan setiap tahap; jangan mengganti dengan satu rumus pangkat
yang hanya dibulatkan pada akhir.

**Skala individual** (`Cek Posisi Gaji!H6:H205`):

`MIN(maksimum_grade, ROUND(minimum_grade × (1 + kenaikan × masa_kerja + tambahan_pendidikan), 0))`

Kenaikan masa kerja bersifat linear terhadap minimum, bukan bunga majemuk.
Tabel Skala Upah menampilkan 0–10 tahun; perhitungan individual tetap menerima
masa kerja >10 dan dibatasi maksimum.

**Status** (`J6:J205`):
- Gaji < skala: `DI BAWAH SKALA`.
- Jika tidak, gaji > maksimum: `DI ATAS RENTANG`.
- Selain itu: `SESUAI`.
- Gaji tepat sama dengan skala/maksimum masuk SESUAI.

**Compa-ratio** (`K6:K205`) = gaji aktual / midpoint grade.

**Simulasi UMK**:
- Persentase perubahan = `(UMK baru − UMK lama) / UMK lama`, IFERROR → 0.
- Minimum/maksimum/midpoint dibangun ulang dari UMK baru.
- Total bulanan = Σ(jumlah pegawai per grade manual × midpoint grade).
- Total tahunan = bulanan × 12; tidak memasukkan THR, BPJS, pajak, tunjangan.
- Daftar pegawai di bawah UMK memeriksa gaji pokok terhadap UMK baru; daftar
  tampil hanya 20 orang meskipun input menyediakan 200 slot.

**Dashboard** menghitung jumlah serta tiga status per grade. Kedua grafik upah
menampilkan midpoint per grade, bukan rata-rata gaji aktual atau total payroll.
**Contoh Kasus** memakai tiga set input terpisah; bukan proyeksi data pegawai HIBRO.

### 3.3 Baseline yang dihitung ulang oleh Excel

Input contoh: UMK Rp5.000.000; jarak 20%; lebar 40%; kenaikan masa kerja 4%.

| Grade | Minimum | Midpoint | Maksimum |
|---|---:|---:|---:|
| I | 5.000.000 | 6.000.000 | 7.000.000 |
| II | 6.000.000 | 7.200.000 | 8.400.000 |
| III | 7.200.000 | 8.640.000 | 10.080.000 |
| IV | 8.640.000 | 10.368.000 | 12.096.000 |
| V | 10.368.000 | 12.441.600 | 14.515.200 |

Contoh skor lima jabatan: 165, 200, 300, 365, 435 → I, II, III, IV, V.

| Kode contoh | Masa kerja | Pendidikan | Gaji | Skala | Status |
|---|---:|---|---:|---:|---|
| A | 3 | SMA | 5.000.000 | 5.600.000 | DI BAWAH SKALA |
| B | 2 | SMA | 6.500.000 | 6.480.000 | SESUAI |
| C | 4 | SMA | 8.400.000 | 8.352.000 | SESUAI |
| D | 6 | SMA | 12.500.000 | 10.713.600 | DI ATAS RENTANG |

Simulasi 120 orang manual, UMK baru Rp5.325.000:
- Estimasi bulanan lama Rp826.771.200.
- Estimasi bulanan baru Rp880.511.328.
- Selisih Rp53.740.128 per bulan.

Ini estimasi midpoint 120 orang, bukan total gaji aktual empat contoh pegawai
(Rp32.400.000).

Seluruh 2.994 cache formula upah cocok dengan baseline Excel, setelah
menyamakan representasi hasil kosong `None` dan string kosong.

## 4. Model manpower

### 4.1 Input

Formulir:
- `B3` divisi, `E3` posisi (belum ada dropdown dependent di sel posisi).
- `C6` tahun = 2027; `C7/C8` jam harian FT/PT; `C9` hari efektif default = 21;
  `C10` availability; `C11` cadangan.
- Jam FT/PT, availability dan cadangan masih kosong pada sumber.
- `F6:F8` produktivitas senior 1, junior 0,6, operator 0,3.
- Aktivitas baris 15–30: kategori tugas, nama, jenis, tipe kerja, level,
  cadangan Ya/Tidak, jam per siklus, frekuensi bulanan, bulan mulai/selesai, interval.
- Seluruh 16 nama aktivitas masih kosong.

Proyeksi `D7:O7`: hari efektif bulanan
`21,20,22,21,20,21,22,21,21,21,22,21` (total 253).
Angka ini input manual, bukan kalkulasi kalender/libur.

### 4.2 Rumus per aktivitas

Untuk baris 15, direplikasi sampai 30:

| Kolom | Rumus bisnis |
|---|---|
| M | Nama kosong → 0; selain itu jam per siklus × frekuensi |
| N | Senior → 1; junior → 0,6; selainnya → faktor operator 0,3 |
| O | Jam dasar / produktivitas; error → 0 |
| P | Jika cadangan Ya: jam disesuaikan × (1 + cadangan); selainnya tetap |
| Q | FT: jam FT × hari default × availability; selainnya memakai PT |
| R | Jam setelah cadangan / kapasitas; error → 0 |
| S | ROUNDUP kebutuhan eksak ke integer; nol tetap nol |

Total formulir menjumlahkan setiap kolom termasuk S (pembulatan per aktivitas).
Ringkasan baris 35–37 mengelompokkan berdasarkan jenis aktivitas dan level,
tanpa memperhitungkan kalender bulan aktif.

### 4.3 Proyeksi bulanan

Aktivitas aktif pada bulan m jika:

`nama terisi AND mulai ≤ m ≤ selesai AND MOD(m − mulai, MAX(1, interval)) = 0`

Pada bulan aktif, jam = P aktivitas; di bulan lain nol.
Jenis Kontinu/Temporer/Periodik adalah label pengelompokan; tidak mengubah
algoritma kalender tersebut.

Jam per aktivitas tidak otomatis mengikuti perubahan hari kerja bulanan.
Hari kerja bulanan mengubah kapasitas pembagi, bukan jam kebutuhan pembilang.

Per bulan:
1. Jumlahkan jam FT dan PT masing-masing.
2. Bagi dengan kapasitas bulanan FT/PT.
3. ROUNDUP masing-masing kelompok.
4. Total headcount = headcount FT + headcount PT.
5. Kolom P baris 33–39 adalah MAX bulanan, bukan jumlah tahunan.
   P39 = puncak total bulanan, bukan otomatis P37 + P38.

P13:P28 berisi jam tahunan setiap aktivitas. Grafik stacked menampilkan target
headcount FT/PT bulanan. Referensi nama seri grafik C37/C38 mengarah ke sel
kosong dalam area label gabungan; nama seri perlu diberi label eksplisit di web.

### 4.4 Sheet tersembunyi dan drawing

`Sheet1!A2:B41`: 40 baris referensi divisi/posisi lintas organisasi HSI;
belum dapat dianggap sama dengan struktur unit HIBRO.
Beberapa kode divisi berulang, misalnya KBM N, ITHSI, TARTIL ACADEMY.

`Sheet1!J4` pilihan divisi contoh; `J5` memakai validasi OFFSET.
`M7` array formula:

`=OFFSET($B$2,MATCH($A$2:$A$100,0)-1,0,COUNTIF($A$2:$A$100,J4),1)`

Hasil cache dan hasil hitung ulang Excel sama-sama `#N/A`. Susunan MATCH tidak
memakai J4 sebagai lookup value sebagaimana lazimnya dropdown dependent.
Tidak ada formula utama yang bergantung pada M7; B3 memakai daftar A2:A41.

Drawing formulir mengandung catatan “dianggap kalau Commited” dan logo HRD HSI
sebagai image-fill pada shape. Catatan belum mempunyai aturan/formula terkait
yang jelas. T17/T18 berisi “limpahkan”; Q18 proyeksi berisi “misal 1”.
Ini artefak/catatan sumber, bukan aturan bisnis yang sudah terdefinisi.

Baseline manpower sebagian besar nol karena input inti belum terisi. Cache
478 formula tersimpan sebagai teks angka/persen tetapi setara secara numerik
dengan Excel. Sebanyak 50 hasil kosong menjadi nol setelah recalc, terutama
referensi langsung ke input aktivitas kosong. Jangan memakai cache sebagai
mesin kalkulasi.

## 5. Temuan yang berpengaruh pada migrasi

| ID | Bukti | Dampak / tindak lanjut |
|---|---|---|
| U01 | Petunjuk, PDF, parameter contoh | 20%/40%/4%, UMK dan seluruh contoh bukan kebijakan sekolah yang sudah disahkan |
| U02 | Bobot Faktor!E11 hanya pesan | Total bobot salah tidak menghentikan kalkulasi; web perlu validasi sebelum penetapan |
| U03 | Cek Posisi Gaji!H6; probe S2 | Pendidikan selain S1/D3 fallback ke SMA; perlu pemetaan SMP/SMK/D4/S2/S3 dan lainnya |
| U04 | Probe masa kerja −1 | Menghasilkan skala di bawah minimum (Rp4,8 juta pada contoh); masa kerja negatif harus ditolak |
| U05 | MATCH jabatan | Nama duplikat memakai kecocokan pertama; gunakan ID jabatan stabil |
| U06 | Unknown job probe | Input menampilkan JABATAN TIDAK ADA, tetapi hasil/status gaji menjadi kosong akibat IFERROR |
| U07 | Dashboard!C13 | SEMUA SESUAI hanya melihat jumlah bawah/atas; pegawai invalid/kosong bisa luput, bukan bukti semua data valid |
| U08 | Simulasi UMK!C12:C16 | Jumlah pegawai manual terpisah dari input pegawai; total simulasi bukan payroll aktual |
| U09 | Simulasi UMK!23:42 | Daftar bawah UMK berhenti pada 20 hasil; web perlu menampilkan seluruh hasil |
| U10 | Input Karyawan/Evaluasi Jabatan | Batas template 200 pegawai/20 jabatan; bukan batas bisnis yang perlu diwariskan |
| U11 | MIN di skala | Skala terhenti pada maksimum; tidak ada aturan menurunkan gaji aktual yang di atas maksimum |
| U12 | Seluruh workbook dan DOCX | Belum ada entitas keputusan resmi, tanggal berlaku, revisi, approval, audit trail atau snapshot |
| M01 | S31 vs proyeksi D37; probe dua tugas | Dua tugas kecil menghasilkan 2 orang di formulir tetapi 1 FT di proyeksi; asumsi pooling berbeda |
| M02 | R15 / proyeksi E36; probe kapasitas nol | Input kapasitas nol menghasilkan kebutuhan 0 karena IFERROR, bukan error yang terlihat |
| M03 | N15/Q15 dan SUMIF proyeksi | Level tidak dikenal dianggap operator; tipe tidak dikenal dianggap PT di formulir tetapi tidak masuk kelompok FT/PT proyeksi |
| M04 | C6 dan judul/header literal | Mengganti tahun input tidak mengganti label Jan-27 dst; web perlu periode dinamis |
| M05 | Sheet1!M7, J5 | Dropdown dependent belum berfungsi; ganti dengan relasi unit–jabatan yang benar |
| M06 | Proyeksi Q13 | `IF(C13="Full-time",P13/21,P13/2)` hanya di baris pertama, memakai konstanta 21/2, tidak digunakan total; maksud bisnis belum jelas |
| M07 | Rumus proyeksi D13:O28 | Frekuensi/jam bulanan tetap meskipun hari kerja berubah; putuskan kebijakan aktivitas harian |
| M08 | SUMIF proyeksi | Pooling hanya FT/PT, tidak membatasi kompatibilitas keahlian/jabatan/shift |
| M09 | Tidak ada input existing headcount | “Target Rekrut/Alokasi” adalah kebutuhan total, bukan jumlah tambahan rekrut setelah dikurangi pegawai tersedia |
| M10 | MAX(1, interval) | Interval kosong/0/negatif menjadi 1; bulan terbalik bisa menghasilkan nol diam-diam |
| M11 | F7/F8 dan deskripsi G7/G8 | 1/0,6 = 1,6667; 1/0,3 = 3,3333, bukan tepat 1,70/3,40 seperti teks bantuan |
| M12 | Kedua paket/formula | Tidak ada link langsung manpower–upah atau OKR; penggabungan anggaran merupakan fitur baru |

U03/U04/M03/M10 menggambarkan perilaku formula terhadap input tidak valid;
beberapa probe mengisi via COM sehingga tidak membuktikan input itu lolos dialog
validasi interaktif Excel. Perilaku ini tetap relevan untuk impor/API web.

## 6. Dokumen pendukung

**PDF, empat halaman:** urutan pengisian, ringkasan rumus, contoh persentase,
penjelasan bahwa paket tidak mencakup payroll/slip gaji/integrasi.
Narasi formula sejalan dengan pola utama workbook; PDF bukan definisi lengkap
penanganan error, kapasitas baris atau batas input.

**Format-Lampiran-SSU.docx:** identitas perusahaan/wilayah/UMK; tabel struktur
lima golongan; skala masa kerja; daftar jabatan/skor/grade.
Skala contoh hanya memberi baris 0, 1, “2 sampai 10” dan belum membedakan tiga
pendidikan seperti workbook. Web perlu keluaran lebih lengkap.

**Contoh-Surat-Pemberitahuan-Karyawan.docx:** kop, nomor/tanggal, nama, jabatan,
golongan, rentang skala, gaji pokok saat ini, penandatangan.
Template berupa placeholder manual, tidak ada integrasi mail merge workbook.
Makna “rentang untuk masa kerja Anda” perlu ditetapkan: formula individual
menghasilkan satu angka rekomendasi, sedangkan struktur menghasilkan rentang.

Rujukan hukum yang tertulis dalam paket dicatat sebagai isi sumber, belum
diverifikasi dalam analisis teknis ini. Jangan menganggap tanggal/nomor pasal
di template otomatis menjadi dasar kebijakan penetapan sekolah.

## 7. Rancangan migrasi yang disarankan (bukan perilaku Excel)

### Data yang perlu dikelola

- Versi kebijakan upah: periode/tanggal berlaku, wilayah, dasar UMK, parameter,
  faktor/bobot, rentang grade, aturan pendidikan.
- Evaluasi jabatan: ID jabatan HIBRO, versi kebijakan, lima level, skor/grade,
  alasan/evidence penilaian.
- Snapshot pegawai: ID HIBRO, jabatan, pendidikan, masa kerja pada tanggal acuan,
  gaji pokok lama. Sumber gaji lama perlu dipastikan pada audit HIBRO.
- Perhitungan dan penetapan: input snapshot, versi rumus, skala rekomendasi,
  nominal keputusan, alasan jika berbeda, tanggal berlaku, pemeriksa/penetap.
- Rencana manpower: periode/unit/posisi, kapasitas, kalender, produktivitas,
  aktivitas, jadwal, hasil eksak/bulat bulanan, serta pegawai tersedia jika
  akan menghitung gap.

### Halaman/modul

1. Kebijakan dan parameter upah.
2. Evaluasi jabatan dan grading.
3. Struktur/skala upah.
4. Posisi gaji pegawai dan penanganan data invalid.
5. Simulasi UMK/anggaran (label estimasi midpoint harus jelas).
6. Draft, pemeriksaan, penetapan dan riwayat.
7. Lampiran SSU dan surat individual.
8. Parameter manpower, aktivitas, proyeksi bulanan dan gap jika disepakati.

### Akses yang telah disepakati dalam diskusi

Role dasar HIBRO + penugasan HRIS + lingkup unit/pegawai:
- Admin pengelola upah yang ditunjuk: detail nominal dan draft.
- Admin TU lain: administrasi/manpower sesuai tugas, tanpa nominal individu.
- Kepsek: pemeriksa lingkup unit; nominal individu jika mendapat mandat.
- Direktur: penetap sesuai lingkup kewenangannya.
- Superadmin: teknis; penugasan bisnis upah terpisah.

Lihat, edit draft, menetapkan, ekspor dan lingkup data menjadi izin terpisah.
OKR tidak digunakan dalam rumus dua workbook.

## 8. Batas pembuktian dan pekerjaan selanjutnya

| Pertanyaan | Status |
|---|---|
| Semua sheet dan formula ditemukan? | Selesai dalam dua file yang diberikan, termasuk hidden sheet |
| Input, validasi, proteksi, grafik, drawing dan dokumen pendukung? | Diinventarisasi; logo dilihat, teks drawing dibaca |
| Rumus dan hasil dasar benar-benar dijalankan? | Ya, Excel 16.0, baseline semua sheet |
| Kasus batas penting diuji? | 43 pemeriksaan lulus, bukan enumerasi seluruh kombinasi |
| PDF/Word tercetak identik pada semua perangkat? | Belum diuji render/print Word; struktur teks dan tabel diekstrak |
| Dropdown dependent interaktif berfungsi? | Formula M7 terbukti #N/A; interaksi UI dropdown belum diuji |
| Formula web setara Excel? | Belum ada implementasi web untuk dibandingkan |
| Kebijakan tersebut resmi milik sekolah? | Belum; parameter sumber adalah contoh |
| Integrasi tabel/ID HIBRO sudah dibuktikan? | Belum; audit repository/database merupakan tahap berikutnya |

Sebelum implementasi, putuskan butir pada `KEPUTUSAN-BISNIS.md`.
Setelah itu audit HIBRO untuk pemetaan field dan identitas, lalu buat mesin hitung
dengan golden cases dari baseline/probe ini. Perubahan dari perilaku Excel harus
dicatat sebagai keputusan produk, bukan disamarkan sebagai migrasi identik.

## 9. Daftar keluaran dan reproduksi

- `*.audit.json`: seluruh sel isi/rumus/cache, metadata, input kosong berformat,
  validasi/proteksi/grafik, inventaris paket dan SHA-256.
- `*.cells.txt`: dump isi per baris; `formula-families.txt`: semua pola formula.
- `*.dependencies.json`: referensi sel eksplisit setiap formula.
- `inventory.json`: ringkasan semua sheet.
- `excel-recalculated-baseline.json`: seluruh nilai baseline setelah Excel recalc.
- `excel-probes.json`: 43 expected/actual dan observasi error M7.
- `verification-summary.json` / `*.cache-comparison.json`: hasil rekonsiliasi.
- `*.txt` dokumen: ekstraksi PDF/Word; `manpower-image1.png`: logo paket.
- `rea-evidence-bundle.json`: bukti REA yang diekspor.

Reproduksi menggunakan Python dengan openpyxl/pypdf yang sudah tersedia dan
Microsoft Excel Windows yang terpasang:

```powershell
python .\audit_workbooks.py
.\verify_excel.ps1
python .\summarize_evidence.py
```

Script audit tidak menulis workbook sumber. Script Excel membuka sumber read-only,
mengubah input hanya dalam memori, lalu menutup tanpa menyimpan. Keluaran analisis
berisi seluruh data contoh sumber; kelak bila audit memakai data nyata, akses
folder hasil perlu mengikuti hak akses nominal pegawai.
