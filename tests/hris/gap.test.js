/**
 * Uji mesin gap kebutuhan vs kapasitas eksisting (D18/D19/D21).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { gapProjection, recruitmentStart, staffAvailability } from '../../src/lib/hris/calc/gap.js';
import { EXAMPLE_MANPOWER_POLICY } from '../../src/lib/hris/calc/policy-examples.js';

const POLICY = EXAMPLE_MANPOWER_POLICY;

const STAFF_SATU_GURU = [
  { id: 'P1', allocations: [{ poolKey: 'guru', workType: 'FT', fte: 1 }] },
];

test('kapasitas tersedia per pool: FTE x kapasitas - cuti', () => {
  const penuh = staffAvailability({ staff: STAFF_SATU_GURU, policy: POLICY, days: 21 });
  assert.equal(penuh.status, 'ok');
  assert.equal(penuh.value.byPool.guru.hours, 134.4);
  assert.equal(penuh.value.byPool.guru.allocatedFte, 1);
  assert.equal(penuh.value.headcountUnik, 1);

  const setengah = staffAvailability({
    staff: [{ id: 'P1', allocations: [{ poolKey: 'guru', workType: 'FT', fte: 0.5 }] }],
    policy: POLICY,
    days: 21,
  });
  assert.equal(setengah.value.byPool.guru.hours, 67.2);

  const cuti = staffAvailability({
    staff: [{ id: 'P1', allocations: [{ poolKey: 'guru', workType: 'FT', fte: 1, leaveHours: 20 }] }],
    policy: POLICY,
    days: 21,
  });
  assert.equal(cuti.value.byPool.guru.hours, 114.4);
});

test('orang multi-pool dihitung sekali: headcount unik dan FTE dipisah', () => {
  const result = staffAvailability({
    staff: [
      {
        id: 'P1',
        allocations: [
          { poolKey: 'guru', workType: 'FT', fte: 0.5 },
          { poolKey: 'tu', workType: 'FT', fte: 0.5 },
        ],
      },
    ],
    policy: POLICY,
    days: 21,
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.headcountUnik, 1);
  assert.equal(result.value.byPool.guru.hours, 67.2);
  assert.equal(result.value.byPool.tu.hours, 67.2);
});

test('alokasi tidak tersedia / melebihi 1 FTE / id duplikat ditolak', () => {
  const tanpaAlokasi = staffAvailability({
    staff: [{ id: 'P1' }],
    policy: POLICY,
    days: 21,
  });
  assert.equal(tanpaAlokasi.status, 'incomplete');
  assert.ok(tanpaAlokasi.reasons.some((reason) => reason.code === 'ALOKASI_TIDAK_TERSEDIA'));

  const lewatSatuFte = staffAvailability({
    staff: [
      {
        id: 'P1',
        allocations: [
          { poolKey: 'guru', workType: 'FT', fte: 0.7 },
          { poolKey: 'tu', workType: 'FT', fte: 0.7 },
        ],
      },
    ],
    policy: POLICY,
    days: 21,
  });
  assert.equal(lewatSatuFte.status, 'invalid');
  assert.ok(lewatSatuFte.reasons.some((reason) => reason.code === 'ALOKASI_MELEBIHI_SATU_FTE'));

  const fteKosong = staffAvailability({
    staff: [{ id: 'P1', allocations: [{ poolKey: 'guru', workType: 'FT' }] }],
    policy: POLICY,
    days: 21,
  });
  assert.equal(fteKosong.status, 'incomplete');
  assert.ok(fteKosong.reasons.some((reason) => reason.code === 'FTE_TIDAK_TERSEDIA'));

  const duplikat = staffAvailability({
    staff: [...STAFF_SATU_GURU, ...STAFF_SATU_GURU],
    policy: POLICY,
    days: 21,
  });
  assert.equal(duplikat.status, 'invalid');
  assert.ok(duplikat.reasons.some((reason) => reason.code === 'ID_PEGAWAI_DUPLIKAT'));
});

test('gap bulanan: kebutuhan 200 jam vs 134,4 jam tersedia', () => {
  const result = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: { guru: 200 } }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });

  assert.equal(result.status, 'ok');
  const pool = result.value.months[0].pools.guru;
  assert.equal(pool.needHours, 200);
  assert.equal(pool.availableHours, 134.4);
  assert.equal(pool.gapHours, 65.6);
  assert.equal(pool.surplusHours, 0);
  assert.ok(Math.abs(pool.gapFteExact - 65.6 / 134.4) < 1e-12);
  assert.equal(pool.additionalHeadcount, 1);
  assert.equal(result.value.months[0].totalAdditionalHeadcount, 1);
  assert.deepEqual(result.value.firstShortfall, {
    monthIndex: 1,
    month: 1,
    label: 'Jan',
    poolKey: 'guru',
    gapHours: 65.6,
    additionalHeadcount: 1,
  });
});

test('surplus dilaporkan; tidak ada kekurangan -> firstShortfall null', () => {
  const result = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: { guru: 100 } }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });

  assert.equal(result.status, 'ok');
  const pool = result.value.months[0].pools.guru;
  assert.equal(pool.gapHours, 0);
  assert.ok(Math.abs(pool.surplusHours - 34.4) < 1e-9);
  assert.equal(pool.additionalHeadcount, 0);
  assert.equal(result.value.firstShortfall, null);
});

test('bulan kedua dengan hari berbeda: kapasitas mengikuti hari bulan itu', () => {
  const result = gapProjection({
    months: [
      { month: 1, label: 'Jan', days: 21, needHours: { guru: 100 } },
      { month: 2, label: 'Feb', days: 20, needHours: { guru: 260 } },
    ],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });

  assert.equal(result.status, 'ok');
  const feb = result.value.months[1].pools.guru;
  assert.equal(feb.availableHours, 128);
  assert.equal(feb.gapHours, 132);
  assert.equal(feb.additionalHeadcount, 2, 'ceil(132/128)');
  assert.equal(result.value.firstShortfall.month, 2);
});

test('kebutuhan belum dihitung -> incomplete, bukan gap nol', () => {
  const result = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: {} }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });

  assert.equal(result.status, 'incomplete');
  assert.ok(result.reasons.some((reason) => reason.code === 'KEBUTUHAN_BELUM_TERHITUNG'));
  assert.equal(result.value.months[0].pools.guru, null);
  assert.equal(result.value.months[0].totalGapHours, null);

  const negatif = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: { guru: -5 } }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });
  assert.equal(negatif.status, 'invalid');
  assert.ok(negatif.reasons.some((reason) => reason.code === 'KEBUTUHAN_TIDAK_VALID'));
});

test('tipe kerja alokasi tidak cocok dengan pool ditolak', () => {
  const result = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: { guru: 100 } }],
    staff: [{ id: 'P1', allocations: [{ poolKey: 'guru', workType: 'PT', fte: 1 }] }],
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });

  assert.equal(result.status, 'invalid');
  assert.ok(result.reasons.some((reason) => reason.code === 'POOL_TIPE_KERJA_TIDAK_COCOK'));
});

test('hari efektif / pool kosong menjadi sebab', () => {
  const tanpaHari = gapProjection({
    months: [{ month: 1, label: 'Jan', needHours: { guru: 100 } }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
    pools: [{ key: 'guru', workType: 'FT' }],
  });
  assert.equal(tanpaHari.status, 'incomplete');
  assert.ok(tanpaHari.reasons.some((reason) => reason.code === 'HARI_EFEKTIF_BELUM_DIISI'));

  const tanpaPool = gapProjection({
    months: [{ month: 1, label: 'Jan', days: 21, needHours: { guru: 100 } }],
    staff: STAFF_SATU_GURU,
    policy: POLICY,
  });
  assert.equal(tanpaPool.status, 'incomplete');
  assert.ok(tanpaPool.reasons.some((reason) => reason.code === 'POOL_KONFIGURASI_BELUM_ADA'));
});

test('mulai rekrut = bulan kebutuhan - lead time (D19)', () => {
  const hasil = recruitmentStart({ shortfallMonthIndex: 8, leadTimeMonths: 3, monthLabels: ['Jan'] });
  assert.equal(hasil.status, 'ok');
  assert.equal(hasil.value.startMonthIndex, 5);
  assert.equal(hasil.value.immediate, false);

  const segera = recruitmentStart({ shortfallMonthIndex: 3, leadTimeMonths: 3 });
  assert.equal(segera.value.startMonthIndex, 0);
  assert.equal(segera.value.immediate, true);

  const tanpaLeadTime = recruitmentStart({ shortfallMonthIndex: 5 });
  assert.equal(tanpaLeadTime.status, 'incomplete');
  assert.equal(tanpaLeadTime.reasons[0].code, 'LEAD_TIME_BELUM_DITETAPKAN');

  const bulanInvalid = recruitmentStart({ shortfallMonthIndex: 0, leadTimeMonths: 3 });
  assert.equal(bulanInvalid.status, 'invalid');
  assert.equal(bulanInvalid.reasons[0].code, 'BULAN_KEBUTUHAN_TIDAK_VALID');
});
