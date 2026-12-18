import test from 'node:test';
import assert from 'node:assert/strict';
import { blankLine, variablePlan } from '../../src/lib/hris/variable-allowances.js';

const line = { ...blankLine('2026-12-14'), code: 'TES', revision: 2, qty: '1,25', rate: '1000,10' };
function plan(method, lines = [line], frequency = 'monthly', bases = []) {
  return variablePlan(
    lines,
    false,
    '2026-12',
    [{ code: 'TES', revision: 2, effective: '2026-12-10', method, frequency }],
    bases
  );
}
test('Tunjangan per unit dihitung dalam sen tanpa kehilangan pembulatan setengah sen', () => {
  for (const method of ['day', 'jp', 'hour', 'activity', 'shift']) {
    assert.equal(plan(method).total, 1250.13);
    assert.equal(plan(method, [{ ...line, qty: '' }]).total, null);
  }
  for (const method of ['amount', 'rule']) assert.equal(plan(method).total, 1000.1);
});
test('Persentase mengikuti keputusan pokok tepat pada tanggal komponen', () => {
  const bases = [
    { id: 'sebelum', from: '2026-01-01', to: '2026-12-13', amount: 3000000 },
    { id: 'baru', from: '2026-12-14', amount: 3500000 },
  ];
  const result = plan('basePercent', [{ ...line, rate: '2,5' }], 'monthly', bases);
  assert.equal(result.total, 87500);
  assert.equal(result.items[0].baseId, 'baru');
  assert.equal(plan('basePercent').total, null);
});
test('Bulan, versi, kuantitas dan masa berlaku diperiksa sebelum menghitung', () => {
  for (const invalid of [
    { date: '2027-01-01' },
    { date: '2026-12-09' },
    { revision: 1 },
    { qty: '0' },
    { rate: '-1' },
    { rate: '1000000000000' },
  ])
    assert.equal(plan('day', [{ ...line, ...invalid }]).total, null);
  assert.equal(plan('day', []).total, null);
  assert.equal(variablePlan([], true, '2026-12', [], []).total, 0);
});
test('Sekali bayar membutuhkan referensi per kegiatan dan tetap mencegah duplikasi', () => {
  assert.equal(plan('shift', [line, line]).total, null);
  const event = { ...line, event: 'SK 01' };
  assert.equal(plan('activity', [line], 'once').total, null);
  assert.equal(plan('activity', [event, { ...line, event: ' sk   01 ' }], 'once').total, null);
  assert.equal(plan('activity', [event, { ...line, event: 'SK 02' }], 'once').total, 2500.26);
});
