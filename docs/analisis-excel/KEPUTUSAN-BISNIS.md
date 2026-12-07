# Keputusan sebelum implementasi HRIS

Status: keputusan D1–D24 dicatat di [Lembar Keputusan](LEMBAR-KEPUTUSAN.md).
Rincian di bawah memberi konteks rancangan awal.

**Batas produk:** pemetaan pegawai, rencana kapasitas dan alokasi, rencana
upah, serta proyeksi anggaran dikelola di HRIS. HIBRO tetap menyediakan
master sebagai referensi baca. Perencanaan tidak mengambil cuti, absensi,
jadwal atau upah berjalan dari HIBRO. Persetujuan Direktur mengesahkan
rencana upah di HRIS dan tidak menjalankan payroll.

- **Fondasi:** proyek Supabase HIBRO, schema `hris`, upah sebagai rilis pertama.
  Angka contoh boleh dipakai untuk pengembangan dalam versi berlabel CONTOH.
- **Upah:** UMK per cabang (pemetaan cabang terkonfirmasi Q8: Purworejo,
  Bekasi, Sukabumi); jarak/lebar 20%/40% sementara; tahun penuh sejak
  `tanggal_awal_masuk` (100% terisi — Q6); SMA/SMK 0%, D3 5%, S1 10% —
  jenjang tertinggi S2 belum dipetakan dan 40/72 pegawai tidak punya
  pendidikan tercatat. Pakai satu jabatan dasar
  (2 pegawai tanpa `jabatan_id` perlu dilengkapi). Gaji di atas rentang
  ditandai untuk ditinjau. Direktur menetapkan dan admin upah yang ditunjuk
  menyiapkan draft. **`kepegawaian_kontrak` kosong (Q7) → tidak ada baseline
  upah lama; penetapan pertama mulai dari nol.**
- **Manpower:** guru lebih dulu; **jam mengajar per guru = input manual di
  HRIS** (D25). Layanan non-guru memakai isian hari
  efektif. Pooling FT/PT, cabang dan kompetensi; horizon 12 bulan, lead time
  3 bulan. Shift asrama didukung; jam dan minimum petugas diisi saat
  konfigurasi. Kapasitas saat ini sementara.
- **Proyeksi dan anggaran:** snapshot master dan asumsi HRIS; gap dari beban
  dan alokasi yang direncanakan di HRIS, tanpa menghitung ganda tenaga lintas unit.
  Anggaran mencakup pokok, tunjangan, THR, iuran pemberi kerja, dan biaya rekrut.
  Lowongan memakai midpoint sebagai asumsi, dan prorata memakai hari kalender.

Aturan kerja agent dan ringkasan rencana ada di `AGENTS.md` (root proyek HRIS).
Dokumen ini mencatat keputusan bisnis; jangan menambah kebijakan tanpa
persetujuan pengguna.

## Konteks lembaga — dikonfirmasi pengguna

HRIS untuk pondok/sekolah Islam, mencakup guru, musyrif/musyrifah, dan seluruh
pegawai sekolah/pondok yang tercatat di HIBRO. Master pegawai dan jabatan mengikuti
HIBRO, bukan contoh jabatan perusahaan/pabrik dalam template Excel.
Role login dan jabatan/penugasan pegawai merupakan konsep yang berbeda.

## A. Penetapan upah

1. **Skala rekomendasi vs nominal resmi.**
   **Disetujui:** mesin menghitung skala; nominal resmi dicatat melalui penetapan
   Direktur. Jika berbeda dari skala, simpan alasan.
   Rekomendasi lanjutan: tidak otomatis menurunkan gaji yang sudah di atas rentang.
2. **Parameter resmi sekolah.**
   Tetapkan wilayah/tahun/UMK acuan, bobot lima faktor, batas grade,
   jarak/lebar rentang, kenaikan masa kerja, serta tambahan pendidikan.
   Semua nilai workbook adalah contoh, bukan parameter yang otomatis berlaku.
3. **Masa kerja.**
   Tahun penuh atau proporsional bulan/hari? Tanggal mulai yang dipakai?
   Bagaimana perpindahan unit, jeda kontrak dan masa kerja sebelumnya?
4. **Pendidikan.**
   Pemetaan jenjang HIBRO ke kebijakan upah harus eksplisit, termasuk pendidikan
   di luar SMA/D3/S1. Pendidikan persyaratan jabatan dan pendidikan individu
   merupakan dua input berbeda.
5. **Pegawai dengan lebih dari satu jabatan.**
   Workbook hanya memakai satu jabatan per baris. Pilih jabatan dasar atau
   aturan khusus tanpa menduplikasi pembayaran.
6. **Tanggal berlaku dan revisi.**
   Simpan snapshot penetapan; keputusan baru menggantikan mulai tanggal tertentu,
   bukan mengubah nilai historis diam-diam.

## B. Manpower

1. **Pembulatan dan berbagi kapasitas.**
   **Disetujui:** gabungkan beban kerja sebelum pembulatan hanya untuk pekerjaan
   yang dapat ditangani kelompok pegawai yang sama.
   Rincian usulan: kebutuhan dihitung bulanan dan dikelompokkan menurut unit,
   posisi/kompetensi yang kompatibel, serta FT/PT; baru dibulatkan.
   Pertahankan kebutuhan eksak agar pengguna bisa meninjau dasar perhitungannya.
   Ini memperjelas perbedaan SUM(CEIL per aktivitas) vs CEIL(SUM jam / kapasitas).
2. **Frekuensi aktivitas harian.**
   Apakah frekuensi mengikuti hari efektif bulanan, atau jumlah tetap?
   Workbook saat ini memakai jam tetap setiap bulan aktif.
3. **Kapasitas/produktivitas.**
   Tetapkan jam FT/PT, availability, cadangan, faktor produktivitas dan kalender.
   Input belum lengkap harus berstatus belum dapat dihitung, bukan kebutuhan nol.
4. **Kebutuhan total vs tambahan rekrut.**
   Workbook menghitung total kebutuhan. Jika ingin tambahan rekrut, perlu
   data kapasitas pegawai yang sudah tersedia beserta rencana alokasinya.
5. **Catatan sumber yang belum jelas.**
   Konfirmasi maksud “limpahkan”, “dianggap kalau Commited”, dan formula
   Proyeksi Q13 (`P13/21` atau `P13/2`) sebelum dijadikan fitur.

## C. Integrasi dan akses

- Pertahankan pembagian kewenangan yang telah disepakati.
- Audit HIBRO berikutnya untuk ID pegawai/unit/jabatan, pendidikan, masa kerja,
  sumber nominal lama, role, dan pola autentikasi.
- Master pegawai berasal dari HIBRO; versi kebijakan, simulasi, penetapan dan
  rencana manpower adalah data HRIS.
- OKR belum memengaruhi perhitungan ini.

## D. Penyesuaian manpower pondok — usulan untuk pemetaan

### Sasaran fitur yang dikonfirmasi pengguna

- Kebutuhan tenaga berasal dari rasio siswa/santri dan beban kerja.
- Analisis dapat difilter per kelas dan dikaitkan dengan konteks asrama/unit.
- Proyeksi bulanan menunjukkan kebutuhan serta kapan tambahan tenaga diperlukan.
- Hasil manpower terhubung ke anggaran upah.
- Data populasi aktual HIBRO dibedakan dari proyeksi dan asumsi HRIS.

Rancangan integrasi, sumber field, gap data dan model hitung dijabarkan dalam
[`BLUEPRINT-INTEGRASI-HRIS.md`](BLUEPRINT-INTEGRASI-HRIS.md). Formula rasio,
aturan coverage dan rincian teknis di blueprint masih usulan; sasaran fitur
di atas tidak berarti angka kebijakannya sudah disahkan.

### Rincian model yang perlu ditetapkan

- Guru: bedakan jam pelajaran (JP) dan jam 60 menit; kapasitas harus memperhitungkan
  tugas mengajar serta tugas lain yang memang dimasukkan dalam model.
- Musyrif/musyrifah: kaji kebutuhan kehadiran per asrama, waktu/shift, dan kelompok
  santri; jumlah jam bulanan saja belum membuktikan kecukupan petugas pada setiap waktu.
- Pegawai pendukung: kelompokkan berdasarkan unit, kompetensi dan pola kerja aktual.
- Pegawai rangkap tugas: satu identitas pegawai dengan alokasi beberapa penugasan;
  kapasitas orang yang sama tidak boleh dihitung penuh berulang.
- Rasio santri/petugas, konversi JP, dan minimum petugas per shift belum ditetapkan.
  Jangan memasukkan angka asumsi sebagai aturan resmi pondok.

## E. Aturan teknis wajib (dikonfirmasi pengguna, 6 Des 2026)

1. **Prefix `hris_`.** Setiap tabel HRIS diawali `hris_` (mis. `hris_policy_versions`).
    Berlaku juga untuk view, fungsi/RPC, index, dan constraint. Penempatan
    disepakati di schema `hris`.
2. **Jangan ubah HIBRO dan OKR.** `D:\hibro` dan `D:\okr_hsibs` produksi. Hanya
   baca (kode, SQL, query read-only). Dilarang edit file, migrasi, DDL/DML,
   perubahan policy, rename, atau drop. Perubahan yang diperlukan harus diusulkan
   dan disetujui lebih dulu.
3. **Jangan duplikasi master.** HIBRO tetap pemilik identitas pegawai/santri.
4. **Jangan mengarang parameter.** Angka Excel = contoh; parameter resmi menunggu
   keputusan pengguna.
5. **Nominal & data pribadi** tidak boleh terekspos ke anon; otorisasi diperiksa
   di server, bukan di UI.

Ringkasan aturan dan status proyek untuk agent ada di `AGENTS.md` root.
