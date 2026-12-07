/**
 * Uji mesin proyeksi populasi bulanan (spesifikasi, bukan baseline Excel —
 * model ini baru di HRIS).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { populationAtMonth, projectPopulation } from '../../src/lib/hris/calc/population.js';

test('proyeksi dasar: saldo awal + masuk - keluar, bulan kosong dibawa', () => {
  const result = projectPopulation({
    initial: 200,
    months: [
      { month: 1, label: 'Jan', admissions: 10, graduations: 5, exits: 2 },
      { month: 2, label: 'Feb' },
      { month: 3, label: 'Mar', transfersIn: 3, transfersOut: 3 },
      { month: 4, label: 'Apr', admissions: 2, exits: 5 },
    ],
  });

  assert.equal(result.status, 'ok');
  assert.deepEqual(
    result.value.months.map((month) => month.population),
    [203, 203, 203, 200]
  );
  assert.equal(result.value.final, 200);
  assert.equal(result.value.months[1].carryForward, true);
  assert.equal(result.value.months[0].carryForward, false);
  assert.equal(result.value.months[2].netInternalTransfer, 0);
  assert.deepEqual(result.value.coverage, { monthsWithAssumption: 3, totalMonths: 4 });
});

test('transfer internal neto nol; transfer lintas cabang dilaporkan netonya', () => {
  const internal = projectPopulation({
    initial: 100,
    months: [{ transfersIn: 4, transfersOut: 4 }],
  });
  assert.equal(internal.status, 'ok');
  assert.equal(internal.value.months[0].population, 100);
  assert.equal(internal.value.months[0].netInternalTransfer, 0);

  const lintasCabang = projectPopulation({
    initial: 100,
    months: [{ transfersIn: 2, transfersOut: 0 }],
  });
  assert.equal(lintasCabang.status, 'ok');
  assert.equal(lintasCabang.value.months[0].population, 102);
  assert.equal(lintasCabang.value.months[0].netInternalTransfer, 2);
});

test('populasi negatif ditolak dan proyeksi berhenti', () => {
  const result = projectPopulation({
    initial: 10,
    months: [{ label: 'Jan', exits: 11 }, { label: 'Feb', admissions: 5 }],
  });

  assert.equal(result.status, 'invalid');
  assert.ok(result.reasons.some((reason) => reason.code === 'POPULASI_NEGATIF'));
  assert.equal(result.value.months[0].population, null);
  assert.equal(result.value.months[0].halted, true);
  assert.equal(result.value.months[1].population, null);
  assert.equal(result.value.final, null);
});

test('saldo awal kosong/invalid dan bulan kosong menjadi sebab, bukan nol', () => {
  const tanpaSaldo = projectPopulation({ months: [{ label: 'Jan' }] });
  assert.equal(tanpaSaldo.status, 'incomplete');
  assert.equal(tanpaSaldo.reasons[0].code, 'POPULASI_AWAL_TIDAK_TERSEDIA');
  assert.equal(tanpaSaldo.value.months[0].population, null);

  const saldoInvalid = projectPopulation({ initial: -5, months: [{ label: 'Jan' }] });
  assert.equal(saldoInvalid.status, 'invalid');
  assert.equal(saldoInvalid.reasons[0].code, 'POPULASI_AWAL_TIDAK_VALID');

  const tanpaBulan = projectPopulation({ initial: 100 });
  assert.equal(tanpaBulan.status, 'incomplete');
  assert.ok(tanpaBulan.reasons.some((reason) => reason.code === 'BULAN_PROYEKSI_BELUM_ADA'));
});

test('asumsi tidak sah ditolak dengan sebab', () => {
  const pecahan = projectPopulation({ initial: 10, months: [{ label: 'Jan', admissions: 1.5 }] });
  assert.equal(pecahan.status, 'invalid');
  assert.equal(pecahan.reasons[0].code, 'ASUMSI_BULANAN_TIDAK_VALID');
  assert.equal(pecahan.value.months[0].population, null);

  const negatif = projectPopulation({ initial: 10, months: [{ label: 'Jan', exits: -1 }] });
  assert.equal(negatif.status, 'invalid');
  assert.equal(negatif.reasons[0].code, 'ASUMSI_BULANAN_TIDAK_VALID');
});

test('populationAtMonth: ambil saldo bulan tertentu', () => {
  const projection = projectPopulation({
    initial: 50,
    months: [
      { month: 1, admissions: 5 },
      { month: 2, exits: 3 },
    ],
  });

  assert.equal(populationAtMonth(projection.value, 1).value, 55);
  assert.equal(populationAtMonth(projection.value, 2).value, 52);
  assert.equal(populationAtMonth(projection.value, 9).status, 'incomplete');
  assert.equal(populationAtMonth(projection.value, 0).status, 'invalid');
});
