/**
 * Uji mesin coverage shift asrama (D14: konsep shift; angka = parameter).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  checkShiftAssignments,
  dailyStaffRequired,
  monthlyShiftLoad,
  shiftCoverageGaps,
} from '../../src/lib/hris/calc/shift.js';
import { EXAMPLE_SHIFT_MIN_STAFF_PER_SHIFT } from '../../src/lib/hris/calc/policy-examples.js';

test('petugas per hari = jumlah minimum seluruh shift (satu orang satu shift)', () => {
  const result = dailyStaffRequired({ minStaffPerShift: EXAMPLE_SHIFT_MIN_STAFF_PER_SHIFT });
  assert.equal(result.status, 'ok');
  assert.equal(result.value.dailyStaff, 4);

  const belumDiisi = dailyStaffRequired({ minStaffPerShift: [2, null] });
  assert.equal(belumDiisi.status, 'incomplete');
  assert.ok(belumDiisi.reasons.some((reason) => reason.code === 'MINIMUM_PETUGAS_BELUM_DIISI'));
  assert.equal(belumDiisi.value.dailyStaff, null);

  const tidakSah = dailyStaffRequired({ minStaffPerShift: [-1] });
  assert.equal(tidakSah.status, 'invalid');
  assert.equal(tidakSah.reasons[0].code, 'MINIMUM_PETUGAS_TIDAK_VALID');

  const tanpaKonfigurasi = dailyStaffRequired({ minStaffPerShift: [] });
  assert.equal(tanpaKonfigurasi.status, 'incomplete');
  assert.equal(tanpaKonfigurasi.reasons[0].code, 'KONFIGURASI_SHIFT_BELUM_ADA');
});

test('beban person-shift bulanan', () => {
  const result = monthlyShiftLoad({ minStaffPerShift: EXAMPLE_SHIFT_MIN_STAFF_PER_SHIFT, days: 21 });
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value, { dailyStaff: 4, days: 21, personShifts: 84 });

  const hariInvalid = monthlyShiftLoad({ minStaffPerShift: [1], days: 0 });
  assert.equal(hariInvalid.status, 'invalid');
  assert.equal(hariInvalid.reasons[0].code, 'HARI_BULAN_TIDAK_VALID');
});

test('gap petugas per shift: max(0, minimum - tersedia)', () => {
  const result = shiftCoverageGaps({
    minStaffPerShift: [2, 1, 1],
    availableByShift: [1, 1, 2],
  });
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.gaps, [1, 0, 0]);
  assert.equal(result.value.totalGap, 1);

  const belum = shiftCoverageGaps({ minStaffPerShift: [2, 1, 1], availableByShift: [null, 1, 1] });
  assert.equal(belum.status, 'incomplete');
  assert.ok(belum.reasons.some((reason) => reason.code === 'KETERSEDIAAN_SHIFT_BELUM_DIISI'));
  assert.equal(belum.value.totalGap, null);

  const tidakSejajar = shiftCoverageGaps({ minStaffPerShift: [2, 1, 1], availableByShift: [1, 1] });
  assert.equal(tidakSejajar.status, 'incomplete');
  assert.equal(tidakSejajar.reasons[0].code, 'KETERSEDIAAN_SHIFT_BELUM_DIISI');
});

test('pemeriksaan penugasan: pelanggaran coverage tercantum per hari/shift', () => {
  const result = checkShiftAssignments({
    minStaffPerShift: [1, 1],
    days: 2,
    assignments: [
      { personId: 'P1', day: 1, shift: 0 },
      { personId: 'P2', day: 1, shift: 0 },
      { personId: 'P1', day: 2, shift: 0 },
      { personId: 'P3', day: 2, shift: 1 },
    ],
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.covered, false);
  assert.equal(result.value.violations.length, 1);
  assert.deepEqual(result.value.violations[0], {
    day: 1,
    shift: 2,
    required: 1,
    assigned: 0,
    gap: 1,
  });
  assert.equal(result.value.totalGap, 1);
});

test('semua shift tercover', () => {
  const result = checkShiftAssignments({
    minStaffPerShift: [2, 1],
    days: 1,
    assignments: [
      { personId: 'P1', day: 1, shift: 0 },
      { personId: 'P2', day: 1, shift: 0 },
      { personId: 'P3', day: 1, shift: 1 },
    ],
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.covered, true);
  assert.deepEqual(result.value.violations, []);
});

test('petugas dua shift sehari dan input tidak sah ditolak', () => {
  const duaShift = checkShiftAssignments({
    minStaffPerShift: [1, 1],
    days: 1,
    assignments: [
      { personId: 'P1', day: 1, shift: 0 },
      { personId: 'P1', day: 1, shift: 1 },
    ],
  });
  assert.equal(duaShift.status, 'invalid');
  assert.ok(duaShift.reasons.some((reason) => reason.code === 'ORANG_DUA_SHIFT_SEHARI'));

  const hariLuar = checkShiftAssignments({
    minStaffPerShift: [1],
    days: 2,
    assignments: [{ personId: 'P1', day: 3, shift: 0 }],
  });
  assert.equal(hariLuar.status, 'invalid');
  assert.ok(hariLuar.reasons.some((reason) => reason.code === 'HARI_PENUGASAN_TIDAK_VALID'));

  const shiftLuar = checkShiftAssignments({
    minStaffPerShift: [1],
    days: 2,
    assignments: [{ personId: 'P1', day: 1, shift: 5 }],
  });
  assert.equal(shiftLuar.status, 'invalid');
  assert.ok(shiftLuar.reasons.some((reason) => reason.code === 'SHIFT_PENUGASAN_TIDAK_VALID'));
});
