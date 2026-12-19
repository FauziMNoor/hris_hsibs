export const kinds = {
  fixed: 'Tunjangan tetap',
  variable: 'Tunjangan tidak tetap',
  honor: 'Honorarium & Penghasilan Tambahan',
  overtime: 'Lembur',
  thr: 'THR keagamaan',
  bonus: 'Insentif dan bonus',
  employee: 'Iuran pegawai',
  tax: 'Pajak',
  deduction: 'Potongan lain',
  employer: 'Iuran lembaga',
  benefit: 'Fasilitas nonkas',
  refund: 'Penggantian biaya',
};
export const frequencies = { monthly: 'Bulanan', annual: 'Tahunan', once: 'Sekali bayar' };
export const methods = {
  amount: 'Nominal',
  basePercent: 'Persentase gaji pokok',
  day: 'Per hari',
  hour: 'Per jam',
  jp: 'Per JP',
  shift: 'Per shift',
  activity: 'Per kegiatan',
  rule: 'Aturan khusus',
};
export const reviews = {
  tax: 'Objek PPh 21',
  health: 'Dasar BPJS Kesehatan',
  employment: 'Dasar BPJS Ketenagakerjaan',
  thr: 'Dasar THR',
  overtime: 'Dasar lembur',
  prorate: 'Dihitung prorata',
  stack: 'Boleh dirangkap',
};
export const decisions = { review: 'Perlu ditinjau', yes: 'Ya', no: 'Tidak', na: 'Tidak relevan' };
export const groups = {
  income: 'Penghasilan',
  cut: 'Potongan',
  cost: 'Biaya lembaga',
  refund: 'Penggantian biaya',
};
export function groupOf(kind) {
  if (['employee', 'tax', 'deduction'].includes(kind)) return 'cut';
  if (['benefit', 'employer'].includes(kind)) return 'cost';
  return kind === 'refund' ? 'refund' : 'income';
}
export function blankDefinition(kind = '') {
  return {
    name: '',
    kind,
    frequency: '',
    method: '',
    eligibility: '',
    source: '',
    effective: '',
    ...Object.fromEntries(Object.keys(reviews).map((key) => [key, 'review'])),
    ...(kind === 'benefit' && { health: 'no', employment: 'no', thr: 'no', overtime: 'no' }),
  };
}

// Contoh hanya untuk prakisi. Tidak ada tarif, penerima, atau keputusan yang disahkan.
export const bpjsComponents = ['JKN', 'JHT', 'JP', 'JKK', 'JKM'].flatMap((program) =>
  (['JKK', 'JKM'].includes(program) ? ['employer'] : ['employee', 'employer']).map((kind) => ({
    code: program + (kind === 'employee' ? '_PEG' : '_HSIBS'),
    name: program + ' · ' + (kind === 'employee' ? 'Pegawai' : 'Lembaga'),
    kind,
    frequency: 'monthly',
    method: 'rule',
  }))
);
export const examples = [
  {
    code: 'T_WALI',
    name: 'Tunjangan wali kelas',
    kind: 'fixed',
    frequency: 'monthly',
    method: 'amount',
  },
  ...[
    ['F_MAKAN', 'Makan pegawai'],
    ['F_MES', 'Mes dan tempat tinggal'],
    ['F_KENDARAAN', 'Pemakaian kendaraan'],
    ['F_KOMUNIKASI', 'Fasilitas komunikasi'],
    ['F_PENDIDIKAN', 'Fasilitas pendidikan anak'],
  ].map(([code, name]) => ({
    code,
    name,
    kind: 'benefit',
    frequency: 'monthly',
    method: 'amount',
  })),
  {
    code: 'DINAS_TRANSPORT',
    name: 'Transportasi dinas',
    kind: 'refund',
    frequency: 'once',
    method: 'amount',
  },
  {
    code: 'DINAS_INAP',
    name: 'Akomodasi dinas',
    kind: 'refund',
    frequency: 'once',
    method: 'amount',
  },
  {
    code: 'DINAS_OPERASIONAL',
    name: 'Belanja operasional sekolah dan asrama',
    kind: 'refund',
    frequency: 'once',
    method: 'amount',
  },
  {
    code: 'PIKET_ASRAMA',
    name: 'Piket asrama',
    kind: 'variable',
    frequency: 'monthly',
    method: 'shift',
  },
  {
    code: 'MAKAN_HARIAN',
    name: 'Uang makan harian',
    kind: 'variable',
    frequency: 'monthly',
    method: 'day',
  },
  {
    code: 'HONOR_JP',
    name: 'Honor kelebihan jam mengajar',
    kind: 'honor',
    frequency: 'monthly',
    method: 'jp',
  },
  {
    code: 'UJI_TAHFIDZ',
    name: 'Honor penguji tahfidz',
    kind: 'honor',
    frequency: 'once',
    method: 'activity',
  },
  {
    code: 'GURU_GANTI',
    name: 'Honor guru pengganti',
    kind: 'honor',
    frequency: 'monthly',
    method: 'jp',
  },
  {
    code: 'BIMBING_TAHFIDZ',
    name: 'Honor pembimbing tahfidz',
    kind: 'honor',
    frequency: 'monthly',
    method: 'hour',
  },
  {
    code: 'PANITIA',
    name: 'Honor kepanitiaan',
    kind: 'honor',
    frequency: 'once',
    method: 'activity',
  },
  {
    code: 'DAMPING_SANTRI',
    name: 'Honor pendamping kegiatan santri',
    kind: 'honor',
    frequency: 'once',
    method: 'day',
  },
  {
    code: 'LEMBUR',
    name: 'Upah lembur',
    kind: 'overtime',
    frequency: 'monthly',
    method: 'hour',
  },
  {
    code: 'THR',
    name: 'THR keagamaan',
    kind: 'thr',
    frequency: 'annual',
    method: 'rule',
  },
  {
    code: 'INS_PEMBINAAN',
    name: 'Insentif pembinaan santri',
    kind: 'bonus',
    frequency: 'monthly',
    method: 'amount',
  },
  {
    code: 'INS_LAYANAN',
    name: 'Insentif mutu layanan',
    kind: 'bonus',
    frequency: 'once',
    method: 'rule',
  },
  {
    code: 'BONUS_TAHUNAN',
    name: 'Bonus tahunan',
    kind: 'bonus',
    frequency: 'annual',
    method: 'amount',
  },
  {
    code: 'KASBON',
    name: 'Angsuran kasbon',
    kind: 'deduction',
    frequency: 'monthly',
    method: 'amount',
  },
  {
    code: 'ANGSURAN',
    name: 'Angsuran pinjaman lembaga',
    kind: 'deduction',
    frequency: 'monthly',
    method: 'amount',
  },
  { code: 'KOPERASI', name: 'Koperasi', kind: 'deduction', frequency: 'monthly', method: 'amount' },
  {
    code: 'TITIPAN',
    name: 'Titipan sukarela',
    kind: 'deduction',
    frequency: 'monthly',
    method: 'amount',
  },
  {
    code: 'UANG_MUKA',
    name: 'Uang muka upah',
    kind: 'deduction',
    frequency: 'once',
    method: 'amount',
  },
  {
    code: 'LEBIH_BAYAR',
    name: 'Kelebihan pembayaran upah',
    kind: 'deduction',
    frequency: 'once',
    method: 'amount',
  },
  ...bpjsComponents,
  { code: 'PPH21', name: 'PPh Pasal 21', kind: 'tax', frequency: 'monthly', method: 'rule' },
  {
    code: 'T_PAJAK',
    name: 'Tunjangan pajak PPh 21',
    kind: 'variable',
    frequency: 'monthly',
    method: 'rule',
  },
];
export function latestComponents(items) {
  const latest = new Map();
  for (const item of items) {
    if (!latest.has(item.code) || latest.get(item.code).revision < item.revision)
      latest.set(item.code, item);
  }
  return [...latest.values()].sort((a, b) =>
    a.definition.name.localeCompare(b.definition.name, 'id')
  );
}
export function componentError(code, d) {
  if (!/^[A-Z][A-Z0-9_-]{1,29}$/.test(code))
    return 'Kode harus 2–30 karakter, dimulai huruf, lalu huruf, angka, garis bawah atau tanda hubung.';
  if (d.name.trim().length < 2 || !d.kind || !d.frequency || !d.method)
    return 'Lengkapi nama, kategori, frekuensi dan cara hitung.';
  if (
    d.kind === 'fixed' &&
    (d.frequency !== 'monthly' || !['amount', 'basePercent', 'rule'].includes(d.method))
  )
    return 'Tunjangan tetap harus bulanan dengan nominal, persentase atau aturan khusus.';
  if (d.kind === 'thr' && d.frequency !== 'annual') return 'Gunakan frekuensi tahunan untuk THR.';
  return '';
}
