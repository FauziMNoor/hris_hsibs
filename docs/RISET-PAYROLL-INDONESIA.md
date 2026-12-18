# Riset modul payroll Indonesia untuk HSIBS

18 Desember 2026 · Usulan desain untuk TU & Kepegawaian

Pertanyaan utama bagi TU adalah “Mengapa penghasilan bersih pegawai ini berubah dari bulan lalu?” Agar bisa dijawab, setiap baris harus dapat ditelusuri ke hak pegawai, aturan yang berlaku, dan input bulan tersebut.

Kajian ini membandingkan dokumentasi publik tiga produk. Fitur dalam akun pelanggan belum diuji. Sampel ini memberi contoh alur, tanpa mengukur pangsa pasar atau menjamin kepatuhan suatu produk.

## 1. Contoh produk yang bisa dilihat langsung

| Produk dan tautan contoh | Yang ditunjukkan vendor | Usulan untuk HSIBS |
|---|---|---|
| Mekari Talenta · [Pengaturan komponen](https://help-center.talenta.co/hc/id/articles/11577189674009-Bagaimana-Cara-Mengelola-Pengaturan-Komponen-Gaji-dan-Tarifnya-Payroll-Component) dan [input sekali bayar](https://help-center.talenta.co/hc/id/articles/11234319287193-Bagaimana-Cara-Menambahkan-Nominal-Komponen-Payroll-One-Time) | Pengaturan frekuensi, prorata, pajak dan input khusus periode. | Bedakan hak berulang dengan transaksi yang hanya berlaku untuk satu bulan. Jangan salin honor panitia ke bulan berikutnya. |
| Mekari Talenta · [Proses payroll](https://help-center.talenta.co/hc/en-us/articles/11235650939673-How-to-Calculate-Employee-Payroll-Run-Payroll-New-Interface) dan [riwayat serta persetujuan](https://help-center.talenta.co/hc/en-us/articles/11200803328921-Payroll-History-Overview) | Pilih periode dan pegawai, tinjau komponen, ajukan persetujuan, kunci periode, lalu kelola penerbitan slip. | Pisahkan persetujuan hak individu dari pemeriksaan hasil bulanan. Untuk proyeksi, simpan versi hasil beserta sumber tanpa penerbitan slip aktual. |
| Gadjian · [Penggajian dan Deduction Hub](https://www.gadjian.com/features/aplikasi-penggajian-karyawan) serta [contoh pengaturan slip](https://www.gadjian.com/blog/2021/08/27/cara-membuat-slip-gaji-di-gadjian/) | Pengelolaan terpusat kasbon dan cicilan, pengaturan periode dan batas data, slip serta rekap. | Beri TU daftar potongan aktif dengan dokumen, saldo, jadwal, penghentian dan riwayat. Pisahkan batas penerimaan data dari bulan hak. |
| StaffAny PayrollAny · [Komponen gaji Indonesia](https://help.staffany.com/id/articles/15359177-pengaturan-komponen-gaji-indonesia) | Kategori komponen, kategori pajak, jenis kalkulasi dan bagian iuran pegawai atau perusahaan ditampilkan terpisah. | Pisahkan dampak kas, pajak dan biaya pemberi kerja. Gunakan formula yang telah ditinjau untuk tiap jenis komponen. Hindari menyalin pengaturan pajak contoh dari vendor. |

## 2. Contoh alur yang disarankan

| Layar | Tugas TU | Hasil |
|---|---|---|
| Master komponen | Tentukan sifat hak, satuan, frekuensi, dasar perhitungan, aturan rangkap, prorata, perlakuan pajak serta dasar tiap iuran. | Versi aturan dengan rujukan dan tanggal efektif. |
| Hak pegawai | Pilih pegawai HIBRO, tugas, cabang, periode, nominal dan bukti. Ajukan keputusan kepada Direktur. | Rincian tunjangan yang disetujui. Total tetap otomatis masuk verifikasi SSU pada tanggal yang dipilih. |
| Periode dan input | Pilih bulan dan batas data. Catat kuantitas rencana, transaksi sekali bayar, koreksi dan angsuran. | Daftar siap hitung atau alasan data kurang. |
| Pemeriksaan | Bandingkan dengan bulan sebelumnya. Buka rincian perubahan per pegawai, formula, sumber dan hasil pemeriksaan. | Daftar perkara yang perlu ditindaklanjuti sebelum persetujuan. |
| Hasil dan riwayat | Simpan versi yang ditinjau. Ralat menghasilkan versi baru dengan alasan dan kaitan ke periode asal. | Proyeksi THP per orang, total biaya lembaga, pembagian biaya per cabang dan riwayat perubahan. |

### Contoh satu pegawai dengan beberapa tugas

Seorang guru juga wali kelas dan menerima tugas menguji pada satu bulan. Contoh ini mengandaikan hak tambahan tersebut disetujui. Angka dan syarat penerimanya belum ditentukan.

| Komponen | Dasar pengisian | Bulan berikutnya |
|---|---|---|
| Pokok | Keputusan SSU aktif, satu kali per pegawai | Ikuti keputusan yang masih berlaku |
| Wali kelas | Hak bulanan tetap selama penugasan jika ditetapkan demikian | Hentikan saat hak berakhir |
| Uang makan per hari | Hari yang memenuhi syarat × tarif | Minta kuantitas bulan baru meski direkap bulanan |
| Honor penguji | Kegiatan yang disetujui, identitas kegiatan unik | Tidak dibawa otomatis |
| Cicilan | Perjanjian, jadwal dan sisa kewajiban | Berhenti saat lunas |

Jika honor penguji berakhir, TU dapat melihat berkurangnya penghasilan tunai dan perubahan pajak terkait. Selisih THP bisa berbeda dari nominal honor. Bila jumlah hari makan belum diisi, tampilkan subtotal dan alasan THP belum lengkap.

## 3. Pemeriksaan ketentuan sebelum membuat formula

Kerangka pengupahan ada pada [UU 27/2026 Pasal 134–135 dan 310](https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf). Aturan pelaksanaan sebelumnya tetap berlaku sepanjang sesuai dengan UU tersebut. Baca [PP 36/2021](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724) beserta perubahannya termasuk [PP 49/2025](https://jdih.kemnaker.go.id/peraturan/detail/2802). Periksa ulang regulasi saat menetapkan versi formula per periode.

| Topik | Implikasi bagi desain |
|---|---|
| Komposisi upah | Untuk susunan pokok dan tunjangan tetap, dengan atau tanpa tunjangan tidak tetap, periksa porsi pokok minimal 75% dari pokok ditambah tunjangan tetap. Jangan memakai THP sebagai penyebut. Lihat PP 36 Pasal 7. |
| THR keagamaan | Pisahkan dari bonus sukarela meski keduanya muncul pada bulan tertentu. Periksa kelayakan, masa kerja, dasar dan jadwal tersendiri. Lihat PP 36 Pasal 8–9 dan [SE THR 2026](https://jdih.kemnaker.go.id/asset/data_puu/2026senaker003.pdf). |
| Potongan | Menurut PP 36 Pasal 63–65, utang atau cicilan memerlukan kesepakatan atau perjanjian tertulis. Batas gabungan 50% dari setiap pembayaran berlaku untuk kelompok Pasal 63. Potongan pihak ketiga mengikuti ketentuan kuasa yang bisa dicabut, dengan pengecualian untuk kewajiban negara dan jaminan sosial sesuai aturan. Jangan menerapkan satu batas atau satu jenis dokumen ke semua baris. |
| PPh 21 | Untuk pegawai tetap, bedakan penghitungan bulan biasa dan rekonsiliasi masa pajak terakhir. Simpan riwayat pemotongan dan tangani kelebihan potong. Lihat [PMK 168/2023](https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023) dan [penjelasan DJP](https://pajak.go.id/en/node/106595). |
| Jaminan sosial | Pisahkan program, kepesertaan, dasar, batas dan porsi penanggung. Hanya bagian pegawai yang dipotong dari penghasilannya. Lihat [BPJS Ketenagakerjaan](https://www.bpjsketenagakerjaan.go.id/artikel/18913/artikel-berapa-besaran-iuran-jht%2C-jkk%2C-jkm%2C-jp-dan-jkp). Tarif dan batas JKN perlu verifikasi tersendiri sebelum implementasi. |

## 4. Batas rilis dan uji penerimaan

Prioritas pertama ialah master komponen, hak tunjangan tetap dan sambungan ke SSU. Pertahankan deklarasi lama sebagai bukti verifikasi. Jangan menjumlahkan deklarasi dan keputusan atau menganggap nilai kosong sebagai nol.

- Uji pegawai dua cabang, pergantian tugas di tengah bulan, hak rangkap, honor sekali bayar dan cicilan terakhir.
- Uji perubahan keputusan sesudah pengajuan, koreksi setelah periode dikunci, dan penghitungan ulang yang tidak menggandakan transaksi.
- Uji mandat server atas nominal, rincian, persetujuan dan ekspor. Tolak persetujuan sendiri.
- Untuk proyeksi gunakan asumsi HRIS yang diberi label. Jangan menarik absensi, cuti, jadwal atau upah berjalan HIBRO. Data untuk payroll aktual, penerbitan slip, transfer dan pelaporan memerlukan ruang lingkup operasional tersendiri.

Lihat juga [daftar komponen dan rumus tampilan THP](RANCANGAN-KOMPONEN-THP.md).
