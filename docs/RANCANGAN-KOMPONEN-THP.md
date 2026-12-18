# Dari gaji pokok ke proyeksi Take Home Pay (THP)

Lihat [perbandingan tiga aplikasi payroll dan pemeriksaan aturan](RISET-PAYROLL-INDONESIA.md)
untuk rancangan alur, pemisahan THR dari bonus, dan syarat potongan per jenis.

**Usulan untuk TU & Kepegawaian HSIBS.** Targetnya rincian penghasilan bersih
per pegawai per bulan dan dampaknya pada anggaran lembaga. Contoh komponen di
bawah perlu dipilih dan disahkan HSIBS. Rancangan ini tidak menetapkan tarif,
menjalankan pembayaran, atau menerbitkan slip gaji aktual.

## 1. Apa yang ingin dilihat TU?

| Baris rincian bulanan | Isi dan contoh calon komponen |
|---|---|
| A. Gaji pokok | Keputusan Direktur yang berlaku pada periode tersebut. Perubahan permanen melalui revisi keputusan. |
| B. Tunjangan tetap | Misalnya jabatan struktural, keluarga, atau tanggung jawab asrama bila hak bulanannya tetap selama penugasan berlaku. |
| C. Tunjangan tidak tetap | Misalnya uang makan atau transport per hari yang memenuhi syarat, atau tunjangan piket per giliran. |
| D. Penghasilan tambahan | Honor kelebihan jam pelajaran (JP), penguji, panitia, lembur. Masing-masing memiliki dasar, satuan dan persetujuan sendiri. |
| E. Penghasilan pada periode tertentu | THR, bonus, rapel kenaikan. Tampilkan hanya pada bulan yang direncanakan untuk komponen itu. |
| F. Iuran bagian pegawai | BPJS Kesehatan dan program BPJS Ketenagakerjaan seperti JHT dan JP sesuai kepesertaan dan porsi yang ditanggung pegawai. |
| G. Pajak yang dipotong | PPh 21 menurut profil pajak, perlakuan setiap komponen dan masa pajak. Tampilkan tunjangan pajak secara terpisah bila ada. |
| H. Potongan lain | Angsuran kasbon, koperasi, atau titipan sukarela seperti infak, bila ada dasar dan persetujuan yang sesuai. Catat penerima, sisa saldo dan akhir pemotongan. |
| I. Koreksi bersih | Selisih positif atau negatif dengan rujukan periode asal, alasan, bukti dan persetujuan. Jangan memasukkan ulang rapel atau potongan yang sudah tercatat di atas. |

**Penghasilan tetap = A + B**  
**Penghasilan tunai sebelum potongan = A + B + C + D + E**  
**Proyeksi THP = penghasilan tunai sebelum potongan − F − G − H + I**

Rumus ini merangkum tampilan. Hitung prorata pada baris yang terkena aturan
sebelum menjumlahkan. Petakan koreksi ke komponen asal saat menghitung pajak
dan iuran. Dasar pajak dan dasar tiap iuran dihitung tersendiri.

**Pisahkan tiga hal dari THP.**

- Penggantian biaya dinas ditampilkan terpisah bila TU juga ingin melihat total dana yang akan diterima pegawai.
- Fasilitas berupa makan atau tempat tinggal dicatat sebagai manfaat nonkas. Tinjau perlakuan pajaknya secara terpisah.
- Iuran bagian lembaga dan biaya rekrut masuk anggaran. Mengurangi THP dengan iuran bagian lembaga akan membebankan biaya tersebut ke pegawai. Untuk anggaran, hitung biaya dari komponen yang ditanggung lembaga, jangan menambahkan potongan pegawai ke penghasilan bruto.

## 2. Urutan pembangunan

| Tahap | Yang dibuat | Hasil yang bisa dipakai TU |
|---|---|---|
| 1. Master komponen dan aturan | Kode, nama, kelompok, tunai/nonkas, penanggung, penerima yang berhak, cakupan cabang/jabatan, satuan, formula, versi, tanggal berlaku, bukti dan aturan rangkap. | Satu kamus komponen untuk semua cabang. |
| 2. Penetapan tunjangan tetap | Pilih pegawai, rincian hak, periode, nominal usulan, sumber dan persetujuan Direktur. Hubungkan totalnya ke formulir gaji pokok. | Penghasilan tetap per pegawai beserta riwayatnya. |
| 3. Rencana bulanan | Input kuantitas, tarif, honor, THR, bonus dan koreksi. Bedakan asumsi simulasi dan keputusan yang disetujui. | Penghasilan tunai per bulan sebelum potongan. |
| 4. Iuran, pajak dan potongan | Profil kepesertaan dan pajak, dasar hitung, batas, aturan per periode, pembagian tanggungan, saldo angsuran dan dokumen persetujuan. | Rincian potongan dan biaya lembaga. |
| 5. Proyeksi THP dan anggaran | Rekap per pegawai, penjelasan tiap baris, selisih dari bulan lalu, status kelengkapan, tinjauan, penyimpanan versi hasil dan rekap biaya per cabang. | TU dapat menjelaskan perubahan THP dan biaya lembaga tanpa menghitung ganda pegawai. |

## 3. Hubungan dengan formulir Gaji pokok

Saat ini [dialog gaji pokok](../src/sections/hris/ssu-salary-dialog.jsx)
meminta total tunjangan tetap dan rujukan dokumen. [Validasi server](../db/hris/36_ssu_governance.sql)
memeriksa minimum dan porsi pokok serta mencocokkan nilai dengan keputusan
`fixed_allowance` bila tersedia. Isian verifikasi tidak menetapkan hak baru.

Usulan alur tahap 2 untuk tanggal berlaku yang dipilih TU

1. Ambil rincian tunjangan tetap yang disetujui, tampilkan total hanya-baca beserta tombol **Lihat rincian** dan sumber keputusan. Total adalah ringkasan rincian. Hitung sekali saja.
2. Jika belum ada keputusan, tampilkan **Belum ditetapkan** dan tindakan **Atur tunjangan** bagi pemegang mandat. Pada masa transisi, simpan deklarasi lama sebagai bukti verifikasi saja. Nilai nol memerlukan konfirmasi eksplisit bahwa pegawai tidak menerima tunjangan tetap.
3. Periksa ulang pokok dan tunjangan saat salah satunya berubah. Jika keduanya diusulkan bersamaan, tinjau sebagai satu paket dengan rincian keputusan terpisah agar tidak terjadi ketergantungan antarformulir.
4. Simpan versi dan tanggal berlaku. Perubahan setelah pengajuan memerlukan pemeriksaan ulang. Riwayat yang telah disahkan tetap utuh.

## 4. Contoh keputusan yang perlu dibuat HSIBS

| Kasus | Keputusan yang dibutuhkan |
|---|---|
| Guru juga wali kelas dan pembina asrama | Hak apa yang bisa dirangkap, dibatasi atau dipilih salah satu? Apakah satu tugas sudah tercakup dalam pokok? |
| Uang makan | Apakah berupa fasilitas, nominal bulanan tetap, atau mengikuti jumlah hari? Klasifikasi mengikuti ketentuan pemberian. |
| Tambahan JP dan piket | Apa batas tugas reguler, satuan tambahan, tarif dan bukti persetujuannya? Bagaimana mencegah satu tugas muncul sebagai dua honor? |
| Perubahan jabatan di tengah bulan | Kapan hak lama berakhir, kapan hak baru mulai dan komponen apa yang diprorata? |
| Angsuran dan titipan | Apa dasar pemotongan, batas, tanggal berhenti, mekanisme pencabutan dan cara menangani saldo yang tersisa? |

## 5. Pemeriksaan sebelum rilis

- Gunakan master HIBRO secara baca saja. Kuantitas proyeksi diisi di HRIS tanpa menarik absensi, cuti, jadwal, upah berjalan HIBRO atau capaian OKR.
- Satu pegawai lintas cabang memiliki satu pokok. Bagi biaya menurut alokasi. Hak tambahan hanya masuk jika disetujui dan lolos aturan rangkap.
- Bedakan **belum diketahui**, **tidak berlaku**, dan **nol terkonfirmasi**. Jika ada data wajib yang belum tersedia, tampilkan subtotal yang diketahui serta alasan **THP belum lengkap**. Tandai asumsi simulasi.
- Uji pergantian periode, berakhirnya tugas, angsuran terakhir, THR yang hanya masuk sekali, koreksi dan masa pajak terakhir. Cegah potongan ganda serta tandai hasil negatif untuk ditinjau.
- Periksa mandat dan cakupan di server termasuk saat ekspor. Pisahkan pengusul dan pemutus, cegah persetujuan sendiri, simpan bukti, versi aturan dan audit.

Rujukan untuk memeriksa aturan sesuai periode sebelum implementasi meliputi
[PP 36/2021, khususnya pasal 7 dan 63–65](https://jdih.kemnaker.go.id/peraturan/baca_digital/1724)
beserta perubahannya, [panduan pembagian iuran BPJS Ketenagakerjaan](https://www.bpjsketenagakerjaan.go.id/artikel/18913/artikel-berapa-besaran-iuran-jht%2C-jkk%2C-jkm%2C-jp-dan-jkp)
dan [ketentuan pemotongan PPh 21 dari DJP](https://www.pajak.go.id/id/peraturan/wj1rkowdL2-168-tahun-2023).
