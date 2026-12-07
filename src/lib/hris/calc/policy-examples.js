/**
 * PARAMETER CONTOH — BUKAN KEBIJAKAN RESMI.
 *
 * Semua angka di berkas ini berasal dari salah satu sumber berikut:
 * 1. Isi contoh workbook `template_excelapp_hr` (UMK, jarak, lebar, kenaikan,
 *    bobot faktor, produktivitas), atau
 * 2. Nilai yang dipakai saat probe Excel di `verify_excel.ps1` untuk menguji
 *    formula (jam FT/PT, availability, buffer) — bukan isi default workbook.
 *
 * Jangan memakai berkas ini sebagai dasar penetapan upah/manpower. Kebijakan
 * resmi harus dikunci pengguna lebih dulu (lihat KEPUTUSAN-BISNIS.md).
 */

export const EXAMPLE_MONTH_LABELS = Object.freeze([
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]);

/** Hari efektif per bulan pada Proyeksi Bulanan 2027 (input manual, bukan kalender). */
export const EXAMPLE_MONTHLY_DAYS = Object.freeze([21, 20, 22, 21, 20, 21, 22, 21, 21, 21, 22, 21]);

export const EXAMPLE_FACTOR_KEYS = Object.freeze([
  'pendidikan',
  'pengalaman',
  'tanggungJawab',
  'kompleksitas',
  'kondisiKerja',
]);

export const EXAMPLE_WAGE_POLICY = Object.freeze({
  // Input Perusahaan!C6:C12 (contoh workbook).
  umk: 5_000_000,
  gradeGap: 0.2,
  rangeWidth: 0.4,
  tenureRate: 0.04,

  // Skala Upah!C6:C8 (contoh workbook).
  educationRates: Object.freeze({ SMA: 0, D3: 0.05, S1: 0.1 }),

  grades: Object.freeze(['I', 'II', 'III', 'IV', 'V']),

  // Evaluasi Jabatan!J6:J25 + Job Grading (batas bawah dipakai untuk LOOKUP).
  gradeTable: Object.freeze([
    Object.freeze({ grade: 'I', min: 100, max: 180 }),
    Object.freeze({ grade: 'II', min: 181, max: 260 }),
    Object.freeze({ grade: 'III', min: 261, max: 340 }),
    Object.freeze({ grade: 'IV', min: 341, max: 420 }),
    Object.freeze({ grade: 'V', min: 421, max: 500 }),
  ]),

  // Bobot Faktor!D6:D10 (contoh workbook, total 100%).
  factorWeights: Object.freeze([0.2, 0.2, 0.25, 0.2, 0.15]),
});

export const EXAMPLE_MANPOWER_POLICY = Object.freeze({
  // Jam kerja dan hari efektif: nilai probe verify_excel.ps1 + C9 contoh.
  hoursPerDayFT: 8,
  hoursPerDayPT: 4,
  effectiveDaysPerMonth: 21,
  availability: 0.8,

  // Buffer hanya dipakai bila aktivitas memilih "Ya".
  bufferRate: 0.1,

  // Formulir!F6:F8 (contoh workbook).
  productivityFactors: Object.freeze({
    'Senior/Specialist': 1,
    'Junior/Supporting': 0.6,
    'Operator/New': 0.3,
  }),
});

/**
 * Durasi satu JP (menit) — CONTOH untuk pengujian mesin. Nilai resmi dibaca
 * dari `akademik_setting_jp.durasi_menit` per tahun ajaran/cabang (D16),
 * bukan dari konstanta ini.
 */
export const EXAMPLE_JP_DURATION_MINUTES = 40;

/**
 * Lead time rekrut (bulan). Sesuai keputusan D19 (7 Des 2026): 3 bulan.
 * Angka ini tetap parameter aplikasi, bukan konstanta mesin.
 */
export const EXAMPLE_LEAD_TIME_MONTHS = 3;

/**
 * CONTOH konfigurasi minimum petugas per shift (D14: konsep shift dibangun,
 * jumlah shift/jam/minimum petugas diinput di aplikasi). Tiga shift: 2/1/1.
 */
export const EXAMPLE_SHIFT_MIN_STAFF_PER_SHIFT = Object.freeze([2, 1, 1]);

/**
 * CONTOH parameter komponen anggaran (D22 memutuskan cakupan komponen; nominal
 * tarif di bawah belum ditetapkan resmi dan wajib diisi ulang di aplikasi).
 */
export const EXAMPLE_BUDGET_POLICY = Object.freeze({
  thr: Object.freeze({ month: 3, rate: 1 }),
  bpjs: Object.freeze({ employerRate: 0.1, basis: 'pokok' }),
  recruitmentCostPerHire: 1_000_000,
});
