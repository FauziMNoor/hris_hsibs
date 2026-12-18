import test from 'node:test';
import assert from 'node:assert/strict';

import {
  blankOvertime,
  overtimePlan,
  overtimeTiers,
  overtimeDuration,
  monday,
} from '../../src/lib/hris/overtime.js';

const component = { code: 'LEMBUR', revision: 2, effective: '2026-10-28' };
const line = {
  ...blankOvertime(),
  ...component,
  date: '2028-02-01',
  day: 'work5',
  task: 'Ujian',
  consent: 'Digital',
  verified: true,
  segments: [
    { start: '17:00', end: '17:30' },
    { start: '18:00', end: '19:30' },
  ],
};
const base = [{ id: 'a', from: '2027-01-01', amount: 3000000 }];
const fixed = [{ id: 'b', from: '2027-01-01', amount: 460000 }];
const plan = (lines, b = base, f = fixed) =>
  overtimePlan(lines, false, '2028-02', [component], b, f);

test('Lembur satu tanggal memakai satu jam pertama meski ada jeda', () => {
  const p = plan([line]);
  assert.equal(p.total, 70000);
  assert.equal(p.results[0].minutes, 120);
  assert.equal(p.items[0].baseId, 'a');
  assert.equal(p.items[0].fixedId, 'b');
  assert.equal(p.items[0].amount, undefined);
  assert.deepEqual(overtimeTiers('work6', 45), [[45, 1.5]]);
  assert.equal(plan([{ ...line, segments: [{ start: '09:00', end: '10:01' }] }]).total, 30666.67);
  assert.equal(plan([line, line]).total, null);
});

test('Lembur libur memakai jenjang 5, 6 hari dan hari terpendek', () => {
  for (const [day, first] of [
    ['holiday5', 480],
    ['rest5', 480],
    ['holiday6', 420],
    ['rest6', 420],
    ['short6', 300],
  ]) {
    assert.deepEqual(overtimeTiers(day, first + 240), [
      [first, 2],
      [60, 3],
      [180, 4],
    ]);
    assert.deepEqual(overtimeTiers(day, first + 241), []);
  }
  assert.equal(plan([{ ...line, day: 'short5' }]).total, null);
});

test('Jam lembur harus berurutan, tengah malam dipisah per tanggal', () => {
  assert.equal(overtimeDuration([{ start: '20:00', end: '24:00' }]), 240);
  for (const [start, end] of [
    ['19:00', '07:00'],
    ['19:00', '24:01'],
    ['19:70', '21:00'],
    ['21:00', '21:00'],
  ])
    assert.equal(overtimeDuration([{ start, end }]), null);
  assert.equal(overtimeDuration([...line.segments, { start: '19:25', end: '21:00' }]), null);
});

test('Lembur hanya memakai keputusan saat tugas, nol eksplisit dan revisi master aktif', () => {
  assert.equal(plan([line], base, []).total, null);
  assert.equal(plan([line], [], fixed).total, null);
  assert.equal(plan([{ ...line, revision: 1 }]).total, null);
  const two = [
    { ...fixed[0], to: '2028-02-01' },
    { id: 'c', amount: 0, from: '2028-02-02' },
  ];
  const p = plan([line, { ...line, date: '2028-02-02' }], base, two);
  assert.equal(p.total, 130693.64);
  assert.equal(p.items[1].fixedId, 'c');
  assert.equal(overtimePlan([], true).total, 0);
});

test('Batas mingguan termasuk libur, konsumsi mulai empat jam, tanpa memotong estimasi', () => {
  assert.equal(monday('2028-02-06'), '2028-01-31');
  assert.equal(monday('2028-02-07'), '2028-02-07');
  const four = { ...line, day: 'rest6', segments: [{ start: '20:00', end: '24:00' }] };
  assert.match(plan([four]).error, /konsumsi/);
  const days = [1, 2, 3, 4, 5].map((n) => ({ ...four, meal: true, date: '2028-02-0' + n }));
  assert.match(plan(days).warning, /18 jam/);
  assert.equal(plan(days).total, 800000);
  days[4].date = '2028-02-07';
  assert.equal(plan(days).warning, '');
  const five = { ...days[0], segments: [{ start: '18:00', end: '23:00' }] };
  assert.match(plan([five]).warning, /4 jam/);
  assert.equal(plan([five]).total, 200000);
});
