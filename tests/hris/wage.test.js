/**
 * Uji mesin upah terhadap baseline/probe Excel.
 * Sumber angka: docs/analisis-excel/excel-probes.json + README §3.3.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { EXAMPLE_WAGE_POLICY } from '../../src/lib/hris/calc/policy-examples.js';
import {
  buildSalaryStructure,
  compaRatio,
  gradeForScore,
  individualSalaryScale,
  salaryStatus,
  scoreJob,
  simulateUmk,
} from '../../src/lib/hris/calc/wage.js';

const WEIGHTS = EXAMPLE_WAGE_POLICY.factorWeights;
const GRADES = EXAMPLE_WAGE_POLICY.grades;

function gradeRow(grade) {
  return buildSalaryStructure({
    umk: EXAMPLE_WAGE_POLICY.umk,
    gradeGap: EXAMPLE_WAGE_POLICY.gradeGap,
    rangeWidth: EXAMPLE_WAGE_POLICY.rangeWidth,
    grades: GRADES,
  }).value.find((row) => row.grade === grade);
}

test('skor jabatan contoh workbook: 165, 200, 300, 365, 435', () => {
  const cases = [
    { levels: [1, 1, 1, 2, 4], score: 165, grade: 'I' },
    { levels: [2, 2, 2, 2, 2], score: 200, grade: 'II' },
    { levels: [3, 3, 3, 3, 3], score: 300, grade: 'III' },
    { levels: [3, 4, 4, 4, 3], score: 365, grade: 'IV' },
    { levels: [5, 5, 5, 4, 2], score: 435, grade: 'V' },
  ];

  for (const { levels, score, grade } of cases) {
    const result = scoreJob(levels, WEIGHTS);
    assert.equal(result.status, 'ok');
    assert.equal(result.value.score, score);
    assert.equal(gradeForScore(result.value.score, EXAMPLE_WAGE_POLICY.gradeTable).value, grade);
  }
});

test('skor jabatan menolak level/bobot tidak sah', () => {
  assert.equal(scoreJob([1, 1, 1, 1], WEIGHTS).reasons[0].code, 'LEVEL_TIDAK_LENGKAP');
  assert.equal(scoreJob([1, 1, 1, 1, 6], WEIGHTS).reasons[0].code, 'LEVEL_DI_LUAR_RENTANG');
  assert.equal(
    scoreJob([1, 1, 1, 1, 1], [0.2, 0.2, 0.2, 0.2, 0.2]).status,
    'ok',
    'total bobot 1 tetap valid'
  );
  assert.equal(
    scoreJob([1, 1, 1, 1, 1], [0.2, 0.2, 0.2, 0.2, 0.1]).reasons[0].code,
    'BOBOT_TIDAK_VALID'
  );
});

test('batas grade mengikuti LOOKUP batas bawah', () => {
  const expected = {
    100: 'I',
    180: 'I',
    180.5: 'I',
    181: 'II',
    260: 'II',
    261: 'III',
    340: 'III',
    341: 'IV',
    420: 'IV',
    421: 'V',
    500: 'V',
  };

  for (const [score, grade] of Object.entries(expected)) {
    const result = gradeForScore(Number(score), EXAMPLE_WAGE_POLICY.gradeTable);
    assert.equal(result.status, 'ok');
    assert.equal(result.value, grade, `skor ${score}`);
  }

  assert.equal(
    gradeForScore(99, EXAMPLE_WAGE_POLICY.gradeTable).reasons[0].code,
    'SKOR_DI_LUAR_RENTANG'
  );
  assert.equal(
    gradeForScore(501, EXAMPLE_WAGE_POLICY.gradeTable).reasons[0].code,
    'SKOR_DI_LUAR_RENTANG'
  );
  assert.equal(gradeForScore(null, EXAMPLE_WAGE_POLICY.gradeTable).status, 'incomplete');
});

test('struktur upah sama dengan baseline Excel', () => {
  const result = buildSalaryStructure({
    umk: EXAMPLE_WAGE_POLICY.umk,
    gradeGap: EXAMPLE_WAGE_POLICY.gradeGap,
    rangeWidth: EXAMPLE_WAGE_POLICY.rangeWidth,
    grades: GRADES,
  });

  assert.equal(result.status, 'ok');
  assert.deepEqual(
    result.value.map(({ grade, minimum, maximum, midpoint }) => ({
      grade,
      minimum,
      maximum,
      midpoint,
    })),
    [
      { grade: 'I', minimum: 5_000_000, maximum: 7_000_000, midpoint: 6_000_000 },
      { grade: 'II', minimum: 6_000_000, maximum: 8_400_000, midpoint: 7_200_000 },
      { grade: 'III', minimum: 7_200_000, maximum: 10_080_000, midpoint: 8_640_000 },
      { grade: 'IV', minimum: 8_640_000, maximum: 12_096_000, midpoint: 10_368_000 },
      { grade: 'V', minimum: 10_368_000, maximum: 14_515_200, midpoint: 12_441_600 },
    ]
  );
});

test('skala individual dan status empat pegawai contoh', () => {
  const cases = [
    { grade: 'I', years: 3, salary: 5_000_000, scale: 5_600_000, status: 'DI BAWAH SKALA' },
    { grade: 'II', years: 2, salary: 6_500_000, scale: 6_480_000, status: 'SESUAI' },
    { grade: 'III', years: 4, salary: 8_400_000, scale: 8_352_000, status: 'SESUAI' },
    { grade: 'IV', years: 6, salary: 12_500_000, scale: 10_713_600, status: 'DI ATAS RENTANG' },
  ];

  for (const item of cases) {
    const range = gradeRow(item.grade);
    const scale = individualSalaryScale({
      range,
      yearsOfService: item.years,
      education: 'SMA',
      policy: EXAMPLE_WAGE_POLICY,
    });

    assert.equal(scale.status, 'ok');
    assert.equal(scale.value.value, item.scale);

    const status = salaryStatus({
      salary: item.salary,
      recommended: scale.value.value,
      maximum: range.maximum,
    });
    assert.equal(status.value, item.status);
  }
});

test('tambahan pendidikan S1 10% dan batas masa kerja', () => {
  const range = gradeRow('I');

  const s1 = individualSalaryScale({
    range,
    yearsOfService: 3,
    education: 'S1',
    policy: EXAMPLE_WAGE_POLICY,
  });
  assert.equal(s1.value.value, 6_100_000);

  const tenYears = individualSalaryScale({
    range,
    yearsOfService: 10,
    education: 'SMA',
    policy: EXAMPLE_WAGE_POLICY,
  });
  assert.equal(tenYears.value.value, 7_000_000);
  assert.equal(tenYears.value.cappedAtMaximum, false);

  const twentyYears = individualSalaryScale({
    range,
    yearsOfService: 20,
    education: 'SMA',
    policy: EXAMPLE_WAGE_POLICY,
  });
  assert.equal(twentyYears.value.value, 7_000_000);
  assert.equal(twentyYears.value.cappedAtMaximum, true);
});

test('pendidikan belum dipetakan: incomplete, atau fallback eksplisit ala Excel', () => {
  const range = gradeRow('I');

  const strict = individualSalaryScale({
    range,
    yearsOfService: 0,
    education: 'SMP',
    policy: EXAMPLE_WAGE_POLICY,
  });
  assert.equal(strict.status, 'incomplete');
  assert.equal(strict.reasons[0].code, 'PENDIDIKAN_TIDAK_DIPETAKAN');

  const excelParity = individualSalaryScale({
    range,
    yearsOfService: 0,
    education: 'SMP',
    policy: { ...EXAMPLE_WAGE_POLICY, fallbackEducationRate: 0 },
  });
  assert.equal(excelParity.value.value, 5_000_000);
});

test('masa kerja negatif ditolak, bukan menghasilkan skala di bawah minimum', () => {
  const result = individualSalaryScale({
    range: gradeRow('I'),
    yearsOfService: -1,
    education: 'SMA',
    policy: EXAMPLE_WAGE_POLICY,
  });

  assert.equal(result.status, 'invalid');
  assert.equal(result.reasons[0].code, 'MASA_KERJA_NEGATIF');
});

test('status tepat di maksimum SESUAI, satu rupiah di atas DI ATAS RENTANG', () => {
  const range = gradeRow('I');
  const scale = individualSalaryScale({
    range,
    yearsOfService: 10,
    education: 'SMA',
    policy: EXAMPLE_WAGE_POLICY,
  });

  assert.equal(
    salaryStatus({ salary: range.maximum, recommended: scale.value.value, maximum: range.maximum })
      .value,
    'SESUAI'
  );
  assert.equal(
    salaryStatus({
      salary: range.maximum + 1,
      recommended: scale.value.value,
      maximum: range.maximum,
    }).value,
    'DI ATAS RENTANG'
  );
});

test('compa-ratio = gaji / midpoint', () => {
  const result = compaRatio({ salary: 5_000_000, midpoint: 6_000_000 });
  assert.equal(result.status, 'ok');
  assert.equal(result.value, 5_000_000 / 6_000_000);
  assert.equal(
    compaRatio({ salary: 5_000_000, midpoint: 0 }).reasons[0].code,
    'MIDPOINT_TIDAK_TERSEDIA'
  );
});

test('simulasi UMK 120 pegawai sama dengan baseline Excel', () => {
  const result = simulateUmk({
    currentUmk: 5_000_000,
    newUmk: 5_325_000,
    headcountByGrade: { I: 70, II: 30, III: 12, IV: 6, V: 2 },
    policy: EXAMPLE_WAGE_POLICY,
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.basis, 'midpoint-estimate');
  assert.equal(result.value.headcountTotal, 120);
  assert.ok(Math.abs(result.value.changePct - 0.065) < 1e-12);
  assert.equal(result.value.monthly.old, 826_771_200);
  assert.equal(result.value.monthly.new, 880_511_328);
  assert.equal(result.value.monthly.delta, 53_740_128);
  assert.equal(result.value.annual.new, 10_566_135_936);
});

test('simulasi UMK menolak grade/jumlah tidak sah', () => {
  const base = {
    currentUmk: 5_000_000,
    newUmk: 5_325_000,
    policy: EXAMPLE_WAGE_POLICY,
  };

  assert.equal(
    simulateUmk({ ...base, headcountByGrade: { VI: 1 } }).reasons[0].code,
    'GRADE_TIDAK_DIKENAL'
  );
  assert.equal(
    simulateUmk({ ...base, headcountByGrade: { I: -1 } }).reasons[0].code,
    'JUMLAH_PEGAWAI_TIDAK_VALID'
  );
  assert.equal(simulateUmk({ ...base, currentUmk: 0, headcountByGrade: {} }).status, 'incomplete');
});
