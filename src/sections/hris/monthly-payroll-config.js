export const monthlyPayroll = {
  benefit: {
    title: 'Fasilitas & Manfaat Nonkas',
    workspace: 'hris_benefit_workspace',
    missing: 'Pasang migrasi 58 setelah 57 untuk Fasilitas & Manfaat Nonkas.',
    description:
      'Catat manfaat individual atau bersama di cabang penggajian. Total dan selisih menunjukkan biaya lembaga di luar THP.',
  },
  refund: {
    title: 'Penggantian Biaya Dinas',
    workspace: 'hris_refund_workspace',
    missing: 'Pasang migrasi 57 setelah 56 untuk Penggantian Biaya Dinas.',
    description:
      'Reimbursement per pegawai dan cabang di luar THP. Total menunjukkan rencana penggantian setelah panjar.',
  },
  deduction: {
    title: 'Potongan Lain',
    workspace: 'hris_deduction_workspace',
    missing: 'Pasang migrasi 56 setelah 55 untuk Potongan Lain.',
    description:
      'Rencanakan kasbon, angsuran, koperasi dan titipan sukarela untuk satu pembayaran upah per bulan.',
  },
  tax_profile: {
    title: 'Profil Pajak',
    workspace: 'hris_tax_workspace',
    missing: 'Pasang migrasi 55 setelah 54 untuk Profil Pajak.',
    description:
      'Profil tahunan pegawai tetap dalam negeri dengan satu pemberi kerja. Periksa status PTKP berdasarkan bukti awal tahun.',
  },
  pph21: {
    title: 'PPh 21',
    workspace: 'hris_tax_workspace',
    missing: 'Pasang migrasi 55 setelah 54 untuk PPh 21.',
    description:
      'Rencana pemotongan pegawai tetap. Masa terakhir memperhitungkan pajak sebelumnya dan menandai kelebihan potong.',
  },
  health: {
    title: 'BPJS Kesehatan',
    workspace: 'hris_bpjs_workspace',
    missing: 'Pasang migrasi 54 setelah 53 untuk BPJS Kesehatan.',
    description:
      'Rencana JKN pegawai penerima upah. Periksa wilayah dan minimum resmi SSU untuk tahun iuran.',
  },
  employment: {
    title: 'BPJS Ketenagakerjaan',
    workspace: 'hris_bpjs_workspace',
    missing: 'Pasang migrasi 54 setelah 53 untuk BPJS Ketenagakerjaan.',
    description:
      'Rencana JHT, JP, JKK dan JKM untuk penerima upah. JKP dicatat tanpa menambah tagihan.',
  },
  adjustment: {
    workspace: 'hris_adjustment_workspace',
    missing: 'Prorata, Rapel & Koreksi belum tersedia. Periksa pemasangan migrasi 53 setelah 52.',
    title: 'Prorata, Rapel & Koreksi',
    description:
      'Hitung perubahan penghasilan dari keputusan bulan asal. Rekap hanya memuat selisih pada bulan rencana.',
    action: 'hris_adjustment_action',
    guide:
      'Isi satu baris per komponen dan bulan asal. Hanya selisih yang masuk rekap. Periksa agar perubahan belum dicatat di modul lain.',
    none: 'Saya memastikan tidak ada penyesuaian bulan ini (Rp0)',
    add: 'Tambah penyesuaian',
    basis: 'Dasar usulan',
    basisHelp: 'Cantumkan kebijakan dan hasil pemeriksaan TU.',
  },
  bonus: {
    workspace: 'hris_bonus_workspace',
    missing: 'Insentif & Bonus belum tersedia. Periksa pemasangan migrasi 48.',
    title: 'Insentif & Bonus',
    description:
      'Rencanakan penghasilan per program sesuai periode penilaian, bukti dan kebijakan HSIBS.',
    action: 'hris_bonus_action',
    guide:
      'Gunakan satu baris per program. Periksa hak, dokumen dan kemungkinan rangkap dengan honorarium, tunjangan atau lembur.',
    none: 'Saya memastikan tidak ada insentif atau bonus bulan ini (Rp0)',
    add: 'Tambah komponen',
    basis: 'Dasar penetapan dan perhitungan',
    basisHelp: 'Cantumkan rujukan pemeriksaan dan perhitungan yang berlaku di HSIBS.',
  },
  overtime: {
    workspace: 'hris_overtime_workspace',
    missing: 'Lembur belum tersedia. Periksa pemasangan migrasi 43 setelah 42.',
    title: 'Lembur',
    description:
      'Rencana jam dan upah lembur pegawai bulanan. Periksa jadwal kerja, surat perintah dan persetujuan pegawai.',
    action: 'hris_overtime_action',
    guide:
      'Hanya jam tambahan di luar jadwal kerja normal. Periksa agar tugas tidak dihitung ganda dengan honor atau tunjangan. Batas umum termasuk hari libur adalah 4 jam sehari dan 18 jam Senin–Minggu.',
    none: 'Saya memastikan tidak ada lembur bulan ini (Rp0)',
    add: 'Tambah tanggal lembur',
    basis: 'Rujukan perintah lembur',
    basisHelp:
      'Cantumkan nomor surat atau perintah digital untuk seluruh tanggal. Sertakan dasar penugasan hari libur bila ada.',
  },
  honor: {
    workspace: 'hris_honor_workspace',
    missing: 'Honorarium belum tersedia. Periksa pemasangan migrasi 42 setelah 41.',
    title: 'Honorarium & Penghasilan Tambahan',
    description:
      'Kelola honor kelebihan JP, guru pengganti, pembimbing, penguji dan panitia sesuai surat tugas.',
    dialogTitle: 'Honorarium',
    action: 'hris_honor_action',
    guide:
      'Catat tugas tambahan untuk bulan ini. Pastikan tugas belum tercakup dalam gaji pokok, tunjangan atau lembur.',
    none: 'Saya memastikan tidak ada honor bulan ini (Rp0)',
    add: 'Tambah penugasan',
    basis: 'Dasar penugasan dan tarif',
    basisHelp: 'Cantumkan surat tugas, dasar tarif dan rujukan perhitungan volume.',
  },
  variable: {
    workspace: 'hris_variable_workspace',
    missing: 'Tunjangan Tidak Tetap belum tersedia. Periksa pemasangan migrasi 41 setelah 40.',
    title: 'Tunjangan Tidak Tetap',
    description:
      'Rencanakan uang makan, transport dan piket sesuai bulan hak. Komponen ini tidak masuk pemeriksaan minimum gaji pokok.',
    dialogTitle: 'Tunjangan tidak tetap',
    action: 'hris_variable_action',
    guide:
      'Masukkan rencana untuk bulan ini saja. Kuantitas tidak diambil dari absensi atau jadwal HIBRO.',
    none: 'Saya memastikan tidak ada tunjangan tidak tetap bulan ini (Rp0)',
    add: 'Tambah komponen',
    basis: 'Dasar usulan',
    basisHelp: 'Rujukan dokumen, tarif dan perhitungan.',
  },
};
