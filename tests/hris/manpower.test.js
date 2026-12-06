/**
 * Uji mesin manpower terhadap baseline/probe Excel.
 * Sumber angka: docs/analisis-excel/excel-probes.json + verify_excel.ps1.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  activityActiveInMonth,
  activityRequirement,
  capacityForWorkType,
  combineRequirements,
  normalizeWorkType,
  projectMonthly,
  requiredByRatio,
} from '../../src/lib/hris/calc/manpower.js';
import { EXAMPLE_MANPOWER_POLICY } from '../../src/lib/hris/calc/policy-examples.js';

const POLICY = EXAMPLE_MANPOWER_POLICY;

const aktivitasDuaTugas = [
  {
    name: 'Probe-15',
    workType: 'Full-time',
    level: 'Senior/Specialist',
    useBuffer: false,
    hoursPerCycle: 1,
    frequencyPerMonth: 10,
    startMonth: 1,
    endMonth: 12,
    interval: 1,
  },
  {
    name: 'Probe-16',
    workType: 'Full-time',
    level: 'Senior/Specialist',
    useBuffer: false,
    hoursPerCycle: 1,
    frequencyPerMonth: 10,
    startMonth: 1,
    endMonth: 12,
    interval: 1,
  },
];

const aktivitasJuniorBuffer = {
  name: 'Probe-15',
  workType: 'Full-time',
  level: 'Junior/Supporting',
  useBuffer: true,
  hoursPerCycle: 1,
  frequencyPerMonth: 10,
  startMonth: 1,
  endMonth: 12,
  interval: 1,
};

test('normalisasi tipe kerja', () => {
  assert.equal(normalizeWorkType('Full-time'), 'FT');
  assert.equal(normalizeWorkType('Part-time'), 'PT');
  assert.equal(normalizeWorkType('Kontrak'), null);
});

test('kapasitas FT 134,4 jam dan PT 67,2 jam', () => {
  const ft = capacityForWorkType('FT', POLICY);
  const pt = capacityForWorkType('PT', POLICY);

  assert.equal(ft.status, 'ok');
  assert.equal(ft.value, 134.4);
  assert.equal(pt.value, 67.2);
});

test('kapasitas nol/parameter kosong tidak menjadi kebutuhan nol', () => {
  assert.equal(
    capacityForWorkType('FT', { ...POLICY, availability: 0 }).reasons[0].code,
    'KAPASITAS_NOL'
  );
  assert.equal(
    capacityForWorkType('FT', { ...POLICY, availability: 1.5 }).reasons[0].code,
    'AVAILABILITY_TIDAK_VALID'
  );
  assert.equal(
    capacityForWorkType('FT', { ...POLICY, hoursPerDayFT: undefined }).reasons[0].code,
    'PARAMETER_KAPASITAS_BELUM_DITETAPKAN'
  );
});

test('jam junior + cadangan: 10 / 0,6 x 1,1', () => {
  const result = activityRequirement(aktivitasJuniorBuffer, POLICY);

  assert.equal(result.status, 'ok');
  assert.equal(result.value.baseHours, 10);
  assert.ok(Math.abs(result.value.adjustedHours - 10 / 0.6) < 1e-12);
  assert.ok(Math.abs(result.value.bufferedHours - (10 / 0.6) * 1.1) < 1e-12);
  assert.equal(result.value.capacityHours, 134.4);
  assert.equal(result.value.headcount, 1);
});

test('dua tugas: formulir membulatkan per aktivitas (2), proyeksi pooling (1)', () => {
  const projection = projectMonthly({ activities: aktivitasDuaTugas, policy: POLICY });

  assert.equal(projection.status, 'ok');
  assert.equal(projection.value.form.headcount, 2);
  assert.equal(projection.value.months[0].headcount, 1);
  assert.equal(projection.value.peak.headcount, 1);
});

test('periode periodik: aktif Feb, Mei, Agu; Jan/Mar/Nov tidak', () => {
  const periodik = {
    ...aktivitasJuniorBuffer,
    startMonth: 2,
    endMonth: 8,
    interval: 3,
  };

  assert.equal(activityActiveInMonth(periodik, 1), false);
  assert.equal(activityActiveInMonth(periodik, 2), true);
  assert.equal(activityActiveInMonth(periodik, 3), false);
  assert.equal(activityActiveInMonth(periodik, 5), true);
  assert.equal(activityActiveInMonth(periodik, 8), true);
  assert.equal(activityActiveInMonth(periodik, 11), false);

  const projection = projectMonthly({ activities: [periodik], policy: POLICY });

  assert.equal(projection.status, 'ok');
  assert.deepEqual(
    projection.value.months.map((month) => month.headcount),
    [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]
  );
});

test('hari kerja bulanan mengubah kapasitas pembagi, bukan jam kebutuhan', () => {
  const aktivitas = {
    ...aktivitasDuaTugas[0],
    hoursPerCycle: 26,
    frequencyPerMonth: 10,
  };
  const projection = projectMonthly({ activities: [aktivitas], policy: POLICY });

  assert.equal(projection.status, 'ok');
  assert.equal(projection.value.months[0].headcount, 2, 'Jan 21 hari: ceil(260/134,4)');
  assert.equal(projection.value.months[1].headcount, 3, 'Feb 20 hari: ceil(260/128)');
  assert.equal(projection.value.peak.headcount, 3);
});

test('kapasitas nol menjadi invalid, bukan headcount 0', () => {
  const projection = projectMonthly({
    activities: aktivitasDuaTugas,
    policy: { ...POLICY, availability: 0 },
  });

  assert.equal(projection.status, 'invalid');
  assert.ok(projection.reasons.some((reason) => reason.code === 'KAPASITAS_NOL'));
});

test('level/tipe/periode tidak sah ditolak dengan sebab', () => {
  const level = projectMonthly({
    activities: [{ ...aktivitasDuaTugas[0], level: 'Expert' }],
    policy: POLICY,
  });
  assert.equal(level.status, 'invalid');
  assert.ok(level.reasons.some((reason) => reason.code === 'LEVEL_TIDAK_DIKENAL'));

  const tipe = activityRequirement({ ...aktivitasDuaTugas[0], workType: 'Harian' }, POLICY);
  assert.equal(tipe.reasons[0].code, 'TIPE_KERJA_TIDAK_DIKENAL');

  const periode = projectMonthly({
    activities: [{ ...aktivitasDuaTugas[0], startMonth: 8, endMonth: 2 }],
    policy: POLICY,
  });
  assert.equal(periode.status, 'invalid');
  assert.ok(periode.reasons.some((reason) => reason.code === 'PERIODE_BULAN_TERBALIK'));
});

test('aktivitas kosong diabaikan, bukan dihitung nol orang', () => {
  const projection = projectMonthly({
    activities: [{ name: '   ', workType: 'FT', level: 'Senior/Specialist' }],
    policy: POLICY,
  });

  assert.equal(projection.status, 'ok');
  assert.equal(projection.value.form.headcount, 0);
  assert.ok(projection.value.months.every((month) => month.headcount === 0));
});

test('pooling kustom per kompetensi dapat dikonfigurasi', () => {
  const projection = projectMonthly({
    activities: [{ ...aktivitasDuaTugas[0], poolKey: 'guru' }],
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });
  assert.equal(projection.status, 'ok');
  assert.equal(projection.value.months[0].hours.guru, 10);
  assert.equal(projection.value.months[0].headcount, 1);

  const unknownPool = projectMonthly({
    activities: [{ ...aktivitasDuaTugas[0], poolKey: 'guru' }],
    policy: POLICY,
  });
  assert.equal(unknownPool.status, 'invalid');
  assert.ok(unknownPool.reasons.some((reason) => reason.code === 'POOL_TIDAK_DIKENAL'));
});

test('rasio: ceil(populasi/rasio), rasio kosong -> incomplete', () => {
  assert.equal(requiredByRatio({ population: 204, studentsPerStaff: 20 }).value, 11);
  assert.equal(requiredByRatio({ population: 0, studentsPerStaff: 20 }).value, 0);
  assert.equal(
    requiredByRatio({ population: 204, studentsPerStaff: 0 }).reasons[0].code,
    'RASIO_TIDAK_DITETAPKAN'
  );
  assert.equal(
    requiredByRatio({ population: -1, studentsPerStaff: 20 }).reasons[0].code,
    'POPULASI_TIDAK_VALID'
  );
  assert.equal(requiredByRatio({ population: 10.5, studentsPerStaff: 20 }).status, 'invalid');
});

test('penggabungan kebutuhan: max untuk layanan sama, sum untuk berbeda', () => {
  assert.equal(
    combineRequirements({ ratioRequirement: 3, workloadRequirement: 5, relation: 'max' }).value,
    5
  );
  assert.equal(
    combineRequirements({ ratioRequirement: 3, workloadRequirement: 5, relation: 'sum' }).value,
    8
  );
  assert.equal(
    combineRequirements({ ratioRequirement: 3, workloadRequirement: 5 }).reasons[0].code,
    'HUBUNGAN_LAYANAN_BELUM_DITETAPKAN'
  );
});
