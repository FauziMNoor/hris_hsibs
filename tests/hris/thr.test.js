import test from 'node:test';
import assert from 'node:assert/strict';

import { schedule, thrDeadline, thrInput } from '../../src/lib/hris/thr.js';
import { examples, componentError } from '../../src/lib/hris/payroll-components.js';

test('Contoh master THR tahunan tanpa tarif baku', () => {
  const thr = examples.find((x) => x.kind === 'thr');
  assert.equal(thr.frequency, 'annual');
  assert.equal(componentError(thr.code, thr), '');
  assert.match(componentError(thr.code, { ...thr, frequency: 'monthly' }), /tahunan/);
});

test('H-7 THR termasuk akhir bulan, tahun sebelumnya, dan tahun kabisat', () => {
  assert.equal(thrDeadline('2028-03-01'), '2028-02-23');
  assert.equal(thrDeadline('2027-03-01'), '2027-02-22');
  assert.equal(thrDeadline('2027-01-03'), '2026-12-27');
  assert.equal(thrDeadline('2027-02-29'), '');
  assert.equal(thrDeadline(''), '');
});

test('Hari raya tidak ditebak dan koreksi memerlukan konfirmasi ulang', () => {
  const person = { start: '2022-08-12' };
  const blank = thrInput(person);
  assert.equal(blank.start, person.start);
  assert.equal(blank.holiday, '');
  assert.equal(blank.contract, '');
  assert.equal(blank.verified, false);
  const edit = thrInput(person, { verified: true, start: '2023-01-03', holiday: 'natal' });
  assert.equal(edit.start, '2023-01-03');
  assert.equal(edit.holiday, 'natal');
  assert.equal(edit.verified, false);
});

test('Rekap hanya memuat keputusan aktif sesuai bulan bayar', () => {
  const record = (date, total, status = 'approved') => ({
    details: { payDate: date },
    total,
    status,
  });
  const rows = [
    record('2028-01-20', 123.15),
    record('2027-12-31', 4),
    record('2028-01-08', 0.15),
    record('2028-02-08', 100, 'replaced'),
    record('2027-11-21', 100, 'proposed'),
  ];
  const result = schedule(rows);
  assert.deepEqual(result.months, [
    { month: '2027-12', count: 1, total: 4 },
    { month: '2028-01', count: 2, total: 123.3 },
  ]);
  assert.equal(result.total, 127.3);
  assert.equal(result.approved[0], rows[1]);
  assert.equal(schedule([]).total, null);
});
