import test from 'node:test';
import assert from 'node:assert/strict';

import {
  adjustmentPlan,
  calculateAdjustment,
  blankAdjustment,
} from '../../src/lib/hris/adjustments.js';

const month = '2028-03-01';
const first = { id: 'a', amount: 290000, from: '2028-02-01', to: '2028-02-29' };
const line = {
  ...blankAdjustment('2028-02-01'),
  source: { code: 'WALI', parts: [first], canProrate: true },
  baseId: 'a',
  mode: 'prorate',
  method: 'calendar',
  days: ['19'],
  reason: 'Mulai bertugas',
  evidence: 'SK',
};
const calc = (patch) => calculateAdjustment({ ...line, ...patch }, month);

test('Prorata mengikuti kalender kabisat atau jumlah hari kerja yang diisi TU', () => {
  assert.equal(calc().input.divisor, 29);
  assert.equal(calc().amount, -100000);
  assert.equal(calc({ method: 'work', divisor: '21' }).input.target, 262380.95);
  for (const patch of [
    { days: [''] },
    { days: ['30'] },
    { days: ['19.5'] },
    { method: '' },
    { method: 'work', divisor: 0 },
    { method: 'work', divisor: 18 },
    { source: { ...line.source, canProrate: false } },
  ])
    assert.ok(calc(patch).error);
});

test('Perubahan hak di tengah bulan memerlukan pembanding dan membatasi tiap segmen', () => {
  const source = {
    ...line.source,
    parts: [
      { ...first, to: '2028-02-10' },
      { ...first, id: 'b', from: '2028-02-11', amount: 580000 },
    ],
  };
  assert.equal(calc({ source, days: [10, 19] }).amount, 190000);
  assert.equal(calc({ source, days: [10, 19], baseId: 'b' }).amount, -100000);
  assert.ok(calc({ source, days: [11, 18] }).error);
  assert.ok(calc({ source, days: [10, 19], baseId: '' }).error);
});

test('Rapel berasal dari bulan terdahulu dan harus positif, koreksi menerima nol eksplisit', () => {
  const arrears = { mode: 'arrears', target: '390000,25' };
  assert.equal(calc(arrears).amount, 100000.25);
  assert.ok(calc({ ...arrears, origin: month }).error);
  assert.ok(calc({ ...arrears, target: 0 }).error);
  assert.equal(calc({ mode: 'correction', target: '0' }).amount, -290000);
  for (const target of ['', -1, '290000', '0.001', '1.000.000'])
    assert.ok(calc({ mode: 'correction', target }).error);
  assert.ok(calc({ evidence: ' ' }).error);
});

test('Rekap membedakan belum lengkap, kosong terkonfirmasi dan selisih bersih nol', () => {
  const increase = {
    ...line,
    mode: 'arrears',
    target: 390000,
    source: { ...line.source, code: 'ASRAMA' },
  };
  assert.equal(adjustmentPlan([], false, month).total, null);
  assert.equal(adjustmentPlan([], true, month).total, 0);
  assert.match(adjustmentPlan([line, line], false, month).error, /satu baris/);
  const plan = adjustmentPlan([line, increase], false, month);
  assert.equal(plan.total, 0);
  assert.equal(plan.items.length, 2);
});
