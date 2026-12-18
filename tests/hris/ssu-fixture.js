// Angka simulator untuk uji regresi saja.
export const base = [2401962, 3831926, 5938885, 5999443],
  initialBounds = [150, 200, 250, 300, 350, 400, 450, 500],
  rubric = [
    ['SMP ke bawah', 'SMA atau SMK', 'D3', 'S1', 'S2 ke atas'],
    [
      'Kurang dari 1 tahun',
      '1 sampai 3 tahun',
      '3 sampai 5 tahun',
      '5 sampai 8 tahun',
      'Lebih dari 8 tahun',
    ],
    [
      'Tugas rutin, diawasi langsung',
      'Tugas sendiri, dilaporkan ke atasan',
      'Mengatur tim kecil atau satu lingkup kerja',
      'Mengatur unit dan anggaran kecil',
      'Bertanggung jawab atas divisi atau keputusan strategis',
    ],
    [
      'Prosedur tetap, sedikit variasi',
      'Prosedur tetap dengan beberapa variasi',
      'Perlu analisis dan memilih dari beberapa cara',
      'Masalah lintas fungsi, perlu penilaian mandiri',
      'Keputusan kompleks, dampak besar, minim pedoman',
    ],
    [
      'Kantor, risiko rendah',
      'Kantor dengan tekanan waktu',
      'Lapangan atau shift, risiko sedang',
      'Lapangan berisiko, kerja shift malam',
      'Lingkungan berisiko tinggi, perlu APD khusus',
    ],
  ];
export function simulationParameters(date) {
  return {
    date,
    umk: [...base],
    gap: 12,
    width: 40,
    step: 1,
    interval: 1,
    limit: 31,
    unit: 1,
    bonus: [0, 2, 4, 6, 8],
    bounds: [...initialBounds],
    budget: 0,
    growth: 4,
    budgetGrowth: 0,
    factors: ['Pendidikan', 'Pengalaman', 'Tanggung jawab', 'Kompleksitas', 'Kondisi kerja'].map(
      (n, i) => ({ n, w: [20, 20, 25, 20, 15][i], r: rubric[i].slice() })
    ),
    jobs: [],
    staff: [],
  };
}
