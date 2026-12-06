/**
 * Mesin hitung upah: skor jabatan, grade, struktur/skala upah, posisi gaji,
 * dan simulasi UMK.
 *
 * Semua fungsi murni (tanpa database/UI). Parameter kebijakan wajib diberikan
 * pemanggil; parameter di `policy-examples.js` hanya contoh.
 */

import { ok, fail, roundHalfAwayFromZero } from './result.js';

const JUMLAH_FAKTOR = 5;

function validateFiveNumbers(value, label) {
  if (!Array.isArray(value) || value.length !== JUMLAH_FAKTOR) {
    return `${label} harus berisi ${JUMLAH_FAKTOR} angka.`;
  }
  if (!value.every((item) => typeof item === 'number' && Number.isFinite(item))) {
    return `${label} harus berupa angka berhingga.`;
  }
  return null;
}

function validateWeights(weights) {
  const error = validateFiveNumbers(weights, 'Bobot faktor');
  if (error) return error;
  if (weights.some((weight) => weight < 0)) return 'Bobot faktor tidak boleh negatif.';
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (Math.abs(total - 1) > 1e-9) {
    return `Total bobot faktor harus 1 (sekarang ${total}).`;
  }
  return null;
}

function validateGradeTable(gradeTable) {
  if (!Array.isArray(gradeTable) || gradeTable.length === 0) {
    return 'Tabel grade belum tersedia.';
  }
  for (const row of gradeTable) {
    if (
      !row ||
      typeof row.grade !== 'string' ||
      !Number.isFinite(row.min) ||
      !Number.isFinite(row.max) ||
      row.min > row.max
    ) {
      return 'Tabel grade tidak sah (grade/min/max wajib terisi dan min <= max).';
    }
  }
  return null;
}

/**
 * Skor jabatan = ROUND(100 x SUM(level_faktor x bobot_faktor), 0).
 * Lima level wajib lengkap dan bernilai 1..5; bobot wajib berjumlah 1.
 *
 * @param {number[]} levels level lima faktor (1..5), urutan mengikuti bobot
 * @param {number[]} weights bobot lima faktor (total 1)
 */
export function scoreJob(levels, weights) {
  const levelError = validateFiveNumbers(levels, 'Level faktor');
  if (levelError) return fail('invalid', 'LEVEL_TIDAK_LENGKAP', levelError);
  if (levels.some((level) => level < 1 || level > 5)) {
    return fail('invalid', 'LEVEL_DI_LUAR_RENTANG', 'Setiap level faktor harus 1 sampai 5.');
  }

  const weightError = validateWeights(weights);
  if (weightError) return fail('invalid', 'BOBOT_TIDAK_VALID', weightError);

  const contributions = levels.map((level, index) => level * weights[index]);
  const totalContribution = contributions.reduce((sum, value) => sum + value, 0);
  const score = roundHalfAwayFromZero(100 * totalContribution);

  return ok({ score, contributions });
}

/**
 * Grade jabatan dari skor memakai batas bawah (LOOKUP), bukan batas atas.
 * Skor di luar rentang tabel (mis. < 100 atau > 500) bukan grade valid.
 *
 * @param {number} score
 * @param {Array<{grade: string, min: number, max: number}>} gradeTable
 */
export function gradeForScore(score, gradeTable) {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return fail('incomplete', 'SKOR_TIDAK_TERSEDIA', 'Skor jabatan belum tersedia.');
  }

  const tableError = validateGradeTable(gradeTable);
  if (tableError) return fail('invalid', 'TABEL_GRADE_TIDAK_VALID', tableError);

  const sorted = [...gradeTable].sort((a, b) => a.min - b.min);
  const lowerBound = sorted[0].min;
  const upperBound = sorted[sorted.length - 1].max;
  if (score < lowerBound || score > upperBound) {
    return fail(
      'invalid',
      'SKOR_DI_LUAR_RENTANG',
      `Skor ${score} di luar rentang grade ${lowerBound}-${upperBound}.`
    );
  }

  // Excel memakai LOOKUP batas bawah; kolom batas maksimum hanya penyajian.
  const match = sorted.reduce((found, row) => (score >= row.min ? row : found), null);
  if (!match) {
    return fail('invalid', 'GRADE_TIDAK_DITEMUKAN', `Tidak ada grade untuk skor ${score}.`);
  }

  return ok(match.grade);
}

/**
 * Struktur upah lima grade.
 * - Minimum grade I = UMK.
 * - Minimum berikutnya = ROUND(minimum sebelumnya x (1 + jarak), 0).
 * - Maksimum = ROUND(minimum x (1 + lebar), 0).
 * - Midpoint = ROUND((minimum + maksimum) / 2, 0).
 * Pembulatan terjadi di setiap tahap (bukan satu rumus pangkat).
 *
 * @param {{umk: number, gradeGap: number, rangeWidth: number, grades: string[]}} input
 */
export function buildSalaryStructure({ umk, gradeGap, rangeWidth, grades }) {
  if (!Number.isFinite(umk) || umk <= 0) {
    return fail('incomplete', 'UMK_TIDAK_DITETAPKAN', 'UMK acuan belum ditetapkan.');
  }
  if (!Number.isFinite(gradeGap) || gradeGap < 0) {
    return fail('invalid', 'JARAK_GRADE_TIDAK_VALID', 'Jarak antar golongan harus angka >= 0.');
  }
  if (!Number.isFinite(rangeWidth) || rangeWidth < 0) {
    return fail('invalid', 'LEBAR_RENTANG_TIDAK_VALID', 'Lebar rentang harus angka >= 0.');
  }
  if (!Array.isArray(grades) || grades.length === 0) {
    return fail('incomplete', 'GRADE_BELUM_DITETAPKAN', 'Daftar golongan belum tersedia.');
  }
  if (grades.some((grade) => typeof grade !== 'string' || grade.trim() === '')) {
    return fail('invalid', 'LABEL_GRADE_TIDAK_VALID', 'Setiap golongan harus punya label.');
  }

  const structure = [];
  let minimum = umk;

  for (const grade of grades) {
    const maximum = roundHalfAwayFromZero(minimum * (1 + rangeWidth));
    const midpoint = roundHalfAwayFromZero((minimum + maximum) / 2);

    structure.push({
      grade,
      minimum,
      maximum,
      midpoint,
      width: maximum - minimum,
    });

    minimum = roundHalfAwayFromZero(minimum * (1 + gradeGap));
  }

  return ok(structure);
}

/**
 * Skala upah individual:
 * MIN(maksimum_grade, ROUND(minimum_grade x (1 + kenaikan x masa_kerja + tambahan_pendidikan), 0)).
 *
 * Perbedaan yang disengaja dari Excel (lihat README U03/U04):
 * - pendidikan yang belum dipetakan -> `incomplete`, bukan diam-diam SMA;
 * - masa kerja negatif -> `invalid`, bukan skala di bawah minimum.
 * Untuk meniru Excel, kirim `policy.fallbackEducationRate` (mis. 0).
 *
 * @param {{
 *   range: {minimum: number, maximum: number},
 *   yearsOfService: number,
 *   education: string,
 *   policy: {tenureRate: number, educationRates?: Record<string, number>, fallbackEducationRate?: number}
 * }} input
 */
export function individualSalaryScale({ range, yearsOfService, education, policy }) {
  if (
    !range ||
    !Number.isFinite(range.minimum) ||
    !Number.isFinite(range.maximum) ||
    range.maximum < range.minimum
  ) {
    return fail('invalid', 'RENTANG_GRADE_TIDAK_VALID', 'Rentang grade tidak sah.');
  }
  if (typeof yearsOfService !== 'number' || !Number.isFinite(yearsOfService)) {
    return fail('incomplete', 'MASA_KERJA_TIDAK_TERSEDIA', 'Masa kerja belum tersedia.');
  }
  if (yearsOfService < 0) {
    return fail('invalid', 'MASA_KERJA_NEGATIF', 'Masa kerja tidak boleh negatif.');
  }
  if (!Number.isFinite(policy?.tenureRate) || policy.tenureRate < 0) {
    return fail('invalid', 'PARAMETER_MASA_KERJA_TIDAK_VALID', 'Kenaikan masa kerja belum sah.');
  }

  const educationRates = policy?.educationRates ?? {};
  let educationBonus = educationRates[education];

  if (typeof educationBonus !== 'number' || !Number.isFinite(educationBonus)) {
    if (Number.isFinite(policy?.fallbackEducationRate)) {
      educationBonus = policy.fallbackEducationRate;
    } else {
      return fail(
        'incomplete',
        'PENDIDIKAN_TIDAK_DIPETAKAN',
        `Pendidikan "${education ?? ''}" belum dipetakan ke tambahan upah.`
      );
    }
  }

  const raw = roundHalfAwayFromZero(
    range.minimum * (1 + policy.tenureRate * yearsOfService + educationBonus)
  );
  const value = Math.min(range.maximum, raw);

  return ok({ value, raw, cappedAtMaximum: raw > range.maximum });
}

/**
 * Status posisi gaji mengikuti urutan Excel:
 * - gaji < skala  -> DI BAWAH SKALA
 * - gaji > maksimum -> DI ATAS RENTANG
 * - selain itu -> SESUAI (termasuk tepat di skala/maksimum)
 *
 * @param {{salary: number, recommended: number, maximum: number}} input
 */
export function salaryStatus({ salary, recommended, maximum }) {
  if (!Number.isFinite(salary) || salary < 0) {
    return fail('invalid', 'GAJI_TIDAK_VALID', 'Gaji aktual harus angka >= 0.');
  }
  if (!Number.isFinite(recommended) || !Number.isFinite(maximum)) {
    return fail('incomplete', 'SKALA_TIDAK_TERSEDIA', 'Skala rekomendasi belum dapat dihitung.');
  }

  if (salary < recommended) return ok('DI BAWAH SKALA');
  if (salary > maximum) return ok('DI ATAS RENTANG');
  return ok('SESUAI');
}

/**
 * Compa-ratio = gaji aktual / midpoint grade.
 * @param {{salary: number, midpoint: number}} input
 */
export function compaRatio({ salary, midpoint }) {
  if (!Number.isFinite(salary) || salary < 0) {
    return fail('invalid', 'GAJI_TIDAK_VALID', 'Gaji aktual harus angka >= 0.');
  }
  if (!Number.isFinite(midpoint) || midpoint <= 0) {
    return fail('incomplete', 'MIDPOINT_TIDAK_TERSEDIA', 'Midpoint grade belum tersedia.');
  }
  return ok(salary / midpoint);
}

/**
 * Simulasi kenaikan UMK berbasis midpoint (estimasi, bukan payroll aktual).
 *
 * @param {{
 *   currentUmk: number,
 *   newUmk: number,
 *   headcountByGrade: Record<string, number>,
 *   policy: {gradeGap: number, rangeWidth: number, grades: string[]}
 * }} input
 */
export function simulateUmk({ currentUmk, newUmk, headcountByGrade, policy }) {
  if (!Number.isFinite(currentUmk) || currentUmk <= 0) {
    return fail('incomplete', 'UMK_LAMA_TIDAK_DITETAPKAN', 'UMK lama belum ditetapkan.');
  }
  if (!Number.isFinite(newUmk) || newUmk <= 0) {
    return fail('incomplete', 'UMK_BARU_TIDAK_DITETAPKAN', 'UMK baru belum ditetapkan.');
  }

  const oldStructure = buildSalaryStructure({
    umk: currentUmk,
    gradeGap: policy?.gradeGap,
    rangeWidth: policy?.rangeWidth,
    grades: policy?.grades,
  });
  if (oldStructure.status !== 'ok') return oldStructure;

  const newStructure = buildSalaryStructure({
    umk: newUmk,
    gradeGap: policy.gradeGap,
    rangeWidth: policy.rangeWidth,
    grades: policy.grades,
  });
  if (newStructure.status !== 'ok') return newStructure;

  if (!headcountByGrade || typeof headcountByGrade !== 'object') {
    return fail(
      'incomplete',
      'JUMLAH_PEGAWAI_TIDAK_TERSEDIA',
      'Jumlah pegawai per grade belum tersedia.'
    );
  }

  for (const [grade, count] of Object.entries(headcountByGrade)) {
    if (!policy.grades.includes(grade)) {
      return fail(
        'invalid',
        'GRADE_TIDAK_DIKENAL',
        `Grade "${grade}" tidak ada di daftar golongan.`
      );
    }
    if (!Number.isFinite(count) || count < 0) {
      return fail(
        'invalid',
        'JUMLAH_PEGAWAI_TIDAK_VALID',
        `Jumlah pegawai grade "${grade}" tidak sah.`
      );
    }
  }

  let headcountTotal = 0;
  let monthlyOld = 0;
  let monthlyNew = 0;

  for (const oldRow of oldStructure.value) {
    const newRow = newStructure.value.find((row) => row.grade === oldRow.grade);
    const count = headcountByGrade[oldRow.grade] ?? 0;

    headcountTotal += count;
    monthlyOld += count * oldRow.midpoint;
    monthlyNew += count * newRow.midpoint;
  }

  return ok({
    basis: 'midpoint-estimate',
    changePct: (newUmk - currentUmk) / currentUmk,
    headcountTotal,
    oldStructure: oldStructure.value,
    newStructure: newStructure.value,
    monthly: { old: monthlyOld, new: monthlyNew, delta: monthlyNew - monthlyOld },
    annual: { old: monthlyOld * 12, new: monthlyNew * 12, delta: (monthlyNew - monthlyOld) * 12 },
  });
}
